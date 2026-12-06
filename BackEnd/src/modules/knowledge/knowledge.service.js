const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const KnowledgeChunk = require('../../models/knowledgeChunk.model');
const embeddings = require('../ai/embeddings.service');
const college = require('./college-info');

const FAQ_PATH = path.join(__dirname, 'faq.md');

// Fills the {{PLACEHOLDERS}} in faq.md from college-info.js.
function fillPlaceholders(markdown) {
  return markdown
    .replaceAll('{{COLLEGE}}', college.collegeName)
    .replaceAll('{{SYSTEM}}', college.systemName)
    .replaceAll('{{ASSISTANT}}', college.assistantName)
    .replaceAll('{{TAGLINE}}', college.assistantTagline)
    .replaceAll('{{CONTACT}}', college.contactBlock)
    .replaceAll('{{DEPARTMENTS}}', college.departments.join(', '));
}

// Splits the FAQ into entries: every "## Question" heading starts one. Text before the first one is ignored.
function parseFaq(markdown) {
  const entries = markdown
    .split(/^## /m)
    .slice(1)
    .map((block) => {
      const [firstLine, ...rest] = block.split('\n');
      return { title: firstLine.trim(), text: rest.join('\n').trim() };
    })
    .filter((e) => e.title && e.text);
  if (entries.length === 0) throw new Error('faq.md has no "## Question" entries');
  return entries;
}

const loadFaq = () => fillPlaceholders(fs.readFileSync(FAQ_PATH, 'utf8'));
const hashOf = (text) => crypto.createHash('sha256').update(text).digest('hex');

// Embeds every entry, then replaces the stored rows. All embeddings are computed BEFORE anything is
// deleted, so a failure half-way (for example the AI quota running out) never leaves an empty FAQ.
async function seed() {
  const filled = loadFaq();
  const entries = parseFaq(filled);
  const embeddingModel = embeddings.embeddingModelId();
  const sourceHash = hashOf(`${embeddingModel}\n${filled}`);

  const rows = [];
  for (const [order, entry] of entries.entries()) {
    const embedding = await embeddings.embedText(`${entry.title}\n${entry.text}`);
    rows.push({ order, ...entry, embedding, embeddingModel, sourceHash });
  }
  await KnowledgeChunk.deleteMany({});
  await KnowledgeChunk.insertMany(rows);
  return { count: rows.length, embeddingModel };
}

// Called at server start: rebuilds the index only if the FAQ text or the embedding model changed.
async function seedIfNeeded() {
  const sourceHash = hashOf(`${embeddings.embeddingModelId()}\n${loadFaq()}`);
  if (await KnowledgeChunk.exists({ sourceHash })) return { seeded: false };
  return { seeded: true, ...(await seed()) };
}

// Returns ALL entries ranked by closeness to the question: [{ title, text, score }]
async function retrieve(query) {
  const embeddingModel = embeddings.embeddingModelId();
  const chunks = await KnowledgeChunk.find({ embeddingModel }).lean();
  if (chunks.length === 0) throw new Error('The FAQ index is empty. Run: npm run seed-knowledge');
  const questionVector = await embeddings.embedText(query);
  return chunks
    .map((c) => ({ title: c.title, text: c.text, score: embeddings.cosine(questionVector, c.embedding) }))
    .sort((a, b) => b.score - a.score);
}

module.exports = { parseFaq, fillPlaceholders, seed, seedIfNeeded, retrieve };
