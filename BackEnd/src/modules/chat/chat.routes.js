const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const ctrl = require('./chat.controller');
const { authenticate, requireRole } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { chatSchema } = require('./chat.schemas');

// Each message uses a little of the free daily AI quota, so cap it per user (not per IP:
// many students share one college Wi-Fi address).
const chatLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user?.id ?? 'unknown'),
  handler: (req, res) =>
    res.status(429).json({ success: false, message: 'You are sending messages too quickly. Please wait a few minutes.' }),
});

// POST /api/chat   { message, history? }   -> { reply, grounded, sources }
// The FAQ is public information about the system, so every logged-in role may ask.
router.post(
  '/chat',
  authenticate,
  requireRole('student', 'hod', 'admin'),
  chatLimiter,
  validate({ body: chatSchema }),
  ctrl.chat
);

// GET /api/chat/intro  -> { assistant: { name, tagline, greeting } }
router.get('/chat/intro', authenticate, requireRole('student', 'hod', 'admin'), ctrl.intro);

module.exports = router;
