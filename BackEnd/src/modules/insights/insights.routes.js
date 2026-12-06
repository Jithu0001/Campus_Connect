const router = require('express').Router();
const ctrl = require('./insights.controller');
const { authenticate, requireRole } = require('../../middleware/auth');

// GET /api/insights/digest?days=7&refresh=true     (HOD: own complaints, admin: everything)
router.get('/insights/digest', authenticate, requireRole('hod', 'admin'), ctrl.digest);

module.exports = router;
