const router = require('express').Router();
const multer = require('multer');
const config = require('../config');
const docs = require('../controller/documentController');
const chat = require('../controller/chatController');
const { requireAuth } = require('../middleware/auth');
const { requireClientAccess } = require('../middleware/access');

const files = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.limits.fileBytes, files: config.limits.filesPerRequest },
}).array('files');

// Every route below is checked for firm and client access first.
router.use('/:clientId', requireAuth, requireClientAccess);
router.get('/:clientId/documents', docs.list);
router.post('/:clientId/documents', files, docs.upload);
router.get('/:clientId/documents/:docId', docs.detail);
router.get('/:clientId/documents/:docId/export', docs.exportJson);
router.get('/:clientId/documents/:docId/file', docs.original);
router.post('/:clientId/documents/:docId/retry', docs.retry);
router.delete('/:clientId/documents/:docId', docs.remove);
router.post('/:clientId/chat', chat.chat);
router.get('/:clientId/chat', chat.history);

module.exports = router;
