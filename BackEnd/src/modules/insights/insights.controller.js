const { z } = require('zod');
const service = require('./insights.service');
const { HttpError } = require('../../utils/httpError');

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(30).default(7),
  refresh: z.enum(['true', 'false']).default('false'),
});

const digest = async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(400, `${issue.path.join('.')}: ${issue.message}`);
  }
  const { days, refresh } = parsed.data;
  const result = await service.getDigest({ user: req.user, days, refresh: refresh === 'true' });
  res.json({ success: true, ...result });
};

module.exports = { digest };
