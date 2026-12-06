const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { requireCronSecret } = require('../../middleware/cronSecret');
const escalation = require('../../jobs/escalation.job');

// Someone guessing the secret gets at most 20 tries per 15 minutes.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ success: false, message: 'Too many requests' }),
});

// POST /internal/escalate     header: x-cron-secret
// Escalates every complaint that has waited longer than its department's escalation period.
// Safe to call as often as you like: complaints that are already escalated are skipped.
router.post('/escalate', limiter, requireCronSecret, async (req, res) => {
  const { escalated } = await escalation.runEscalation();
  res.json({ success: true, escalated });
});

module.exports = router;
