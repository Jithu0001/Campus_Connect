const Complaints = require('../../models/complaint.model');
const { cosine } = require('./embeddings.service');

const WINDOW_DAYS = 60; // only compare with complaints from the last 60 days
const MAX_CANDIDATES = 500; // keeps the comparison fast

// Finds earlier complaints in the SAME department that mean nearly the same thing.
// Only complaints embedded with the SAME model are compared (vectors from different models are meaningless together).
async function findSimilar({ complaintId, branchName, embedding, embeddingModel, threshold, limit = 5 }) {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const candidates = await Complaints.find({
    _id: { $ne: complaintId },
    branchName,
    status: { $nin: ['Resolved', 'Closed'] },
    createdAt: { $gte: since },
    'ai.embeddingModel': embeddingModel,
    'ai.embedding.0': { $exists: true }, // already processed
  })
    .select('complaintTitle +ai.embedding')
    .sort({ createdAt: -1 })
    .limit(MAX_CANDIDATES)
    .lean();

  const scored = candidates.map((c) => ({
    complaintId: c._id,
    title: c.complaintTitle,
    score: cosine(embedding, c.ai.embedding),
  }));
  if (scored.length > 0) {
    const best = Math.max(...scored.map((c) => c.score));
    console.log(`[ai] closest earlier complaint scored ${best.toFixed(2)} (threshold ${threshold})`);
  }

  return scored
    .filter((c) => c.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((c) => ({ ...c, score: Math.round(c.score * 100) / 100 }));
}

module.exports = { findSimilar };
