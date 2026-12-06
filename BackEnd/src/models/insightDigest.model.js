const mongoose = require('mongoose');

// Remembers the last generated digest for a few hours, so repeated clicks cost nothing
// (and don't use up the free AI quota). MongoDB deletes expired rows by itself (TTL index).
const insightDigestSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true }, // e.g. "admin:all:7" or "hod:<id>:7"
    text: { type: String, required: true },
    source: { type: String, enum: ['ai', 'template'], required: true },
    model: { type: String },
    facts: { type: mongoose.Schema.Types.Mixed },
    generatedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: false }
);

module.exports = mongoose.model('InsightDigest', insightDigestSchema);
