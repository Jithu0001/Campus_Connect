const mongoose = require('mongoose');

// One row per FAQ entry, with its embedding, so the chatbot can find the entries closest to a question.
const knowledgeChunkSchema = new mongoose.Schema(
  {
    order: { type: Number, required: true },
    title: { type: String, required: true },     // the question
    text: { type: String, required: true },      // the answer
    embedding: { type: [Number], required: true },
    embeddingModel: { type: String, required: true }, // vectors from different models are never compared
    sourceHash: { type: String, required: true },     // fingerprint of faq.md + college-info.js when this row was built
  },
  { timestamps: true }
);

module.exports = mongoose.model('KnowledgeChunk', knowledgeChunkSchema);
