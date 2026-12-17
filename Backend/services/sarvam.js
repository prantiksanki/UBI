// Sarvam: Document AI "parse" jobs for OCR, chat completions for fields and answers.
const config = require('../config');
const { PermanentError, TransientError } = require('./errors');

const HOST = 'https://api.sarvam.ai';
const MAX_PAGES_PER_JOB = 20;
const available = () => Boolean(config.sarvamKey);

async function call(path, options = {}) {
  let res;
  try {
    res = await fetch(HOST + path, {
      ...options,
      headers: { 'api-subscription-key': config.sarvamKey, ...options.headers },
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    throw new TransientError(`Sarvam is unreachable (${e.name})`);
  }
  if (res.status === 429 || res.status >= 500) throw new TransientError(`Sarvam is busy (HTTP ${res.status})`);
  if (res.status === 401 || res.status === 403) throw new PermanentError('Sarvam rejected the API key');
  if (res.status === 402) throw new PermanentError('The Sarvam account has no credits left');
  if (!res.ok) throw new PermanentError(`Sarvam rejected the request (HTTP ${res.status})`);
  return res.json();
}

// One JSON-returning chat call. Uploaded content is only ever sent as data.
async function generateJson(instruction, text) {
  const body = await call('/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.sarvamModel,
      messages: [{ role: 'system', content: instruction }, { role: 'user', content: text }],
      temperature: 0,
      max_tokens: 4096,
      reasoning_effort: null,
      response_format: { type: 'json_object' },
    }),
  });
  const choice = body.choices?.[0];
  if (choice?.finish_reason === 'length') throw new PermanentError('The model reply was too long and got cut off');
  try {
    return JSON.parse(choice.message.content.replace(/^\s*```(json)?|```\s*$/g, ''));
  } catch {
    throw new TransientError('Sarvam returned an unreadable reply');
  }
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const plain = (s) => s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m]).replace(/\s+/g, ' ').trim();

// A block becomes one or more lines. Table rows become "cell | cell" like the text-layer path.
function blockLines(block) {
  const text = String(block.text ?? '');
  const rows = /<tr[\s>]/i.test(text)
    ? [...text.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
      [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => plain(c[1])).join(' | '))
    : text.split('\n').map(plain);
  const kept = rows.filter((r) => r.replace(/\|/g, '').trim());
  const box = Array.isArray(block.bbox_norm) && block.bbox_norm.length === 4 ? block.bbox_norm : null;
  return kept.map((line, i) => {
    const step = box && (box[3] - box[1]) / kept.length;
    return {
      text: line,
      // rows share their block's box, divided evenly by height
      bbox: box && [box[0], box[1] + step * i, box[2], box[1] + step * (i + 1)],
      unclear: /\[(illegible|unclear)\]/i.test(line) || (typeof block.confidence === 'number' && block.confidence < 0.6),
      handwritten: /hand/i.test(block.layout_tag ?? ''),
    };
  });
}

// Returns one array of lines for each page of the file that was sent.
function toPages(result, count) {
  const pages = Array.from({ length: count }, () => []);
  for (const doc of result.documents ?? [result]) {
    for (const [i, page] of (doc.pages ?? []).entries()) {
      const blocks = [...(page.blocks ?? [])].sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0));
      pages[(page.page_num ?? i + 1) - 1]?.push(...blocks.flatMap(blockLines));
    }
  }
  return pages;
}

async function parse(bytes, mime, pageCount = 1) {
  const extension = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' }[mime];
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mime }), `page.${extension}`);
  form.append('language', config.ocrLanguage);
  form.append('content_type', 'mixed');
  form.append('output_format', 'json');
  const job = await call('/doc-ai/v1/job/parse', { method: 'POST', body: form });
  const id = encodeURIComponent(job.job_id);

  const deadline = Date.now() + 5 * 60_000;
  let { status } = job;
  while (!['completed', 'partially_completed', 'failed', 'rejected'].includes(status)) {
    if (Date.now() > deadline) throw new TransientError('Sarvam OCR timed out');
    await new Promise((resolve) => setTimeout(resolve, config.ocrPollMs));
    ({ status } = await call(`/doc-ai/v1/job/${id}/status`));
  }
  if (status === 'failed' || status === 'rejected') throw new PermanentError(`Sarvam could not read this file (${status})`);
  // A partial result is not indexed as if it were complete.
  if (status === 'partially_completed') throw new TransientError('Sarvam read only some of the pages');
  return toPages(await call(`/doc-ai/v1/job/${id}/results`), pageCount);
}

module.exports = { available, generateJson, parse, toPages, MAX_PAGES_PER_JOB };
