// Starts the real app against an in-memory database, with no model key.
Object.assign(process.env, {
  DATABASE_URL: '', PGLITE_DIR: '', SARVAM_API_KEY: '', DEMO_FAULTS: 'true', RETRY_BACKOFF_MS: '0', NODE_ENV: 'test',
});
const PDFDocument = require('pdfkit');
const db = require('../db');
const app = require('../app');
const worker = require('../services/worker');

let server;
let base;

async function start() {
  await db.init();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
}

async function stop() {
  server.closeAllConnections();
  server.close();
  await db.close();
}

// A signed-in session that remembers its cookie.
function session() {
  let cookie = '';
  return async function call(method, url, body) {
    const form = body instanceof FormData;
    const res = await fetch(base + url, {
      method,
      headers: { cookie, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
      body: form ? body : body && JSON.stringify(body),
    });
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    const type = res.headers.get('content-type') ?? '';
    return { status: res.status, body: type.includes('application/json') ? await res.json() : await res.arrayBuffer() };
  };
}

async function newFirm(email, firmName, clientNames) {
  const call = session();
  await call('POST', '/api/auth/signup', { email, name: email.split('@')[0], password: 'test-password', firmName });
  const firmId = (await call('GET', '/api/auth/me')).body.firms[0].id;
  const clients = {};
  for (const name of clientNames) clients[name] = (await call('POST', `/api/firms/${firmId}/clients`, { name })).body.id;
  return { call, firmId, clients };
}

// pages: array of arrays; a line is a string, or an array of table cells.
function pdf(pages) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ autoFirstPage: false, info: { CreationDate: new Date(0) } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    for (const lines of pages) {
      doc.addPage({ size: 'A4', margin: 40 });
      doc.fontSize(10);
      lines.forEach((line, i) => {
        const y = 40 + i * 20;
        if (Array.isArray(line)) line.forEach((cell, c) => doc.text(String(cell), [40, 260, 340, 440][c], y, { lineBreak: false }));
        else doc.text(line, 40, y, { lineBreak: false });
      });
    }
    doc.end();
  });
}

function upload(call, clientId, files) {
  const form = new FormData();
  for (const [name, bytes] of files) form.append('files', new Blob([bytes]), name);
  return call('POST', `/api/clients/${clientId}/documents`, form);
}

async function drain() {
  while (await worker.runOnce());
}

module.exports = { start, stop, session, newFirm, pdf, upload, drain, db, worker };
