const bcrypt = require('bcryptjs');
const db = require('../db');
const { startSession, endSession } = require('../middleware/auth');

const clean = (v, max = 100) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function findInvite(query, token) {
  const { rows } = await query(
    'SELECT * FROM invites WHERE token=$1 AND used_at IS NULL AND expires_at > now() FOR UPDATE',
    [token],
  );
  return rows[0];
}

async function redeem(query, invite, userId) {
  await query(
    'INSERT INTO memberships (user_id, firm_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
    [userId, invite.firm_id, invite.role],
  );
  if (invite.client_id) {
    await query('INSERT INTO assignments (client_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [invite.client_id, userId]);
  }
  await query('UPDATE invites SET used_at=now() WHERE token=$1', [invite.token]);
}

// Signing up creates a new firm, or joins exactly the firm named by an invite.
async function signup(req, res) {
  const body = req.body ?? {};
  const email = clean(body.email).toLowerCase();
  const name = clean(body.name);
  const firmName = clean(body.firmName);
  const token = clean(body.inviteToken);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!/^\S+@\S+\.\S+$/.test(email) || !name || password.length < 8 || password.length > 72) {
    return res.status(400).json({ error: 'Give a name, a valid email and a password of 8 to 72 characters' });
  }
  if (!token && !firmName) return res.status(400).json({ error: 'Give your practice a name' });
  const hash = await bcrypt.hash(password, 10);

  const result = await db.tx(async (q) => {
    let invite;
    if (token) {
      invite = await findInvite(q, token);
      if (!invite || invite.email !== email) return { error: 'This invite is not valid for that email' };
    }
    const { rows } = await q(
      'INSERT INTO users (email, name, password_hash) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING RETURNING id',
      [email, name, hash],
    );
    if (!rows[0]) return { error: 'An account with this email already exists' };
    const userId = rows[0].id;
    if (invite) await redeem(q, invite, userId);
    else {
      const firm = (await q('INSERT INTO firms (name) VALUES ($1) RETURNING id', [firmName])).rows[0];
      await q("INSERT INTO memberships (user_id, firm_id, role) VALUES ($1,$2,'owner')", [userId, firm.id]);
    }
    return { userId };
  });

  if (result.error) return res.status(400).json({ error: result.error });
  startSession(res, result.userId);
  res.status(201).json({ ok: true });
}

async function login(req, res) {
  const email = clean(req.body?.email).toLowerCase();
  const user = await db.one('SELECT id, password_hash FROM users WHERE email=$1', [email]);
  if (!user || !(await bcrypt.compare(String(req.body.password ?? ''), user.password_hash))) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  startSession(res, user.id);
  res.json({ ok: true });
}

function logout(req, res) {
  endSession(res);
  res.json({ ok: true });
}

async function acceptInvite(req, res) {
  const user = await db.one('SELECT email FROM users WHERE id=$1', [req.userId]);
  const firmId = await db.tx(async (q) => {
    const invite = await findInvite(q, clean(req.body?.inviteToken));
    if (!invite || invite.email !== user.email) return null;
    await redeem(q, invite, req.userId);
    return invite.firm_id;
  });
  if (!firmId) return res.status(400).json({ error: 'This invite is not valid for your account' });
  res.json({ ok: true, firmId });
}

// Everything the signed-in user may see, for the firm and client switchers.
async function me(req, res) {
  const user = await db.one('SELECT id, name, email FROM users WHERE id=$1', [req.userId]);
  if (!user) return res.status(401).json({ error: 'Please sign in' });
  const firms = await db.all(
    'SELECT f.id, f.name, m.role FROM memberships m JOIN firms f ON f.id=m.firm_id WHERE m.user_id=$1 ORDER BY f.name',
    [req.userId],
  );
  const clients = await db.all(
    `SELECT c.id, c.firm_id, c.name FROM clients c
       JOIN memberships m ON m.firm_id=c.firm_id AND m.user_id=$1
      WHERE m.role IN ('owner','admin')
         OR EXISTS (SELECT 1 FROM assignments a WHERE a.client_id=c.id AND a.user_id=$1)
      ORDER BY c.name`,
    [req.userId],
  );
  res.json({ user, firms: firms.map((f) => ({ ...f, clients: clients.filter((c) => c.firm_id === f.id) })) });
}

module.exports = { signup, login, logout, acceptInvite, me };
