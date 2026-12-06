const request = require('supertest');
const mongoose = require('mongoose');

const app = require('../src/app');
const Complaints = require('../src/models/complaint.model');
const InsightDigest = require('../src/models/insightDigest.model');
const llm = require('../src/modules/ai/llm.service');
const service = require('../src/modules/insights/insights.service');
const { token, bearer, ID } = require('./helpers');

// What MongoDB's aggregation returns for a busy week.
const AGG = [{
  total: [{ n: 23 }],
  byStatus: [{ _id: 'Submitted', n: 15 }, { _id: 'Resolved', n: 8 }],
  byUrgency: [{ _id: 'High', n: 4 }, { _id: 'Medium', n: 9 }, { _id: 'Low', n: 10 }],
  byCategory: [{ _id: 'Hostel', n: 9 }, { _id: 'Infrastructure', n: 6 }],
  byBranch: [{ _id: 'ECE', n: 14 }, { _id: 'CSE', n: 9 }],
  urgentOpen: [{ complaintTitle: 'Sparks near switchboard, mail ravi@college.edu', branchName: 'ECE', status: 'Submitted' }],
  clusters: [{ complaintTitle: 'No water in block B', related: 2 }],
  aiPending: [{ n: 1 }],
}];

function arrangeDatabase({ cached = null } = {}) {
  const aggregate = jest.spyOn(Complaints, 'aggregate').mockResolvedValue(AGG);
  const countDocuments = jest.spyOn(Complaints, 'countDocuments').mockImplementation(async (filter) => (filter.status === 'Escalated' ? 2 : 11));
  jest.spyOn(InsightDigest, 'findOne').mockReturnValue({ lean: async () => cached });
  const save = jest.spyOn(InsightDigest, 'updateOne').mockResolvedValue({});
  return { aggregate, countDocuments, save };
}
const goodText = 'There are 4 High urgency items, with 11 complaints open and 2 escalated. Hostel (9) is the most common category.';

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('GET /api/insights/digest: access control', () => {
  test('no token -> 401, student -> 403', async () => {
    expect((await request(app).get('/api/insights/digest')).status).toBe(401);
    expect((await request(app).get('/api/insights/digest').set(bearer(token.student()))).status).toBe(403);
  });
  test.each(['days=0', 'days=31', 'days=abc', 'refresh=maybe'])('bad query %s -> 400, and nothing is queried', async (q) => {
    const { aggregate } = arrangeDatabase();
    const res = await request(app).get(`/api/insights/digest?${q}`).set(bearer(token.admin()));
    expect(res.status).toBe(400);
    expect(aggregate).not.toHaveBeenCalled();
  });
  test('a HOD token without an id is refused', async () => {
    const { sign } = require('./helpers');
    const res = await request(app).get('/api/insights/digest').set(bearer(sign({ role: 'hod' })));
    expect(res.status).toBe(401);
  });
});

describe('digest content', () => {
  test('admin: facts come from the database, narrative from the AI, personal data removed', async () => {
    const { aggregate, save } = arrangeDatabase();
    const gen = jest.spyOn(llm, 'generateText').mockResolvedValue({ text: goodText, model: 'cf:test' });

    const res = await request(app).get('/api/insights/digest').set(bearer(token.admin()));
    expect(res.status).toBe(200);
    expect(res.body.digest).toMatchObject({ text: goodText, source: 'ai', model: 'cf:test', periodDays: 7, cached: false });

    // facts
    expect(res.body.facts).toMatchObject({
      submitted: 23, openBacklog: 11, escalatedNow: 2, waitingForAi: 1,
      byUrgency: { High: 4, Medium: 9, Low: 10 },
      topCategories: [{ name: 'Hostel', count: 9 }, { name: 'Infrastructure', count: 6 }],
      byDepartment: [{ name: 'ECE', count: 14 }, { name: 'CSE', count: 9 }],
    });
    expect(res.body.facts.urgentOpen[0].title).not.toContain('ravi@college.edu');

    // admin sees all departments: no assignedTo filter; the AI got the facts but nothing personal
    expect(aggregate.mock.calls[0][0][0].$match).not.toHaveProperty('assignedTo');
    expect(gen.mock.calls[0][0].user).not.toContain('ravi@college.edu');
    expect(save.mock.calls[0][0]).toEqual({ key: 'admin:all:7' });
    expect(save.mock.calls[0][2]).toEqual({ upsert: true });
  });

  test('HOD: only their own complaints, no per-department breakdown, own cache key', async () => {
    const { aggregate, countDocuments, save } = arrangeDatabase();
    jest.spyOn(llm, 'generateText').mockResolvedValue({ text: goodText, model: 'm' });
    const res = await request(app).get('/api/insights/digest?days=14').set(bearer(token.hod()));
    expect(res.status).toBe(200);
    const match = aggregate.mock.calls[0][0][0].$match;
    expect(String(match.assignedTo)).toBe(ID.hod);
    expect(match.assignedTo).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(String(countDocuments.mock.calls[0][0].assignedTo)).toBe(ID.hod);
    expect(res.body.facts).not.toHaveProperty('byDepartment');
    expect(res.body.facts.periodDays).toBe(14);
    expect(save.mock.calls[0][0]).toEqual({ key: `hod:${ID.hod}:14` });
  });
});

