const fs = require('fs');
const path = require('path');
const KnowledgeChunk = require('../src/models/knowledgeChunk.model');
const embeddings = require('../src/modules/ai/embeddings.service');
const knowledge = require('../src/modules/knowledge/knowledge.service');
const college = require('../src/modules/knowledge/college-info');

const FAQ = fs.readFileSync(path.join(__dirname, '../src/modules/knowledge/faq.md'), 'utf8');
afterEach(() => jest.restoreAllMocks());

describe('faq.md', () => {
  const entries = knowledge.parseFaq(knowledge.fillPlaceholders(FAQ));

  test('has the expected entries, each with a question and an answer', () => {
    expect(entries.length).toBeGreaterThanOrEqual(18);
    entries.forEach((e) => {
      expect(e.title.length).toBeGreaterThan(5);
      expect(e.text.length).toBeGreaterThan(20);
    });
    const titles = entries.map((e) => e.title);
    ['How can I raise a complaint?', 'How many images can I upload?', 'What is an anonymous complaint?',
      'Can I withdraw my complaint?', 'What if my complaint stays unresolved for a long time?'].forEach((q) => expect(titles).toContain(q));
  });

  test('no placeholder is left unfilled', () => {
    expect(JSON.stringify(entries)).not.toMatch(/\{\{|\}\}/);
  });

  test('contact details come only from college-info.js', () => {
    const all = JSON.stringify(entries);
    expect(all).toContain(college.phone);
    expect(all).toContain(college.email);
    expect(all).toContain('9 AM to 5 PM');
    // every email and every long number in the FAQ must be one we know
    expect([...new Set(require('../src/modules/chat/chat.service').emailsIn(all))]).toEqual([college.email]);
    expect([...new Set(all.match(/\d{6,}/g))].sort()).toEqual(['533255', college.phone].sort());
  });

  test('states the facts the college provided', () => {
    const all = JSON.stringify(entries);
    expect(all).toMatch(/at most 10 days/);
    expect(all).toMatch(/up to 3 images/);
    expect(all).toMatch(/Only students/);
    expect(all).toMatch(/112/);
    college.departments.forEach((d) => expect(all).toContain(d));
  });
});

describe('parseFaq', () => {
  test('splits on "## " headings and ignores the preamble', () => {
    const r = knowledge.parseFaq('intro text\n\n## Q one?\nAnswer one.\nMore.\n\n## Q two?\nAnswer two.\n');
    expect(r).toEqual([{ title: 'Q one?', text: 'Answer one.\nMore.' }, { title: 'Q two?', text: 'Answer two.' }]);
  });
  test('a heading without an answer is dropped, and an empty file is an error', () => {
    expect(knowledge.parseFaq('## Only a title\n\n## Real?\nYes.')).toEqual([{ title: 'Real?', text: 'Yes.' }]);
    expect(() => knowledge.parseFaq('no headings here')).toThrow(/no "## Question" entries/);
  });
});

describe('seed', () => {
  test('embeds everything first, THEN replaces the old rows', async () => {
    const calls = [];
    jest.spyOn(embeddings, 'embedText').mockImplementation(async () => { calls.push('embed'); return [1, 0]; });
    jest.spyOn(KnowledgeChunk, 'deleteMany').mockImplementation(async () => { calls.push('delete'); });
    const insert = jest.spyOn(KnowledgeChunk, 'insertMany').mockImplementation(async () => { calls.push('insert'); });

    const r = await knowledge.seed();
    expect(r.count).toBeGreaterThanOrEqual(18);
    expect(calls.lastIndexOf('embed')).toBeLessThan(calls.indexOf('delete'));
    expect(calls.slice(-2)).toEqual(['delete', 'insert']);
    const rows = insert.mock.calls[0][0];
    expect(rows[0]).toMatchObject({ order: 0, embedding: [1, 0], embeddingModel: embeddings.embeddingModelId() });
    expect(new Set(rows.map((x) => x.sourceHash)).size).toBe(1);
  });

  test('if the AI fails half-way, the existing FAQ rows are NOT deleted', async () => {
    let n = 0;
    jest.spyOn(embeddings, 'embedText').mockImplementation(async () => { n += 1; if (n === 5) throw new Error('quota'); return [1, 0]; });
    const del = jest.spyOn(KnowledgeChunk, 'deleteMany').mockResolvedValue({});
    await expect(knowledge.seed()).rejects.toThrow('quota');
    expect(del).not.toHaveBeenCalled();
  });

  test('seedIfNeeded does nothing when the index is already up to date', async () => {
    jest.spyOn(KnowledgeChunk, 'exists').mockResolvedValue({ _id: 1 });
    const embed = jest.spyOn(embeddings, 'embedText');
    expect(await knowledge.seedIfNeeded()).toEqual({ seeded: false });
    expect(embed).not.toHaveBeenCalled();
  });

  test('seedIfNeeded rebuilds when the FAQ or the AI model changed', async () => {
    jest.spyOn(KnowledgeChunk, 'exists').mockResolvedValue(null);
    jest.spyOn(embeddings, 'embedText').mockResolvedValue([1, 0]);
    jest.spyOn(KnowledgeChunk, 'deleteMany').mockResolvedValue({});
    jest.spyOn(KnowledgeChunk, 'insertMany').mockResolvedValue([]);
    expect((await knowledge.seedIfNeeded()).seeded).toBe(true);
  });
});

describe('retrieve', () => {
  const chunks = [
    { title: 'Far', text: 'a', embedding: [0, 1] },
    { title: 'Near', text: 'b', embedding: [0.8, 0.6] },
    { title: 'Same', text: 'c', embedding: [1, 0] },
  ];
  test('ranks every entry by closeness, only using vectors from the same embedding model', async () => {
    const find = jest.spyOn(KnowledgeChunk, 'find').mockReturnValue({ lean: async () => chunks });
    jest.spyOn(embeddings, 'embedText').mockResolvedValue([1, 0]);
    const r = await knowledge.retrieve('question');
    expect(r.map((c) => c.title)).toEqual(['Same', 'Near', 'Far']);
    expect(r[0].score).toBe(1);
    expect(find).toHaveBeenCalledWith({ embeddingModel: embeddings.embeddingModelId() });
  });
  test('an empty index is reported clearly', async () => {
    jest.spyOn(KnowledgeChunk, 'find').mockReturnValue({ lean: async () => [] });
    await expect(knowledge.retrieve('q')).rejects.toThrow(/seed-knowledge/);
  });
});
