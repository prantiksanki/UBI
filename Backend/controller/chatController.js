const db = require('../db');
const { ask } = require('../services/search');
const { isUuid, notFound } = require('../middleware/access');

// A thread belongs to one user in one client workspace. Anything else looks like it does not exist.
async function ownConversation(req, id) {
  if (!isUuid(id)) return null;
  return db.one('SELECT id, title FROM conversations WHERE id=$1 AND client_id=$2 AND user_id=$3', [id, req.workspace.id, req.userId]);
}

async function chat(req, res) {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 500) : '';
  const documentId = req.body?.documentId || null;
  const conversationId = req.body?.conversationId || null;
  if (!question) return res.status(400).json({ error: 'Type a question' });
  if (documentId) {
    const ready = isUuid(documentId) && (await db.one(
      "SELECT 1 FROM documents WHERE id=$1 AND client_id=$2 AND status='ready'",
      [documentId, req.workspace.id],
    ));
    if (!ready) return notFound(res);
  }
  let conversation = null;
  if (conversationId) {
    conversation = await ownConversation(req, conversationId);
    if (!conversation) return notFound(res);
  }

  // With stream: true the reply is one JSON object per line: each step reached, then the result.
  const stream = req.body?.stream === true;
  if (stream) {
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
  }
  const send = (event) => stream && res.write(`${JSON.stringify(event)}\n`);
  let answer;
  try {
    answer = await ask({ client: req.workspace, question, documentId, onStage: (stage) => send({ stage }) });
  } catch (err) {
    if (!stream) throw err;
    send({ error: 'Something went wrong while answering. Please try again.' });
    return res.end();
  }
  // The first question names a new thread.
  conversation ??= await db.one(
    'INSERT INTO conversations (client_id, user_id, title) VALUES ($1,$2,$3) RETURNING id, title',
    [req.workspace.id, req.userId, question.length > 60 ? `${question.slice(0, 57)}...` : question],
  );
  await db.query('INSERT INTO messages (client_id, user_id, conversation_id, document_id, question, answer) VALUES ($1,$2,$3,$4,$5,$6)', [
    req.workspace.id, req.userId, conversation.id, documentId, question, JSON.stringify(answer),
  ]);
  await db.query('UPDATE conversations SET updated_at=now() WHERE id=$1', [conversation.id]);
  const reply = { ...answer, conversation: { id: conversation.id, title: conversation.title } };
  if (!stream) return res.json(reply);
  send({ result: reply });
  res.end();
}

// History is per user and per client workspace.
async function conversations(req, res) {
  res.json(await db.all(
    'SELECT id, title, updated_at FROM conversations WHERE client_id=$1 AND user_id=$2 ORDER BY updated_at DESC LIMIT 50',
    [req.workspace.id, req.userId],
  ));
}

async function conversation(req, res) {
  const found = await ownConversation(req, req.params.conversationId);
  if (!found) return notFound(res);
  const messages = await db.all('SELECT id, question, document_id, answer FROM messages WHERE conversation_id=$1 ORDER BY id', [found.id]);
  res.json({ ...found, messages });
}

async function removeConversation(req, res) {
  const found = await ownConversation(req, req.params.conversationId);
  if (!found) return notFound(res);
  await db.query('DELETE FROM conversations WHERE id=$1', [found.id]);
  res.json({ ok: true });
}

module.exports = { chat, conversations, conversation, removeConversation };
