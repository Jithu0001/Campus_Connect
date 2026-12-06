const Complaints = require('../../models/complaint.model');
const { redact } = require('../ai/triage.service');

const CLOSED = ['Resolved', 'Closed'];
const DAY_MS = 24 * 60 * 60 * 1000;

const count = (rows) => rows?.[0]?.n ?? 0;
const toMap = (rows = []) => Object.fromEntries(rows.map((r) => [r._id ?? 'Unknown', r.n]));
const toList = (rows = []) => rows.map((r) => ({ name: r._id ?? 'Unknown', count: r.n }));

// scope: {} for admins, { assignedTo: <ObjectId> } for a HOD.
// Every number in the digest is computed here with MongoDB; the AI only phrases them.
async function collectFacts({ scope, days, includeBranches }) {
  const since = new Date(Date.now() - days * DAY_MS);

  const [agg] = await Complaints.aggregate([
    { $match: { ...scope, createdAt: { $gte: since } } },
    {
      $facet: {
        total: [{ $count: 'n' }],
        byStatus: [{ $group: { _id: '$status', n: { $sum: 1 } } }],
        byUrgency: [{ $group: { _id: '$urgency', n: { $sum: 1 } } }],
        byCategory: [
          { $match: { 'ai.category': { $exists: true } } },
          { $group: { _id: '$ai.category', n: { $sum: 1 } } },
          { $sort: { n: -1 } },
          { $limit: 5 },
        ],
        byBranch: [{ $group: { _id: '$branchName', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 6 }],
        urgentOpen: [
          { $match: { urgency: 'High', status: { $nin: CLOSED } } },
          { $sort: { createdAt: -1 } },
          { $limit: 3 },
          { $project: { complaintTitle: 1, branchName: 1, status: 1 } },
        ],
        clusters: [
          { $match: { 'ai.similar.0': { $exists: true } } },
          { $addFields: { related: { $size: '$ai.similar' } } },
          { $sort: { related: -1 } },
          { $limit: 3 },
          { $project: { complaintTitle: 1, related: 1 } },
        ],
        aiPending: [{ $match: { 'ai.status': { $in: ['pending', 'processing'] } } }, { $count: 'n' }],
      },
    },
  ]);

  const [openBacklog, escalatedNow] = await Promise.all([
    Complaints.countDocuments({ ...scope, status: { $nin: CLOSED } }),
    Complaints.countDocuments({ ...scope, status: 'Escalated' }),
  ]);

  const facts = {
    periodDays: days,
    submitted: count(agg?.total),
    byStatus: toMap(agg?.byStatus),
    byUrgency: toMap(agg?.byUrgency),
    topCategories: toList(agg?.byCategory),
    openBacklog,
    escalatedNow,
    // titles go through the same privacy filter as everything sent to the AI
    urgentOpen: (agg?.urgentOpen ?? []).map((c) => ({
      title: redact(c.complaintTitle), department: c.branchName, status: c.status,
    })),
    duplicateClusters: (agg?.clusters ?? []).map((c) => ({ title: redact(c.complaintTitle), similarComplaints: c.related })),
    waitingForAi: count(agg?.aiPending),
  };
  if (includeBranches) facts.byDepartment = toList(agg?.byBranch);
  return facts;
}

module.exports = { collectFacts };
