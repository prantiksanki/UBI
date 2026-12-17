const router = require('express').Router();
const c = require('../controller/authController');
const { requireAuth } = require('../middleware/auth');

router.post('/signup', c.signup);
router.post('/login', c.login);
router.post('/logout', c.logout);
router.post('/accept-invite', requireAuth, c.acceptInvite);
router.get('/me', requireAuth, c.me);

module.exports = router;
