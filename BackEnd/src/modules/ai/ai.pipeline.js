const Complaints = require('../../models/complaint.model');
const env = require('../../config/env');
const embeddings = require('./embeddings.service');
const similarity = require('./similarity');
const triageService = require('./triage.service');

// Only trust the AI's urgency over the old word-score when it is confident.
const URGENCY_OVERRIDE_CONFIDENCE = 0.7;

// Adds a link to ONE complaint, unless that link is already there. It only ever appends,
// so it can never overwrite a link another worker added at the same moment.
const addLink = (ownerId, link) =>
  Complaints.updateOne(
    { _id: ownerId, 'ai.similar.complaintId': { $ne: link.complaintId } },
    { $push: { 'ai.similar': link } }
  );

// Does all the AI work for one complaint and saves the result on it.
//
// ORDER MATTERS (this is what makes it safe when two workers run at the same time):
//   1. save this complaint's embedding FIRST,
//   2. THEN search for similar complaints.
// Of any two complaints processed together, the one that saves later is guaranteed to see
// the other, and links are added in both directions, so the pair is always connected.
async function processComplaint(complaint) {
  const title = complaint.complaintTitle;
  const description = complaint.complaintDescription;

  const embeddingModel = embeddings.embeddingModelId();
  const embedding = await embeddings.embedText(`${title}\n${description}`);

  // Step 1: publish the embedding (and clear old links, for complaints being re-processed).
  await Complaints.updateOne(
    { _id: complaint._id },
    { $set: { 'ai.embedding': embedding, 'ai.embeddingModel': embeddingModel, 'ai.similar': [] } }
  );

  // Step 2: look for similar complaints.
  const similar = await similarity.findSimilar({
    complaintId: complaint._id,
    branchName: complaint.branchName,
    embedding,
    embeddingModel,
    threshold: env.AI_SIMILARITY_THRESHOLD,
  });

  const result = await triageService.triage({ title, description }); // never throws

  const update = {
    'ai.status': 'done',
    'ai.processedAt': new Date(),
    'ai.lastError': null,
    'ai.category': result.category,
    'ai.urgency': result.urgency,
    'ai.confidence': result.confidence,
    'ai.rationale': result.rationale,
    'ai.summary': result.summary,
    'ai.source': result.source,
    'ai.model': result.model,
  };
  if (result.source === 'llm' && result.confidence >= URGENCY_OVERRIDE_CONFIDENCE) {
    update.urgency = result.urgency;
  }
  await Complaints.updateOne({ _id: complaint._id }, { $set: update });

  // Step 3: link both ways.
  await Promise.all(
    similar.flatMap((s) => [
      addLink(complaint._id, { complaintId: s.complaintId, title: s.title, score: s.score }),
      addLink(s.complaintId, { complaintId: complaint._id, title, score: s.score }),
    ])
  );
  return update;
}

module.exports = { processComplaint, URGENCY_OVERRIDE_CONFIDENCE };
