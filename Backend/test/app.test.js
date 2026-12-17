const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const invoice = (vendor, total = '1,500.00') => [[
  vendor,
  'TAX INVOICE',
  'Invoice No: INV-1001',
  'Date: 12-11-2026',
  'Bill To: Juniper Transit',
  'GSTIN: 27AAPFU0939F1ZV',
  'Currency: INR',
  ['Description', 'Qty', 'Rate', 'Amount'],
  ['Steel rod 12mm', '10', '100.00', '1,000.00'],
  ['Safety shoes', '5', '100.00', '500.00'],
  ['Grand Total', '', '', total],
]];

const agreement = [
  ['SERVICE AGREEMENT', '1. General claims', 'Claims for ordinary shipments must be filed within 30 days of delivery.'],
  ['2. Payment', 'Invoices are payable within 45 days.'],
  ['3. Temperature-controlled cargo', '3.1 A claim for a delayed temperature-controlled shipment must be filed within 48 hours of delivery.'],
];

let north;
let harbor;
let juniper;
let meridian;
const docs = async (call, id) => (await call('GET', `/api/clients/${id}/documents`)).body;
const ask = async (call, id, question, documentId) => (await call('POST', `/api/clients/${id}/chat`, { question, documentId })).body;

test.before(async () => {
  await h.start();
  north = await h.newFirm('owner@north.test', 'North', ['Juniper', 'Meridian']);
  harbor = await h.newFirm('owner@harbor.test', 'Harbor', ['Cedar']);
  juniper = north.clients.Juniper;
  meridian = north.clients.Meridian;
});
test.after(() => h.stop());

test('upload is acknowledged before processing, then becomes ready', async () => {
  const res = await h.upload(north.call, juniper, [['bill.pdf', await h.pdf(invoice('Apex Steel Traders'))]]);
  assert.equal(res.status, 202);
  assert.equal(res.body.results[0].status, 'queued');
  assert.equal((await docs(north.call, juniper))[0].status, 'queued');
  await h.drain();
  assert.equal((await docs(north.call, juniper))[0].status, 'ready');
});

test('invoice fields, rows and source anchors are extracted', async () => {
  const [doc] = await docs(north.call, juniper);
  const { body } = await north.call('GET', `/api/clients/${juniper}/documents/${doc.id}`);
  const x = body.extraction;
  assert.equal(x.fields.vendor.value, 'Apex Steel Traders');
  assert.equal(x.fields.invoiceNumber.value, 'INV-1001');
  assert.equal(x.fields.currency.value, 'INR');
  assert.equal(x.fields.total.value, 1500);
  assert.equal(x.lineItems.length, 2);
  assert.deepEqual([x.lineItems[0].quantity, x.lineItems[0].unitPrice, x.lineItems[0].amount], [10, 100, 1000]);
  assert.equal(x.lineItems[0].source.page, 1);
  assert.equal(x.lineItems[0].source.documentId, doc.id);
  assert.ok(x.lineItems[0].source.bbox);
  assert.deepEqual(x.warnings, []);
});

test('a wrong printed total is reported, not corrected', async () => {
  const res = await h.upload(north.call, meridian, [['bill.pdf', await h.pdf(invoice('Borealis Metals', '1,900.00'))]]);
  await h.drain();
  const { body } = await north.call('GET', `/api/clients/${meridian}/documents/${res.body.results[0].id}`);
  assert.equal(body.extraction.fields.total.value, 1900);
  assert.ok(body.extraction.warnings.some((w) => w.type === 'total_mismatch'));
});

test('same bytes are stored once; same name with new bytes is a new document', async () => {
  const bytes = await h.pdf(invoice('Apex Steel Traders'));
  const again = await h.upload(north.call, juniper, [['renamed.pdf', bytes]]);
  assert.equal(again.body.results[0].duplicate, true);
  assert.equal((await docs(north.call, juniper)).length, 1);
  const other = await h.upload(north.call, juniper, [['bill.pdf', await h.pdf(invoice('Timber World'))]]);
  assert.equal(other.body.results[0].duplicate, false);
  await h.drain();
  assert.equal((await docs(north.call, juniper)).length, 2);
});

test('a damaged file fails on its own; unsupported types are refused', async () => {
  const res = await h.upload(north.call, juniper, [
    ['broken.pdf', Buffer.from('%PDF-1.7 not really a pdf')],
    ['notes.txt', Buffer.from('hello')],
    ['terms.pdf', await h.pdf(agreement)],
  ]);
  assert.deepEqual(res.body.results.map((r) => r.accepted), [true, false, true]);
  await h.drain();
  const byName = Object.fromEntries((await docs(north.call, juniper)).map((d) => [d.filename, d]));
  assert.equal(byName['broken.pdf'].status, 'failed');
  assert.equal(byName['broken.pdf'].failed_stage, 'extraction');
  assert.equal(byName['broken.pdf'].attempts, 1);
  assert.equal(byName['terms.pdf'].status, 'ready');
});

test('a transient indexing error is retried without duplicate output', async () => {
  const res = await h.upload(harbor.call, harbor.clients.Cedar, [['simulate-transient.pdf', await h.pdf(agreement)]]);
  const id = res.body.results[0].id;
  await h.worker.runOnce();
  let [doc] = await docs(harbor.call, harbor.clients.Cedar);
  assert.deepEqual([doc.status, doc.failed_stage, doc.attempts], ['queued', 'indexing', 1]);
  await h.drain();
  [doc] = await docs(harbor.call, harbor.clients.Cedar);
  assert.deepEqual([doc.status, doc.attempts], ['ready', 2]);
  const { n } = await h.db.one("SELECT count(*)::int AS n FROM chunks WHERE document_id=$1 AND text LIKE '%48 hours%'", [id]);
  assert.equal(n, 1);
});

