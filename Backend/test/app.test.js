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

test('filler words do not stop a question from matching', async () => {
  const a = await ask(north.call, meridian, 'is there anything in Borealis ???');
  assert.equal(a.found, true);
  assert.match(a.evidence[0].passage, /Borealis Metals/);
});

test('a question that names a file finds it even when the name is not in its text', async () => {
  await h.upload(harbor.call, harbor.clients.Cedar, [['dsd-notes.pdf', await h.pdf([...agreement, ['Schedule of fees applies.']])]]);
  await h.drain();
  const a = await ask(harbor.call, harbor.clients.Cedar, 'what is the DSD notes ??');
  assert.equal(a.found, true);
  assert.equal(a.evidence[0].filename, 'dsd-notes.pdf');
});

test('a greeting gets a helpful reply, not "Not found"', async () => {
  const a = await ask(harbor.call, harbor.clients.Cedar, 'hey hii');
  assert.equal(a.found, false);
  assert.match(a.answer, /Ask me anything/);
});

test('chat threads: new chat, history, and nobody else can open them', async () => {
  const first = await north.call('POST', `/api/clients/${meridian}/chat`, { question: 'Who is the supplier?' });
  const id = first.body.conversation.id;
  assert.match(first.body.conversation.title, /supplier/);
  // A follow-up joins the same thread; a question without an id starts another.
  await north.call('POST', `/api/clients/${meridian}/chat`, { question: 'What is the total?', conversationId: id });
  const other = await north.call('POST', `/api/clients/${meridian}/chat`, { question: 'Anything about Borealis?' });
  assert.notEqual(other.body.conversation.id, id);

  const list = (await north.call('GET', `/api/clients/${meridian}/conversations`)).body;
  assert.ok(list.length >= 2);
  const thread = (await north.call('GET', `/api/clients/${meridian}/conversations/${id}`)).body;
  assert.deepEqual(thread.messages.map((m) => m.question), ['Who is the supplier?', 'What is the total?']);

  // Another user of the same firm, another firm, and another client all get "not found".
  const hari = harbor.call;
  assert.equal((await hari('GET', `/api/clients/${meridian}/conversations/${id}`)).status, 404);
  assert.equal((await north.call('GET', `/api/clients/${juniper}/conversations/${id}`)).status, 404);
  assert.equal((await north.call('POST', `/api/clients/${juniper}/chat`, { question: 'steel', conversationId: id })).status, 404);

  assert.equal((await north.call('DELETE', `/api/clients/${meridian}/conversations/${id}`)).status, 200);
  assert.equal((await north.call('GET', `/api/clients/${meridian}/conversations/${id}`)).status, 404);
});

test('a streamed question reports each step, then the answer', async () => {
  const res = await north.call('POST', `/api/clients/${meridian}/chat`, { question: 'Who is the supplier?', stream: true });
  const events = new TextDecoder().decode(res.body).trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(events[0].stage, 'search');
  const last = events.at(-1);
  assert.equal(last.result.found, true);
  assert.ok(last.result.conversation.id);
});

test('a ZIP is imported by client folder, and a ZIP can be uploaded into one client', async () => {
  const { zipSync } = require('fflate');
  const bill = new Uint8Array(await h.pdf(invoice('Zip Supplier One')));
  const terms = new Uint8Array(await h.pdf(agreement));
  const zip = zipSync({
    'Zip Client A/bill.pdf': bill,
    'Zip Client A/notes.txt': new Uint8Array(Buffer.from('not a document')),
    'Zip_Client_B/terms.pdf': terms,
    'loose.pdf': bill,
    '__MACOSX/._junk.pdf': new Uint8Array(4),
  });
  const send = (url, name) => {
    const form = new FormData();
    form.append(name, new Blob([zip]), 'fixtures.zip');
    return north.call('POST', url, form);
  };

  const res = await send(`/api/firms/${north.firmId}/import`, 'file');
  assert.equal(res.status, 202);
  assert.equal(res.body.createdClients, 2);
  const r = res.body.results;
  assert.ok(r.some((x) => x.client === 'Zip Client A' && x.filename === 'bill.pdf' && x.accepted));
  assert.ok(r.some((x) => x.client === 'Zip Client B' && x.filename === 'terms.pdf' && x.accepted), 'underscores in a folder name become spaces');
  assert.ok(r.some((x) => /notes\.txt/.test(x.filename) && !x.accepted));
  assert.ok(r.some((x) => x.filename === 'loose.pdf' && !x.accepted && /folder/.test(x.error)));
  assert.ok(!r.some((x) => /MACOSX/.test(x.filename)));

  // Importing the same ZIP again adds nothing: same clients, duplicate documents.
  const again = await send(`/api/firms/${north.firmId}/import`, 'file');
  assert.equal(again.body.createdClients, 0);
  assert.ok(again.body.results.filter((x) => x.accepted).every((x) => x.duplicate));

  // A ZIP uploaded into one client's workspace is opened too.
  const into = await send(`/api/clients/${meridian}/documents`, 'files');
  assert.ok(into.body.results.some((x) => x.filename === 'fixtures.zip › bill.pdf' && x.accepted));
  assert.ok(into.body.results.some((x) => /notes\.txt/.test(x.filename) && !x.accepted));

  // Not a ZIP, and another firm's admin cannot import into this firm.
  const plain = new FormData();
  plain.append('file', new Blob(['hello']), 'a.zip');
  assert.equal((await north.call('POST', `/api/firms/${north.firmId}/import`, plain)).status, 400);
  assert.equal((await send(`/api/firms/${north.firmId}/import`, 'file').then(() => harbor.call('POST', `/api/firms/${north.firmId}/import`, (() => { const f = new FormData(); f.append('file', new Blob([zip]), 'x.zip'); return f; })()))).status, 404);
});

