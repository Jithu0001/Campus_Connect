const mongoose = require('mongoose');
const env = require('./config/env');
const app = require('./app');
const { scheduleEscalation } = require('./jobs/escalation.job');
const { startWorkerLoop, queueOlderComplaints } = require('./worker');

async function start() {
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  console.log('Connected to Database');

  scheduleEscalation();

  // AI processing inside the web server (production). Only safe with the cloud provider:
  // the local models need far more memory than a free server has.
  let aiLoop = null;
  if (env.AI_RUN_IN_SERVER) {
    if (env.AI_PROVIDER === 'local') {
      console.error('[ai] AI_RUN_IN_SERVER=true needs AI_PROVIDER=cloudflare. AI processing is NOT started.');
    } else {
      console.log(`[ai] queued ${await queueOlderComplaints()} older complaint(s); AI worker running inside the server`);
      aiLoop = startWorkerLoop();
    }
  }

  const server = app.listen(env.PORT, () => console.log(`Listening to port ${env.PORT}`));

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      if (aiLoop) await aiLoop.stop();
      mongoose.disconnect().finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
