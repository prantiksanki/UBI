const db = require('../db');
const { ask } = require('../services/search');
const { isUuid, notFound } = require('../middleware/access');

async function chat(req, res) {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 500) : '';
  const documentId = req.body?.documentId || null;
  if (!question) return res.status(400).json({ error: 'Type a question' });
  if (documentId) {
    const ready = isUuid(documentId) && (await db.one(
      "SELECT 1 FROM documents WHERE id=$1 AND client_id=$2 AND status='ready'",
      [documentId, req.workspace.id],
    ));
    if (!ready) return notFound(res);
  }
  const answer = await ask({ client: req.workspace, question, documentId });
  await db.query('INSERT INTO messages (client_id, user_id, document_id, question, answer) VALUES ($1,$2,$3,$4,$5)', [
    req.workspace.id, req.userId, documentId, question, JSON.stringify(answer),
  ]);
  res.json(answer);
}

// History is per user and per client workspace.
async function history(req, res) {
  res.json(await db.all(
    'SELECT id, question, document_id, answer FROM messages WHERE client_id=$1 AND user_id=$2 ORDER BY id DESC LIMIT 30',
    [req.workspace.id, req.userId],
  ));
}

module.exports = { chat, history };
