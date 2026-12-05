/**
 * Quick check that the AI parts work with your current .env.   node scripts/ai-check.js
 *   AI_PROVIDER=local      -> needs internet once (embedding model download) and Ollama running
 *   AI_PROVIDER=cloudflare -> needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN
 */
const env = require('../src/config/env');
const { embedText, cosine, embeddingModelId } = require('../src/modules/ai/embeddings.service');
const { triage } = require('../src/modules/ai/triage.service');

const PAIRS = [
  ['No water supply in hostel block B since morning', 'Block B hostel has had no water since the morning', 'same problem, different words'],
  ['Wi-Fi in the library is very slow', 'Library internet keeps disconnecting', 'related problem'],
  ['No water supply in hostel block B since morning', 'The canteen food was stale today', 'different problems'],
  ['The fan in lab 3 is broken', 'The fan in the canteen is too loud', 'same words, different problem'],
];

(async () => {
  console.log(`AI provider: ${env.AI_PROVIDER}   embedding model: ${embeddingModelId()}\n`);
  console.log('1) Similarity scores (use these to choose AI_SIMILARITY_THRESHOLD, now ' + env.AI_SIMILARITY_THRESHOLD + ')');
  for (const [a, b, label] of PAIRS) {
    const [va, vb] = [await embedText(a), await embedText(b)];
    console.log(`   ${cosine(va, vb).toFixed(2)}  ${label}`);
  }

  console.log('\n2) Triage');
  const result = await triage({
    title: 'Sparks from the switchboard in lab 2',
    description: 'There are sparks coming from the switchboard near the computers. Someone could get an electric shock.',
  });
  console.log('  ', result);
  if (result.source === 'rules') {
    console.log('   -> The AI model was NOT reached, so keyword rules were used (see the warning above).');
  } else {
    console.log('   -> The AI model answered. Setup is complete.');
  }
})().catch((err) => { console.error('FAILED:', err.message); process.exit(1); });
