const request = require('supertest');
const app = require('../src/app');
const escalation = require('../src/jobs/escalation.job');

const SECRET = process.env.CRON_SECRET; // set in tests/setup-env.js
const call = (headers = {}, appUnderTest = app) => request(appUnderTest).post('/internal/escalate').set(headers);

// A fresh copy of the app, so rate-limit counters from other tests do not interfere.
function freshApp(overrides = {}) {
  const keys = Object.keys(overrides);
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  keys.forEach((k) => (overrides[k] === undefined ? delete process.env[k] : (process.env[k] = overrides[k])));
  try {
    let fresh;
    jest.isolateModules(() => { fresh = require('../src/app'); });
    return fresh;
  } finally {
    keys.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])));
  }
}

afterEach(() => jest.restoreAllMocks());

describe('POST /internal/escalate', () => {
  test('the right secret runs the escalation and reports how many complaints moved', async () => {
    const run = jest.spyOn(escalation, 'runEscalation').mockResolvedValue({ escalated: 3 });
    const res = await call({ 'x-cron-secret': SECRET });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, escalated: 3 });
    expect(run).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['no secret', {}],
    ['a wrong secret', { 'x-cron-secret': 'x'.repeat(48) }],
    ['a secret of a different length (must not crash)', { 'x-cron-secret': 'short' }],
    ['an empty secret', { 'x-cron-secret': '' }],
    ['the secret with one extra character', { 'x-cron-secret': `${SECRET}x` }],
    ['a normal user token instead', { Authorization: 'Bearer abc' }],
  ])('%s -> 401 and nothing is escalated', async (label, headers) => {
    const run = jest.spyOn(escalation, 'runEscalation');
    const res = await call(headers);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Unauthorized' });
    expect(run).not.toHaveBeenCalled();
  });

  test('the secret is only accepted in the header, never in the URL or body', async () => {
    const run = jest.spyOn(escalation, 'runEscalation');
    const res = await request(app).post(`/internal/escalate?x-cron-secret=${SECRET}`).send({ secret: SECRET, 'x-cron-secret': SECRET });
    expect(res.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  test('only POST works (a browser visit or a GET does nothing)', async () => {
    const run = jest.spyOn(escalation, 'runEscalation');
    expect((await request(app).get('/internal/escalate').set({ 'x-cron-secret': SECRET })).status).toBe(404);
    expect(run).not.toHaveBeenCalled();
  });

  test('a failing job gives a safe 500, with no details leaked', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(escalation, 'runEscalation').mockRejectedValue(new Error('mongodb://user:secret@host failed'));
    const res = await call({ 'x-cron-secret': SECRET });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: 'Internal Server Error' });
  });

  test('with CRON_SECRET unset the route does not exist (even if someone sends a header)', async () => {
    const off = freshApp({ CRON_SECRET: undefined });
    const run = jest.spyOn(escalation, 'runEscalation');
    const res = await call({ 'x-cron-secret': 'anything' }, off);
    expect(res.status).toBe(404);
    expect(run).not.toHaveBeenCalled();
  });

  test('guessing is limited: the 21st attempt in 15 minutes gets 429', async () => {
    const fresh = freshApp();
    for (let i = 0; i < 20; i += 1) expect((await call({ 'x-cron-secret': 'wrong' }, fresh)).status).toBe(401);
    expect((await call({ 'x-cron-secret': 'wrong' }, fresh)).status).toBe(429);
  });
});

describe('CRON_SECRET setting', () => {
  const loadEnv = (value) => {
    const saved = process.env.CRON_SECRET;
    if (value === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = value;
    try {
      let env;
      jest.isolateModules(() => { env = require('../src/config/env'); });
      return env;
    } finally {
      process.env.CRON_SECRET = saved;
    }
  };
  test('a secret shorter than 32 characters is refused at startup', () => {
    expect(() => loadEnv('too-short')).toThrow(/CRON_SECRET/);
  });
  test('an empty value (CRON_SECRET= in .env) simply switches the route off', () => {
    expect(loadEnv('').CRON_SECRET).toBeUndefined();
    expect(loadEnv(undefined).CRON_SECRET).toBeUndefined();
  });
  test('a 32+ character secret is accepted', () => {
    expect(loadEnv('a'.repeat(32)).CRON_SECRET).toBe('a'.repeat(32));
  });
});