describe('the AI text is never trusted blindly', () => {
  test.each([
    ['an invented number', 'There were 57 complaints this week.'],
    ['a percentage the AI calculated', 'About 40% of the 23 complaints are urgent.'],
  ])('%s -> replaced by the template narrative', async (label, bad) => {
    arrangeDatabase();
    jest.spyOn(llm, 'generateText').mockResolvedValue({ text: bad, model: 'm' });
    const res = await request(app).get('/api/insights/digest').set(bearer(token.admin()));
    expect(res.body.digest.source).toBe('template');
    expect(res.body.digest.text).toContain('23 complaint(s) were submitted');
    expect(res.body.digest.text).not.toContain('57');
  });

  test('AI unavailable -> template narrative, the feature still works', async () => {
    arrangeDatabase();
    jest.spyOn(llm, 'generateText').mockRejectedValue(new Error('Cloudflare AI request failed: daily limit'));
    const res = await request(app).get('/api/insights/digest').set(bearer(token.admin()));
    expect(res.status).toBe(200);
    expect(res.body.digest).toMatchObject({ source: 'template', model: 'template' });
    expect(res.body.digest.text).toMatch(/4 of them are High urgency/);
    expect(res.body.digest.text).toMatch(/Hostel \(9\)/);
  });

  test('numbersAreGrounded accepts only numbers present in the facts', () => {
    const facts = { periodDays: 7, submitted: 23, titles: ['Block 3'] };
    expect(service.numbersAreGrounded('23 complaints in 7 days, one about block 3', facts)).toBe(true);
    expect(service.numbersAreGrounded('24 complaints', facts)).toBe(false);
    expect(service.numbersAreGrounded('no numbers at all', facts)).toBe(true);
  });

  test('template handles a quiet week', () => {
    const text = service.templateNarrative({ periodDays: 7, submitted: 0, openBacklog: 3, byUrgency: {}, urgentOpen: [], topCategories: [], duplicateClusters: [], escalatedNow: 0 });
    expect(text).toBe('No new complaints were submitted in the last 7 days. 3 complaint(s) remain open.');
  });
});

describe('caching protects the free AI quota', () => {
  const fresh = (ageMs) => ({
    key: 'admin:all:7', text: 'cached text', source: 'ai', model: 'm', facts: { periodDays: 7, submitted: 1 },
    generatedAt: new Date(Date.now() - ageMs), expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  test('a valid cached digest is returned without touching the database or the AI', async () => {
    const { aggregate } = arrangeDatabase({ cached: fresh(60 * 60 * 1000) });
    const gen = jest.spyOn(llm, 'generateText');
    const res = await request(app).get('/api/insights/digest').set(bearer(token.admin()));
    expect(res.body.digest).toMatchObject({ text: 'cached text', cached: true });
    expect(aggregate).not.toHaveBeenCalled();
    expect(gen).not.toHaveBeenCalled();
  });

  test('refresh is ignored if the digest is under 5 minutes old', async () => {
    const { aggregate } = arrangeDatabase({ cached: fresh(60 * 1000) });
    const res = await request(app).get('/api/insights/digest?refresh=true').set(bearer(token.admin()));
    expect(res.body.digest.cached).toBe(true);
    expect(aggregate).not.toHaveBeenCalled();
  });

  test('refresh regenerates once the digest is older than 5 minutes', async () => {
    const { aggregate } = arrangeDatabase({ cached: fresh(10 * 60 * 1000) });
    jest.spyOn(llm, 'generateText').mockResolvedValue({ text: goodText, model: 'm' });
    const res = await request(app).get('/api/insights/digest?refresh=true').set(bearer(token.admin()));
    expect(res.body.digest).toMatchObject({ cached: false, text: goodText });
    expect(aggregate).toHaveBeenCalledTimes(1);
  });

  test('an expired cache row is treated as missing', async () => {
    const expired = { ...fresh(5 * 60 * 60 * 1000), expiresAt: new Date(Date.now() - 1000) };
    const { aggregate } = arrangeDatabase({ cached: expired });
    jest.spyOn(llm, 'generateText').mockResolvedValue({ text: goodText, model: 'm' });
    await request(app).get('/api/insights/digest').set(bearer(token.admin()));
    expect(aggregate).toHaveBeenCalledTimes(1);
  });
});

describe('cache model', () => {
  test('rows delete themselves after they expire (TTL index)', () => {
    const idx = InsightDigest.schema.path('expiresAt').options.index;
    expect(idx).toEqual({ expireAfterSeconds: 0 });
  });
});
