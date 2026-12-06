const crypto = require('crypto');
const env = require('../config/env');
const { HttpError } = require('../utils/httpError');

// Protects routes that a scheduler calls (not people). The caller must send the header
//   x-cron-secret: <the value of CRON_SECRET>
// If CRON_SECRET is not set, the route behaves as if it does not exist.
function requireCronSecret(req, res, next) {
  if (!env.CRON_SECRET) return next(new HttpError(404, 'Route not found'));

  const given = Buffer.from(String(req.get('x-cron-secret') ?? ''));
  const expected = Buffer.from(env.CRON_SECRET);
  // timingSafeEqual compares in constant time (an attacker cannot learn the secret from response times),
  // but it throws on different lengths, so the length is checked first.
  const ok = given.length === expected.length && crypto.timingSafeEqual(given, expected);
  if (!ok) return next(new HttpError(401, 'Unauthorized'));
  return next();
}

module.exports = { requireCronSecret };
