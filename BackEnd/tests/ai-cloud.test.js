// Tests for AI_PROVIDER=cloudflare. Cloudflare is replaced by a fake fetch: no account or network needed.
const CF_ENV = {
  AI_PROVIDER: 'cloudflare',
  CLOUDFLARE_ACCOUNT_ID: 'acc123',
  CLOUDFLARE_API_TOKEN: 'super-secret-token',
  CF_LLM_MODEL: undefined,
  CF_EMBEDDING_MODEL: undefined,
};

// Loads fresh copies of the AI modules with temporary environment variables.
function loadAi(overrides) {
  const keys = Object.keys(overrides);
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  keys.forEach((k) => (overrides[k] === undefined ? delete process.env[k] : (process.env[k] = overrides[k])));
  try {
    let out;
    jest.isolateModules(() => {
      out = {
        embeddings: require('../src/modules/ai/embeddings.service'),
        triage: require('../src/modules/ai/triage.service'),
        llm: require('../src/modules/ai/llm.service'),
      };
    });
    return out;
  } finally {
    keys.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])));
  }
}

const cfOk = (result) => ({ ok: true, status: 200, json: async () => ({ success: true, errors: [], messages: [], result }) });
const cfFail = (status, message) => ({ ok: false, status, json: async () => ({ success: false, errors: [{ code: 1, message }], result: null }) });

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('configuration', () => {
  test('provider=cloudflare without credentials fails at startup with a clear message', () => {
    expect(() => loadAi({ ...CF_ENV, CLOUDFLARE_API_TOKEN: undefined })).toThrow(/CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN/);
  });
  test('default provider is local', () => {
    const { embeddings } = loadAi({ AI_PROVIDER: undefined });
    expect(embeddings.embeddingModelId()).toBe('local:Xenova/all-MiniLM-L6-v2');
  });
  test('cloud vectors are tagged with a different model id (so they are never compared with local ones)', () => {
    const { embeddings } = loadAi(CF_ENV);
    expect(embeddings.embeddingModelId()).toBe('cf:@cf/baai/bge-small-en-v1.5');
  });
});

describe('cloudflare embeddings', () => {
  test('sends the right request and returns a unit-length vector', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(cfOk({ shape: [1, 2], data: [[3, 4]] }));
    const { embeddings } = loadAi(CF_ENV);
    const v = await embeddings.embedText('No water in block B');
    expect(v[0]).toBeCloseTo(0.6);
    expect(v[1]).toBeCloseTo(0.8);

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/acc123/ai/run/@cf/baai/bge-small-en-v1.5');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer super-secret-token');
    expect(JSON.parse(init.body)).toEqual({ text: ['No water in block B'] });
  });

  test.each([
    ['API error', () => cfFail(401, 'Authentication error')],
    ['rate limit', () => cfFail(429, 'daily limit reached')],
    ['not JSON', () => ({ ok: false, status: 502, json: async () => { throw new Error('not json'); } })],
    ['unexpected shape', () => cfOk({ data: [] })],
    ['non-numbers', () => cfOk({ data: [['a', 'b']] })],
  ])('%s -> throws, and the token is never in the error message', async (label, make) => {
    jest.spyOn(global, 'fetch').mockResolvedValue(make());
    const { embeddings } = loadAi(CF_ENV);
    const err = await embeddings.embedText('x').catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).not.toContain('super-secret-token');
  });

  test('a network failure throws (the worker will retry the complaint)', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('network down'));
    const { embeddings } = loadAi(CF_ENV);
    await expect(embeddings.embedText('x')).rejects.toThrow('network down');
  });
});

describe('cloudflare triage', () => {
  const answer = { category: 'Hostel', urgency: 'High', confidence: 0.9, rationale: 'No water for a day.' };

  test('uses JSON mode with the schema, redacts personal data, and labels the model used', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(cfOk({ response: answer }));
    const { triage } = loadAi(CF_ENV);
    const r = await triage.triage({ title: 'No water', description: 'Mail ravi@college.edu, pin 21A91A0501' });
    expect(r).toMatchObject({ ...answer, source: 'llm', model: 'cf:@cf/meta/llama-3.1-8b-instruct' });

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toMatch(/\/ai\/run\/@cf\/meta\/llama-3\.1-8b-instruct$/);
    const body = JSON.parse(init.body);
    expect(body.response_format.type).toBe('json_schema');
    expect(body.response_format.json_schema.properties.category.enum).toContain('Hostel');
    expect(body.temperature).toBe(0);
    expect(body.messages[1].content).not.toMatch(/ravi@|21A91A0501/);
  });

  test('accepts the answer as a JSON string too', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(cfOk({ response: JSON.stringify(answer) }));
    const { triage } = loadAi(CF_ENV);
    expect((await triage.triage({ title: 'a', description: 'b' })).source).toBe('llm');
  });

  test.each([
    ['API error', () => cfFail(500, 'JSON Mode couldn\'t be met')],
    ['quota used up', () => cfFail(429, 'limit')],
    ['garbage text', () => cfOk({ response: 'I think it is urgent' })],
    ['invented category', () => cfOk({ response: { ...answer, category: 'Spaceships' } })],
    ['missing response', () => cfOk({})],
  ])('%s -> falls back to keyword rules and never throws', async (label, make) => {
    jest.spyOn(global, 'fetch').mockResolvedValue(make());
    const { triage } = loadAi(CF_ENV);
    const r = await triage.triage({ title: 'Fan broken', description: 'The fan is not working' });
    expect(r).toMatchObject({ source: 'rules', model: 'keyword-rules' });
  });
});

describe('plain-text generation (llm.service)', () => {
  test('cloudflare: uses the cheaper text model, sends the messages, returns trimmed text', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(cfOk({ response: '  Hello staff.  ' }));
    const { llm } = loadAi(CF_ENV);
    const r = await llm.generateText({ system: 'be brief', user: 'facts here', maxTokens: 123, temperature: 0.2 });
    expect(r).toEqual({ text: 'Hello staff.', model: 'cf:@cf/meta/llama-3.1-8b-instruct-fp8-fast' });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toMatch(/\/ai\/run\/@cf\/meta\/llama-3\.1-8b-instruct-fp8-fast$/);
    expect(JSON.parse(init.body)).toEqual({
      messages: [{ role: 'system', content: 'be brief' }, { role: 'user', content: 'facts here' }],
      max_tokens: 123, temperature: 0.2,
    });
  });

  test.each([
    ['empty reply', () => cfOk({ response: '   ' })],
    ['missing reply', () => cfOk({})],
    ['API error', () => cfFail(429, 'limit')],
  ])('cloudflare %s -> throws (callers decide the fallback)', async (label, make) => {
    jest.spyOn(global, 'fetch').mockResolvedValue(make());
    const { llm } = loadAi(CF_ENV);
    await expect(llm.generateText({ system: 's', user: 'u' })).rejects.toThrow();
  });

  test('local provider talks to Ollama', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ message: { content: 'Local answer' } }) });
    const { llm } = loadAi({ AI_PROVIDER: undefined });
    const r = await llm.generateText({ system: 's', user: 'u', maxTokens: 50 });
    expect(r.text).toBe('Local answer');
    expect(r.model).toMatch(/^ollama:/);
    expect(fetchSpy.mock.calls[0][0]).toMatch(/\/api\/chat$/);
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body).options.num_predict).toBe(50);
  });
});
