const router = require('express').Router();
const c = require('../controller/firmController');
const { requireAuth } = require('../middleware/auth');
const { requireFirm, requireAdmin } = require('../middleware/access');

router.use('/:firmId', requireAuth, requireFirm, requireAdmin);
router.post('/:firmId/clients', c.createClient);
router.get('/:firmId/members', c.listMembers);
router.post('/:firmId/invites', c.createInvite);
router.post('/:firmId/assignments', c.setAssignment);

module.exports = router;
