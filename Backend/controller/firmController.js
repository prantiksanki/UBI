const crypto = require('node:crypto');
const archive = require('../services/archive');
const worker = require('../services/worker');
const { storeAll } = require('./documentController');
const db = require('../db');
const { isUuid } = require('../middleware/access');

const clean = (v) => (typeof v === 'string' ? v.trim().slice(0, 100) : '');

async function createClient(req, res) {
  const name = clean(req.body?.name);
  if (!name) return res.status(400).json({ error: 'Client name is required' });
  const client = await db.one(
    'INSERT INTO clients (firm_id, name) VALUES ($1,$2) ON CONFLICT (firm_id, name) DO NOTHING RETURNING id, name',
    [req.firmId, name],
  );
  if (!client) return res.status(409).json({ error: 'A client with this name already exists' });
  res.status(201).json(client);
}

async function listMembers(req, res) {
  const members = await db.all(
    `SELECT u.id, u.name, u.email, m.role,
            COALESCE(array_agg(a.client_id) FILTER (WHERE a.client_id IS NOT NULL), '{}') AS client_ids
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN assignments a ON a.user_id = u.id
             AND a.client_id IN (SELECT id FROM clients WHERE firm_id = $1)
      WHERE m.firm_id = $1
      GROUP BY u.id, u.name, u.email, m.role
      ORDER BY u.name`,
    [req.firmId],
  );
  res.json(members);
}

