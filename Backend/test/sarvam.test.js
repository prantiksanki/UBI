// The Sarvam client against a stand-in for its HTTP API (no key or network needed).
const test = require('node:test');
const assert = require('node:assert/strict');
Object.assign(process.env, { SARVAM_API_KEY: 'test-key', DATABASE_URL: '' });
const config = require('../config');
const sarvam = require('../services/sarvam');

config.ocrPollMs = 1;
const realFetch = global.fetch;
test.afterEach(() => { global.fetch = realFetch; });

function fake(replies) {
  const seen = [];
  global.fetch = async (url, options) => {
    seen.push({ url, options });
    const [status, body] = replies.shift();
    return new Response(JSON.stringify(body), { status });
  };
  return seen;
}

test('OCR job is polled and tables become rows with boxes, in reading order', async () => {
  const seen = fake([
    [201, { job_id: 'j1', status: 'pending' }],
    [200, { status: 'running' }],
    [200, { status: 'completed' }],
    [200, { documents: [{ pages: [{ page_num: 1, blocks: [
      { reading_order: 2, layout_tag: 'table', bbox_norm: [0, 0.2, 1, 0.4], text: '<table><tr><th>Item</th><th>Amount</th></tr><tr><td>Steel &amp; rod</td><td>10</td></tr></table>' },
      { reading_order: 1, layout_tag: 'section-title', bbox_norm: [0, 0, 1, 0.1], text: 'INVOICE' },
    ] }] }] }],
  ]);
  const [lines] = await sarvam.parse(Buffer.from('x'), 'image/png');
  assert.deepEqual(lines.map((l) => l.text), ['INVOICE', 'Item | Amount', 'Steel & rod | 10']);
  assert.ok(lines[2].bbox[1] > lines[1].bbox[1]);
  assert.equal(seen[0].url, 'https://api.sarvam.ai/doc-ai/v1/job/parse');
  assert.equal(seen[0].options.headers['api-subscription-key'], 'test-key');
});

test('busy service is retryable; a bad key is not', async () => {
  fake([[429, {}]]);
  await assert.rejects(sarvam.generateJson('i', 't'), (e) => !e.permanent);
  fake([[403, {}]]);
  await assert.rejects(sarvam.generateJson('i', 't'), (e) => e.permanent === true);
});

test('chat reply is parsed as JSON', async () => {
  fake([[200, { choices: [{ finish_reason: 'stop', message: { content: '{"found":true}' } }] }]]);
  assert.deepEqual(await sarvam.generateJson('i', 't'), { found: true });
});
