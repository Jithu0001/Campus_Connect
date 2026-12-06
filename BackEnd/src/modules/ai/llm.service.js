const env = require('../../config/env');
const { cfRun } = require('./cloudflare.client');

// One function for "ask the language model to write some text" (used for summaries and chat).
// Provider is chosen by AI_PROVIDER, exactly like the rest of the AI code.
// Throws if the model is unreachable or returns nothing; callers decide the fallback.
async function generateText({ system, user, maxTokens = 400, temperature = 0.3 }) {
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];

  if (env.AI_PROVIDER === 'cloudflare') {
    const result = await cfRun(env.CF_TEXT_MODEL, { messages, max_tokens: maxTokens, temperature }, env.AI_LLM_TIMEOUT_MS);
    return finish(result?.response, `cf:${env.CF_TEXT_MODEL}`);
  }

  const response = await fetch(`${env.OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env.OLLAMA_MODEL,
      stream: false,
      options: { temperature, num_predict: maxTokens },
      messages,
    }),
    signal: AbortSignal.timeout(env.AI_LLM_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Ollama responded with HTTP ${response.status}`);
  const data = await response.json();
  return finish(data.message?.content, `ollama:${env.OLLAMA_MODEL}`);
}

function finish(text, model) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('The AI returned no text');
  return { text: text.trim(), model };
}

module.exports = { generateText };
