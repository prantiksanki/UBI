// The only place that decides who may touch a firm or a client workspace.
const db = require('../db');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID.test(v);
// Denied and missing look the same, so ids cannot be probed.
const notFound = (res) => res.status(404).json({ error: 'Not found' });

async function requireFirm(req, res, next) {
  const { firmId } = req.params;
  if (!isUuid(firmId)) return notFound(res);
  const m = await db.one('SELECT role FROM memberships WHERE user_id=$1 AND firm_id=$2', [req.userId, firmId]);
  if (!m) return notFound(res);
  req.firmId = firmId;
  req.role = m.role;
  next();
}

function requireAdmin(req, res, next) {
  if (req.role !== 'owner' && req.role !== 'admin') {
    return res.status(403).json({ error: 'Only a firm owner or admin can do this' });
  }
  next();
}

// Owners and admins see every client of their firm; everyone else needs an assignment.
async function requireClientAccess(req, res, next) {
  const { clientId } = req.params;
  if (!isUuid(clientId)) return notFound(res);
  const row = await db.one(
    `SELECT c.id, c.firm_id, c.name, m.role
       FROM clients c
       JOIN memberships m ON m.firm_id = c.firm_id AND m.user_id = $2
      WHERE c.id = $1
        AND (m.role IN ('owner','admin')
             OR EXISTS (SELECT 1 FROM assignments a WHERE a.client_id = c.id AND a.user_id = $2))`,
    [clientId, req.userId],
  );
  if (!row) return notFound(res);
  req.workspace = row;
  next();
}

module.exports = { requireFirm, requireAdmin, requireClientAccess, isUuid, notFound };