test('a job abandoned by a crashed process is recovered', async () => {
  await h.db.query("UPDATE documents SET status='processing', stage='indexing', locked_at=now() - interval '1 hour', attempts=1 WHERE filename='simulate-transient.pdf'");
  await h.worker.recoverStale();
  await h.drain();
  const [doc] = await docs(harbor.call, harbor.clients.Cedar);
  assert.equal(doc.status, 'ready');
});

test('a clause buried on a later page is found and cited', async () => {
  const a = await ask(harbor.call, harbor.clients.Cedar, 'What is the claim deadline for a delayed temperature-controlled shipment?');
  assert.equal(a.found, true);
  assert.equal(a.evidence[0].page, 3);
  assert.match(a.evidence[0].passage, /48 hours/);
  assert.match(a.evidence[0].section, /Temperature/);
});

test('"who is the supplier" finds the name printed at the top of the bill', async () => {
  const a = await ask(north.call, meridian, 'Who is the supplier?');
  assert.equal(a.found, true);
  assert.match(a.evidence[0].passage, /Borealis Metals/);
});

test('an unsupported question is left unanswered', async () => {
  const a = await ask(harbor.call, harbor.clients.Cedar, 'What is the CEO salary?');
  assert.equal(a.found, false);
  assert.match(a.answer, /Not found/);
});

test('a "what does this say" question is answered from the opening text', async () => {
  const a = await ask(harbor.call, harbor.clients.Cedar, 'what this doc is saying ??');
  assert.equal(a.found, true);
  assert.match(a.evidence[0].context, /SERVICE AGREEMENT/);
  assert.equal((await ask(harbor.call, harbor.clients.Cedar, 'What does the document say about pension?')).found, false);
});

test('different wording is found through model-suggested search words', async () => {
  const sarvam = require('../services/sarvam');
  const real = { ...sarvam };
  sarvam.available = () => true;
  sarvam.generateJson = async (instruction, text) => (instruction.includes('keywords')
    ? { keywords: ['temperature', 'cargo', 'claim'] }
    : { found: true, answer: 'Within 48 hours.', citations: [JSON.parse(text).evidence.find((e) => e.context.includes('48 hours')).ref] });
  try {
    const a = await ask(harbor.call, harbor.clients.Cedar, 'How quickly should we complain about spoiled frozen goods?');
    assert.equal(a.found, true);
    assert.match(a.evidence[0].context, /48 hours/);
  } finally {
    Object.assign(sarvam, real);
  }
});

test('repeat queries reuse evidence until the index changes', async () => {
  const q = 'Who supplied our timber?';
  assert.equal((await ask(north.call, juniper, q)).cache.status, 'fresh');
  assert.equal((await ask(north.call, juniper, q)).cache.status, 'reused');
  await h.upload(north.call, juniper, [['new.pdf', await h.pdf(invoice('Cascade Timber Supplier'))]]);
  await h.drain();
  const after = await ask(north.call, juniper, q);
  assert.equal(after.cache.status, 'fresh');
  assert.ok(after.evidence.some((e) => e.filename === 'new.pdf'));
});

test('answers stay inside the selected client workspace', async () => {
  const a = await ask(north.call, juniper, 'Who supplied our steel rod?');
  const b = await ask(north.call, meridian, 'Who supplied our steel rod?');
  assert.ok(JSON.stringify(a.evidence).includes('Apex') || JSON.stringify(a.evidence).includes('Timber'));
  assert.ok(!JSON.stringify(a.evidence).includes('Borealis'));
  assert.ok(JSON.stringify(b.evidence).includes('Borealis'));
  assert.ok(!JSON.stringify(b.evidence).includes('Apex'));
});

test('unassigned members and other firms are denied every client route', async () => {
  const invite = (await north.call('POST', `/api/firms/${north.firmId}/invites`, { email: 'ravi@north.test', role: 'accountant', clientId: meridian })).body;
  const ravi = h.session();
  await ravi('POST', '/api/auth/signup', { email: 'ravi@north.test', name: 'Ravi', password: 'test-password', inviteToken: invite.inviteToken });
  assert.equal((await ravi('GET', `/api/clients/${meridian}/documents`)).status, 200);

  const [doc] = await docs(north.call, juniper);
  const root = `/api/clients/${juniper}`;
  for (const call of [ravi, harbor.call]) {
    for (const url of ['/documents', `/documents/${doc.id}`, `/documents/${doc.id}/file`, `/documents/${doc.id}/export`, '/chat']) {
      assert.equal((await call('GET', root + url)).status, 404, url);
    }
    assert.equal((await call('POST', `${root}/chat`, { question: 'steel' })).status, 404);
    assert.equal((await h.upload(call, juniper, [['x.pdf', await h.pdf(agreement)]])).status, 404);
  }
  // A document id from another workspace does not work through an allowed one.
  assert.equal((await ravi('GET', `/api/clients/${meridian}/documents/${doc.id}/file`)).status, 404);
  assert.equal((await ask(ravi, meridian, 'steel', doc.id)).error, 'Not found');
  assert.equal((await ravi('POST', `/api/firms/${north.firmId}/clients`, { name: 'Nope' })).status, 403);
  assert.equal((await harbor.call('GET', `/api/firms/${north.firmId}/members`)).status, 404);
  assert.equal((await h.session()('GET', `${root}/documents`)).status, 401);
});
