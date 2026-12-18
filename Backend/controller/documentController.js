const crypto = require('node:crypto');
const db = require('../db');
const config = require('../config');
const worker = require('../services/worker');
const archive = require('../services/archive');
const { isUuid, notFound } = require('../middleware/access');

const SUMMARY = `id, filename, mime, size, status, stage, failed_stage, error, attempts, page_count,
  created_at, extraction->>'docType' AS doc_type,
  COALESCE(jsonb_array_length(extraction->'warnings'), 0) AS warning_count`;

// The type comes from the file's first bytes, never from its name.
function sniff(buf) {
  if (buf.subarray(0, 1024).includes('%PDF-')) return 'application/pdf';
  if (buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  return null;
}

async function storeFile(client, file) {
  // multer hands over UTF-8 names decoded as latin1
  const filename = Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 200);
  const reject = (error) => ({ filename, accepted: false, error });
  if (!file.size) return reject('The file is empty');
  const mime = sniff(file.buffer);
  if (!mime) return reject('Unsupported type. Upload a PDF, PNG or JPEG');
  const sha = crypto.createHash('sha256').update(file.buffer).digest('hex');

  return db.tx(async (q) => {
    // Lock the workspace row so parallel uploads cannot pass the PDF limit together.
    await q('SELECT id FROM clients WHERE id=$1 FOR UPDATE', [client.id]);
    const same = (await q('SELECT id, status FROM documents WHERE client_id=$1 AND sha256=$2', [client.id, sha])).rows[0];
    if (same) return { filename, accepted: true, duplicate: true, id: same.id, status: same.status };
    if (mime === 'application/pdf') {
      const { rows } = await q("SELECT count(*)::int AS n FROM documents WHERE client_id=$1 AND mime='application/pdf'", [client.id]);
      if (rows[0].n >= config.limits.pdfsPerClient) return reject(`This client already has ${config.limits.pdfsPerClient} PDFs`);
    }
    const { rows } = await q(
      `INSERT INTO documents (firm_id, client_id, filename, mime, sha256, size, bytes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [client.firm_id, client.id, filename, mime, sha, file.size, file.buffer],
    );
    return { filename, accepted: true, duplicate: false, id: rows[0].id, status: 'queued' };
  });
}

// A ZIP is opened and each document inside is stored like a file of its own.
async function storeAll(client, files) {
  const results = [];
  for (const file of files) {
    const name = Buffer.from(file.originalname, 'latin1').toString('utf8');
    if (archive.isZip(file.buffer)) {
      const { files: inner, skipped } = archive.expand(file.buffer);
      for (const s of skipped) results.push({ filename: s.path ? `${name} › ${s.path}` : name, accepted: false, error: s.reason });
      for (const entry of inner) {
        const stored = await storeFile(client, { originalname: Buffer.from(entry.path.split('/').pop(), 'utf8').toString('latin1'), buffer: entry.buffer, size: entry.buffer.length });
        results.push({ ...stored, filename: `${name} › ${stored.filename}` });
      }
    } else if (file.size > config.limits.fileBytes) {
      results.push({ filename: name, accepted: false, error: `Larger than ${config.limits.fileBytes / 1024 / 1024} MB` });
    } else {
      results.push(await storeFile(client, file));
    }
  }
  return results;
}

// Answers as soon as the bytes are stored; the worker does the reading.
async function upload(req, res) {
  if (!req.files?.length) return res.status(400).json({ error: 'No files received' });
  const results = await storeAll(req.workspace, req.files);
  worker.wake();
  res.status(results.some((r) => r.accepted) ? 202 : 400).json({ results });
}

async function list(req, res) {
  res.json(await db.all(
    `SELECT ${SUMMARY} FROM documents WHERE client_id=$1 AND firm_id=$2 ORDER BY created_at DESC`,
    [req.workspace.id, req.workspace.firm_id],
  ));
}

// Every document lookup is filtered by the authorised client and firm.
async function find(req, columns) {
  if (!isUuid(req.params.docId)) return null;
  return db.one(
    `SELECT ${columns} FROM documents WHERE id=$1 AND client_id=$2 AND firm_id=$3`,
    [req.params.docId, req.workspace.id, req.workspace.firm_id],
  );
}

async function detail(req, res) {
  const doc = await find(req, `${SUMMARY}, extraction`);
  if (!doc) return notFound(res);
  const pages = doc.status === 'ready'
    ? await db.all('SELECT page_no, method, text, lines FROM pages WHERE document_id=$1 ORDER BY page_no', [doc.id])
    : [];
  res.json({ ...doc, pages });
}

async function exportJson(req, res) {
  const doc = await find(req, 'id, filename, status, extraction');
  if (!doc) return notFound(res);
  if (doc.status !== 'ready') return res.status(409).json({ error: 'The document is not ready yet' });
  const pages = await db.all('SELECT page_no, method, text, lines FROM pages WHERE document_id=$1 ORDER BY page_no', [doc.id]);
  res.attachment(`${doc.id}.json`).json({ documentId: doc.id, filename: doc.filename, ...doc.extraction, pages });
}

async function original(req, res) {
  const doc = await find(req, 'filename, mime, bytes');
  if (!doc) return notFound(res);
  res.set({
    'Content-Type': doc.mime,
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  });
  res.send(Buffer.from(doc.bytes));
}

async function retry(req, res) {
  const doc = await find(req, 'id, status');
  if (!doc) return notFound(res);
  if (doc.status !== 'failed') return res.status(409).json({ error: 'Only a failed document can be retried' });
  await db.query(
    "UPDATE documents SET status='queued', attempts=0, run_after=now(), error=NULL, failed_stage=NULL WHERE id=$1 AND status='failed'",
    [doc.id],
  );
  worker.wake();
  res.status(202).json({ id: doc.id, status: 'queued' });
}

async function remove(req, res) {
  const doc = await find(req, 'id');
  if (!doc) return notFound(res);
  await db.tx(async (q) => {
    await q('DELETE FROM documents WHERE id=$1', [doc.id]);
    await q('UPDATE clients SET index_version = index_version + 1 WHERE id=$1', [req.workspace.id]);
  });
  res.json({ ok: true });
}

module.exports = { storeAll, upload, list, detail, exportJson, original, retry, remove };
