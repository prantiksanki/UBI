const jwt = require('jsonwebtoken');
const config = require('../config');

const COOKIE = 'session';

function startSession(res, userId) {
  const token = jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: '12h' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
    maxAge: 12 * 60 * 60 * 1000,
  });
}

function endSession(res) {
  res.clearCookie(COOKIE);
}

function requireAuth(req, res, next) {
  try {
    req.userId = jwt.verify(req.cookies[COOKIE], config.jwtSecret).sub;
    next();
  } catch {
    res.status(401).json({ error: 'Please sign in' });
  }
}

module.exports = { startSession, endSession, requireAuth };