async function createInvite(req, res) {
  const email = clean(req.body?.email).toLowerCase();
  const role = req.body?.role;
  const clientId = req.body?.clientId || null;
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'A valid email is required' });
  if (!['admin', 'accountant', 'client'].includes(role)) return res.status(400).json({ error: 'Unknown role' });
  if (role === 'admin' && req.role !== 'owner') return res.status(403).json({ error: 'Only the owner can invite admins' });
  if (role === 'client' && !clientId) return res.status(400).json({ error: 'A client user needs a client workspace' });
  if (clientId && !(isUuid(clientId) && (await db.one('SELECT 1 FROM clients WHERE id=$1 AND firm_id=$2', [clientId, req.firmId])))) {
    return res.status(404).json({ error: 'Not found' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  await db.query(
    "INSERT INTO invites (token, firm_id, email, role, client_id, expires_at) VALUES ($1,$2,$3,$4,$5, now() + interval '7 days')",
    [token, req.firmId, email, role, clientId],
  );
  res.status(201).json({ inviteToken: token, email, role });
}

async function setAssignment(req, res) {
  const { clientId, userId, assigned } = req.body ?? {};
  if (!isUuid(clientId) || !isUuid(userId)) return res.status(400).json({ error: 'clientId and userId are required' });
  const member = await db.one(
    `SELECT m.role FROM clients c JOIN memberships m ON m.firm_id=c.firm_id
      WHERE c.id=$1 AND c.firm_id=$2 AND m.user_id=$3`,
    [clientId, req.firmId, userId],
  );
  if (!member) return res.status(404).json({ error: 'Not found' });
  if (assigned === false) {
    await db.query('DELETE FROM assignments WHERE client_id=$1 AND user_id=$2', [clientId, userId]);
  } else {
    if (member.role === 'client' && (await db.one(
      'SELECT 1 FROM assignments a JOIN clients c ON c.id=a.client_id WHERE a.user_id=$1 AND c.firm_id=$2 AND c.id<>$3',
      [userId, req.firmId, clientId],
    ))) {
      return res.status(400).json({ error: 'A client user can belong to only one workspace' });
    }
    await db.query('INSERT INTO assignments (client_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [clientId, userId]);
  }
  res.json({ ok: true });
}

// Imports documents from a ZIP into client workspaces, one client per folder.
//  - preview: lists the folders that hold files, so the person can pick which are clients.
//  - plan: [{ folder, client }]: the chosen folders and the client name for each.
//  - neither: each top-level folder is a client (a single wrapper folder around client folders is ignored).
const MAX_NEW_CLIENTS = 20;
const tidyName = (folder) => folder.replace(/^client[_\s-]+/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
const dirOf = (p) => p.split('/').slice(0, -1).join('/');
const baseOf = (p) => p.split('/').at(-1);

async function importZip(req, res) {
  const file = req.file;
  if (!file || !archive.isZip(file.buffer)) return res.status(400).json({ error: 'Upload a ZIP file' });
  const { files, skipped } = archive.expand(file.buffer);
  const entries = files.map((e) => ({ ...e, dir: dirOf(e.path), base: baseOf(e.path) }));

  if (req.body?.preview) {
    const known = await db.all('SELECT name FROM clients WHERE firm_id=$1', [req.firmId]);
    const names = new Set(known.map((c) => c.name.toLowerCase()));
    const byDir = new Map();
    for (const e of entries.filter((x) => x.dir)) byDir.set(e.dir, [...(byDir.get(e.dir) ?? []), e]);
    const folders = [...byDir].map(([path, list]) => ({
      path,
      files: list.length,
      suggestedName: tidyName(path.split('/').at(-1)),
      exists: names.has(tidyName(path.split('/').at(-1)).toLowerCase()),
      sample: list.slice(0, 3).map((x) => x.base),
    })).sort((x, y) => x.path.localeCompare(y.path));
    return res.json({ folders, looseFiles: entries.filter((x) => !x.dir).length, skipped: skipped.length });
  }

  const results = skipped.map((s) => ({ client: null, filename: s.path || file.originalname, accepted: false, error: s.reason }));
  const groups = new Map(); // client name -> entries
  const add = (name, list) => groups.set(name, [...(groups.get(name) ?? []), ...list]);

  let plan = null;
  if (req.body?.plan) {
    try { plan = JSON.parse(req.body.plan); } catch { return res.status(400).json({ error: 'The import plan could not be read' }); }
    if (!Array.isArray(plan) || plan.length > 100 || plan.some((p) => typeof p?.folder !== 'string' || typeof p?.client !== 'string')) {
      return res.status(400).json({ error: 'The import plan is not valid' });
    }
  }

  if (plan) {
    for (const p of plan) {
      const name = tidyName(p.client);
      const list = entries.filter((e) => e.dir === p.folder);
      if (!name) results.push(...list.map((e) => ({ client: null, filename: e.path, accepted: false, error: 'No client name given' })));
      else add(name, list);
    }
  } else {
    // A single outer folder that only holds the client folders (like "demo-files/Juniper/...") is not a client.
    const parts = entries.map((e) => ({ ...e, segments: e.path.split('/').filter(Boolean) }));
    const known = await db.all('SELECT name FROM clients WHERE firm_id=$1', [req.firmId]);
    const names = new Set(known.map((c) => c.name.toLowerCase()));
    const tops = new Set(parts.map((p) => p.segments[0]));
    if (tops.size === 1 && parts.every((p) => p.segments.length >= 3)) {
      const inner = new Set(parts.map((p) => p.segments[1]));
      if (!names.has(tidyName([...tops][0]).toLowerCase()) && inner.size >= 2) for (const p of parts) p.segments.shift();
    }
    for (const p of parts) {
      if (p.segments.length < 2) results.push({ client: null, filename: p.path, accepted: false, error: 'Put documents in a folder named after the client' });
      else add(tidyName(p.segments[0]), [p]);
    }
  }

  const known = await db.all('SELECT id, name FROM clients WHERE firm_id=$1', [req.firmId]);
  const byName = new Map(known.map((c) => [c.name.toLowerCase(), c]));
  let created = 0;
  for (const [name, list] of groups) {
    let client = byName.get(name.toLowerCase());
    if (!client) {
      if (created >= MAX_NEW_CLIENTS) {
        for (const e of list) results.push({ client: name, filename: e.path, accepted: false, error: `Only ${MAX_NEW_CLIENTS} new clients can be created per import` });
        continue;
      }
      client = (await db.query('INSERT INTO clients (firm_id, name) VALUES ($1,$2) ON CONFLICT (firm_id, name) DO UPDATE SET name=EXCLUDED.name RETURNING id, name', [req.firmId, name])).rows[0];
      byName.set(name.toLowerCase(), client);
      created++;
    }
    const stored = await storeAll(
      { id: client.id, firm_id: req.firmId },
      list.map((e) => ({ originalname: Buffer.from(e.base ?? e.segments.at(-1), 'utf8').toString('latin1'), buffer: e.buffer, size: e.buffer.length })),
    );
    for (const r of stored) results.push({ client: client.name, ...r });
  }
  worker.wake();
  res.status(results.some((r) => r.accepted) ? 202 : 400).json({ results, createdClients: created });
}

// Removing a client removes its documents, chats and access. Only the firm's own clients can be removed.
async function deleteClient(req, res) {
  const { clientId } = req.params;
  const gone = isUuid(clientId) && (await db.one('DELETE FROM clients WHERE id=$1 AND firm_id=$2 RETURNING id', [clientId, req.firmId]));
  if (!gone) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
}

module.exports = { deleteClient, importZip, createClient, listMembers, createInvite, setAssignment };
