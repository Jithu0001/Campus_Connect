const env = require('../../config/env');

// One tiny helper for every Cloudflare Workers AI call (embeddings and the language model).
// Returns the "result" part of Cloudflare's reply, or throws an Error.
// The API token is only ever sent in the Authorization header - never logged, never in errors.
async function cfRun(model, body, timeoutMs = 30000) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  let json = null;
  try {
    json = await response.json();
  } catch {
    // the body was not JSON (for example a gateway error page)
  }
  if (!response.ok || !json || json.success === false) {
    const reason = json?.errors?.[0]?.message || `HTTP ${response.status}`;
    throw new Error(`Cloudflare AI request failed: ${reason}`);
  }
  return json.result;
}

module.exports = { cfRun };
