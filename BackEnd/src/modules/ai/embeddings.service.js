const env = require('../../config/env');
const { cfRun } = require('./cloudflare.client');

// Turns text into ~384 numbers that capture its MEANING.
//   AI_PROVIDER=local       -> small model on your own CPU (needs @huggingface/transformers, laptop only)
//   AI_PROVIDER=cloudflare  -> Cloudflare Workers AI over the internet (works from the Render server)
const isCloud = () => env.AI_PROVIDER === 'cloudflare';

// Vectors from DIFFERENT models are not comparable, so every stored vector is tagged with this id.
const embeddingModelId = () => (isCloud() ? `cf:${env.CF_EMBEDDING_MODEL}` : 'local:Xenova/all-MiniLM-L6-v2');

// Scale a vector to length 1, so cosine similarity is just the dot product.
function normalize(vector) {
  const length = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0));
  return length === 0 ? vector : vector.map((x) => x / length);
}

// ---- local ----
let extractorPromise = null;
function getExtractor() {
  if (!extractorPromise) {
    // ES module, loaded with import() from this CommonJS project. Downloads the model on first use.
    extractorPromise = import('@huggingface/transformers')
      .then(({ pipeline }) => pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2'))
      .catch((err) => {
        extractorPromise = null; // allow a retry on the next call
        throw err;
      });
  }
  return extractorPromise;
}
async function localEmbed(text) {
  const extractor = await getExtractor();
  const output = await extractor(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

// ---- cloudflare ----
async function cloudflareEmbed(text) {
  const result = await cfRun(env.CF_EMBEDDING_MODEL, { text: [text] }, 20000);
  const vector = result?.data?.[0];
  if (!Array.isArray(vector) || vector.length === 0 || !vector.every((x) => typeof x === 'number')) {
    throw new Error('Cloudflare AI returned an unexpected embedding format');
  }
  return normalize(vector);
}

async function embedText(text) {
  const clean = String(text).slice(0, 2000);
  return isCloud() ? cloudflareEmbed(clean) : localEmbed(clean);
}

// ~1 = same meaning, ~0 = unrelated (vectors are normalised).
function cosine(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}

module.exports = { embedText, cosine, embeddingModelId, normalize };
