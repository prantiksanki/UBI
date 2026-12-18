const router = require('express').Router();
const multer = require('multer');
const config = require('../config');
const c = require('../controller/firmController');
const { requireAuth } = require('../middleware/auth');
const { requireFirm, requireAdmin } = require('../middleware/access');

const zip = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.limits.zipBytes, files: 1 } }).single('file');

router.use('/:firmId', requireAuth, requireFirm, requireAdmin);
router.post('/:firmId/import', zip, c.importZip);
router.post('/:firmId/clients', c.createClient);
router.delete('/:firmId/clients/:clientId', c.deleteClient);
router.get('/:firmId/members', c.listMembers);
router.post('/:firmId/invites', c.createInvite);
router.post('/:firmId/assignments', c.setAssignment);

module.exports = router;