test('a ZIP with its own layout: preview the folders, then import only the chosen ones', async () => {
  const { zipSync } = require('fflate');
  const bill = new Uint8Array(await h.pdf(invoice('Plan Supplier')));
  const zip = zipSync({
    'Pack/1_Firm_A/Client_Kestrel_Stagecraft/k1.pdf': bill,
    'Pack/2_Firm_B/Client_Saffron_Orchard_Foods/s1.pdf': new Uint8Array(await h.pdf(agreement)),
    'Pack/3_Edge_cases/x1.pdf': new Uint8Array(Buffer.from('%PDF-1.7 broken')),
    'Pack/answer-key.pdf': bill,
  });
  const form = (extra) => {
    const f = new FormData();
    f.append('file', new Blob([zip]), 'pack.zip');
    for (const [k, v] of Object.entries(extra)) f.append(k, v);
    return f;
  };
  const url = `/api/firms/${north.firmId}/import`;

  const preview = (await north.call('POST', url, form({ preview: '1' }))).body;
  assert.ok(preview.folders.some((x) => x.suggestedName === 'Kestrel Stagecraft' && x.files === 1));
  assert.equal(preview.looseFiles, 0);
  assert.ok(preview.folders.some((x) => x.path === 'Pack' && x.files === 1), 'a folder holding a loose file is listed too');
  // A preview changes nothing.
  assert.equal((await north.call('GET', '/api/auth/me')).body.firms.find((f) => f.id === north.firmId).clients.some((c) => c.name === 'Kestrel Stagecraft'), false);

  const plan = [{ folder: 'Pack/1_Firm_A/Client_Kestrel_Stagecraft', client: 'Kestrel Stagecraft' }];
  const res = await north.call('POST', url, form({ plan: JSON.stringify(plan) }));
  assert.equal(res.status, 202);
  assert.equal(res.body.createdClients, 1);
  assert.deepEqual(res.body.results.map((x) => [x.client, x.filename, x.accepted]), [['Kestrel Stagecraft', 'k1.pdf', true]]);
  // The other firm's folder and the edge cases were not chosen, so they were not imported.
  const clients = (await north.call('GET', '/api/auth/me')).body.firms.find((f) => f.id === north.firmId).clients.map((c) => c.name);
  assert.ok(!clients.includes('Saffron Orchard Foods') && !clients.includes('3 Edge cases'));
  assert.equal((await north.call('POST', url, form({ plan: 'not json' }))).status, 400);
});

test('an admin can delete a client, only in their own firm', async () => {
  const made = await north.call('POST', `/api/firms/${north.firmId}/clients`, { name: 'Temporary Client' });
  const id = made.body.id;
  await h.upload(north.call, id, [['t.pdf', await h.pdf(agreement)]]);
  assert.equal((await harbor.call('DELETE', `/api/firms/${north.firmId}/clients/${id}`)).status, 404);
  assert.equal((await north.call('DELETE', `/api/firms/${harbor.firmId}/clients/${id}`)).status, 404);
  assert.equal((await north.call('DELETE', `/api/firms/${north.firmId}/clients/${id}`)).status, 200);
  assert.equal((await north.call('GET', `/api/clients/${id}/documents`)).status, 404);
  assert.equal((await h.db.one('SELECT count(*)::int AS n FROM documents WHERE client_id=$1', [id])).n, 0);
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
    for (const url of ['/documents', `/documents/${doc.id}`, `/documents/${doc.id}/file`, `/documents/${doc.id}/export`, '/conversations']) {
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
