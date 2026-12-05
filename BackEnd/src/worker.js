/**
 * AI worker. It can run in TWO places (same code):
 *
 *  1. Inside the web server (production): set AI_RUN_IN_SERVER=true and AI_PROVIDER=cloudflare.
 *     src/server.js then starts the loop automatically. Nothing else to run.
 *  2. On your own computer:   npm run worker
 *       npm run worker -- --backfill       queue complaints created before the AI feature existed
 *       npm run worker -- --retry-failed   put failed complaints back in the queue
 *       npm run worker -- --reembed        re-process complaints embedded with a DIFFERENT model
 *                                          (use this after switching AI_PROVIDER)
 *       npm run worker -- --reprocess-all  re-process EVERY complaint (done or failed)
 *
 * It picks up complaints marked ai.status = "pending" and fills in category, urgency and
 * similar complaints. The website never waits for it: if it is off, complaints stay "pending".
 */
const mongoose = require('mongoose');
const env = require('./config/env');
const Complaints = require('./models/complaint.model');
const { processComplaint } = require('./modules/ai/ai.pipeline');
const embeddings = require('./modules/ai/embeddings.service');

const MAX_ATTEMPTS = 3;
const STUCK_AFTER_MS = 10 * 60 * 1000;

// Atomically takes ONE pending complaint so two workers can never process the same one.
function claim() {
  return Complaints.findOneAndUpdate(
    { 'ai.status': 'pending' },
    { $set: { 'ai.status': 'processing', 'ai.startedAt': new Date() }, $inc: { 'ai.attempts': 1 } },
    { sort: { createdAt: 1 }, returnDocument: 'after' }
  );
}

// If the worker stopped mid-job (crash, server sleep), put those complaints back in the queue.
function recoverStuck() {
  return Complaints.updateMany(
    { 'ai.status': 'processing', 'ai.startedAt': { $lt: new Date(Date.now() - STUCK_AFTER_MS) } },
    { $set: { 'ai.status': 'pending' } }
  );
}

// Complaints created before the AI feature existed have no ai.status at all.
async function queueOlderComplaints() {
  const r = await Complaints.updateMany(
    { 'ai.status': { $exists: false } },
    { $set: { 'ai.status': 'pending', 'ai.attempts': 0 } }
  );
  return r.modifiedCount;
}

async function requeueFailed() {
  const r = await Complaints.updateMany(
    { 'ai.status': 'failed' },
    { $set: { 'ai.status': 'pending', 'ai.attempts': 0 } }
  );
  return r.modifiedCount;
}

async function requeueAll() {
  const r = await Complaints.updateMany(
    { 'ai.status': { $in: ['done', 'failed'] } },
    { $set: { 'ai.status': 'pending', 'ai.attempts': 0 } }
  );
  return r.modifiedCount;
}

// After switching AI_PROVIDER, old vectors (made by another model) can't be compared with new ones.
async function requeueOtherEmbeddingModels() {
  const r = await Complaints.updateMany(
    { 'ai.status': 'done', 'ai.embeddingModel': { $ne: embeddings.embeddingModelId() } },
    { $set: { 'ai.status': 'pending', 'ai.attempts': 0 } }
  );
  return r.modifiedCount;
}

// Processes one complaint. Returns false when the queue was empty.
async function runOnce() {
  const complaint = await claim();
  if (!complaint) return false;
  try {
    await processComplaint(complaint);
    console.log(`[worker] done: ${complaint._id}`);
  } catch (err) {
    const giveUp = complaint.ai.attempts >= MAX_ATTEMPTS;
    console.error(`[worker] failed (${complaint.ai.attempts}/${MAX_ATTEMPTS}) ${complaint._id}:`, err.message);
    await Complaints.updateOne(
      { _id: complaint._id },
      { $set: { 'ai.status': giveUp ? 'failed' : 'pending', 'ai.lastError': String(err.message).slice(0, 200) } }
    );
  }
  return true;
}

// Keeps processing until stop() is called. Never throws (a database hiccup just waits and retries).
function startWorkerLoop() {
  let running = true;
  let wake = null;
  const nap = (ms) => new Promise((resolve) => { wake = resolve; setTimeout(resolve, ms); });

  const finished = (async () => {
    while (running) {
      let worked = false;
      try {
        worked = await runOnce();
        if (!worked) await recoverStuck();
      } catch (err) {
        console.error('[worker] loop error:', err.message);
      }
      if (!worked && running) await nap(env.AI_POLL_MS);
    }
  })();

  return {
    stop: async () => {
      running = false;
      if (wake) wake(); // do not wait for the nap to finish
      await finished;
    },
  };
}

async function main() {
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  console.log(`[worker] connected to database "${mongoose.connection.name}" (AI provider: ${env.AI_PROVIDER})`);

  if (process.argv.includes('--backfill')) console.log(`[worker] queued ${await queueOlderComplaints()} older complaint(s)`);
  if (process.argv.includes('--retry-failed')) console.log(`[worker] re-queued ${await requeueFailed()} failed complaint(s)`);
  if (process.argv.includes('--reprocess-all')) console.log(`[worker] re-queued ${await requeueAll()} complaint(s)`);
  if (process.argv.includes('--reembed')) console.log(`[worker] re-queued ${await requeueOtherEmbeddingModels()} complaint(s) for the current embedding model`);

  console.log('[worker] checking the AI connection (the local model downloads on first run)...');
  await embeddings.embedText('warm up');
  console.log('[worker] ready. Waiting for complaints...');

  const loop = startWorkerLoop();
  const shutdown = async () => {
    console.log('[worker] stopping after the current job...');
    await loop.stop();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = {
  claim, recoverStuck, runOnce, startWorkerLoop,
  queueOlderComplaints, requeueFailed, requeueAll, requeueOtherEmbeddingModels, MAX_ATTEMPTS,
};

if (require.main === module) {
  main().catch((err) => {
    console.error('[worker] fatal:', err.message);
    process.exit(1);
  });
}
