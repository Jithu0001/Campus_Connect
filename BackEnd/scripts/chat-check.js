/**
 * Tries the chatbot from the terminal and shows the match scores, so you can choose CHAT_MIN_SCORE.
 *   node scripts/chat-check.js            (the FAQ must be indexed first: npm run seed-knowledge)
 * Answerable questions should score ABOVE your CHAT_MIN_SCORE, off-topic ones BELOW it.
 */
const mongoose = require('mongoose');
const env = require('../src/config/env');
const knowledge = require('../src/modules/knowledge/knowledge.service');
const chat = require('../src/modules/chat/chat.service');

const ANSWERABLE = [
  'How can I raise a complaint?',
  'how many photos can I attach',
  'is my complaint really anonymous',
  'can I delete my complaint',
  'what does escalated mean',
  'whom should I call if I have a problem',
  'I forgot my password',
];
const OFF_TOPIC = [
  'What is the weather today?',
  'Who won the cricket match?',
  'Write me a poem about the sea',
  'What is the fee structure for B.Tech?',
];

(async () => {
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    console.log(`CHAT_MIN_SCORE is ${env.CHAT_MIN_SCORE}\n`);
    for (const [label, list] of [['SHOULD be answered', ANSWERABLE], ['SHOULD NOT be answered', OFF_TOPIC]]) {
      console.log(`--- ${label} ---`);
      for (const q of list) {
        const top = (await knowledge.retrieve(q))[0];
        console.log(`${top.score.toFixed(2)}  ${q}   -> best FAQ entry: "${top.title}"`);
      }
      console.log();
    }
    console.log('--- Full answers ---');
    for (const q of [ANSWERABLE[0], ANSWERABLE[2], OFF_TOPIC[0]]) {
      const r = await chat.answer({ message: q });
      console.log(`Q: ${q}\nA: ${r.reply}\n   (grounded: ${r.grounded}${r.fallback ? ', FAQ text used because the AI reply was rejected' : ''})\n`);
    }
  } finally {
    await mongoose.disconnect();
  }
})().catch((err) => { console.error('Failed:', err.message); process.exit(1); });
