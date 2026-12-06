/**
 * Loads src/modules/knowledge/faq.md into the database for the chatbot.   npm run seed-knowledge
 * Uses the AI provider and database from your .env. (The server also does this by itself at startup
 * whenever the FAQ text changes, so you normally only need this to test locally.)
 */
const mongoose = require('mongoose');
const env = require('../src/config/env');
const knowledge = require('../src/modules/knowledge/knowledge.service');

(async () => {
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    console.log(`Database "${mongoose.connection.name}", AI provider: ${env.AI_PROVIDER}`);
    const result = await knowledge.seed();
    console.log(`Done: ${result.count} FAQ entries indexed with ${result.embeddingModel}`);
  } finally {
    await mongoose.disconnect();
  }
})().catch((err) => { console.error('Failed:', err.message); process.exit(1); });
