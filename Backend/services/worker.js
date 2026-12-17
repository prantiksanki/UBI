// Background jobs stored in Postgres, so queued work survives a restart.
const crypto = require('node:crypto');
const db = require('../db');
const config = require('../config');
const { extract } = require('./extract');
const { chunkPages } = require('./chunk');
const { TransientError } = require('./errors');

const { concurrency, perFirm, maxAttempts, pollMs, backoffMs, staleMinutes } = config.worker;
let running = 0;
let timer;
let claiming = Promise.resolve();

// Takes the next due job. Firms with less work in progress go first, and no firm
// may hold more than `perFirm` slots.
function claim() {
  const next = claiming.then(() => db.one(
    `UPDATE documents SET status='processing', stage='extraction', locked_at=now(), lock_token=$1, attempts=attempts+1
      WHERE id = (
        SELECT d.id FROM documents d
         WHERE d.status='queued' AND d.run_after <= now()
           AND (SELECT count(*) FROM documents p WHERE p.firm_id=d.firm_id AND p.status='processing') < $2
         ORDER BY (SELECT count(*) FROM documents p WHERE p.firm_id=d.firm_id AND p.status='processing'), d.run_after
         FOR UPDATE SKIP LOCKED LIMIT 1)
      RETURNING id, firm_id, client_id, filename, mime, bytes, attempts, lock_token`,
    [crypto.randomUUID(), perFirm],
  ));
  claiming = next.catch(() => {});
  return next;
}

// Writes pages, chunks, fields and the Ready status together, so search never sees
// half a document and a retry replaces (never appends to) earlier output.
async function index(job, { pages, extraction }) {
  const fields = extraction.fields;
  const context = [job.filename, extraction.docType.replace('_', ' '), fields.vendor?.value && `vendor supplier ${fields.vendor.value}`,
    fields.billTo?.value && `bill to ${fields.billTo.value}`].filter(Boolean).join(' · ');
  const withIds = JSON.parse(JSON.stringify(extraction, (key, v) => (key === 'source' && v ? { documentId: job.id, ...v } : v)));

  await db.tx(async (q) => {
    const held = await q("SELECT 1 FROM documents WHERE id=$1 AND lock_token=$2 AND status='processing' FOR UPDATE", [job.id, job.lock_token]);
    if (!held.rows.length) return; // deleted, or taken over after going stale
    await q('DELETE FROM pages WHERE document_id=$1', [job.id]);
    await q('DELETE FROM chunks WHERE document_id=$1', [job.id]);
    for (const [i, p] of pages.entries()) {
      await q('INSERT INTO pages (document_id, page_no, method, text, lines) VALUES ($1,$2,$3,$4,$5)', [
        job.id, i + 1, p.method, p.lines.map((l) => l.text).join('\n'), JSON.stringify(p.lines),
      ]);
    }
    for (const c of chunkPages(pages)) {
      await q('INSERT INTO chunks (document_id, firm_id, client_id, seq, page_no, heading, doc_context, text) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [
        job.id, job.firm_id, job.client_id, c.seq, c.page, c.heading, context, c.text,
      ]);
    }
    await q(
      `UPDATE documents SET status='ready', stage=NULL, failed_stage=NULL, error=NULL, lock_token=NULL, page_count=$2, extraction=$3 WHERE id=$1`,
      [job.id, pages.length, JSON.stringify(withIds)],
    );
    await q('UPDATE clients SET index_version = index_version + 1 WHERE id=$1', [job.client_id]);
  });
}

async function run(job) {
  let stage = 'extraction';
  const heartbeat = setInterval(() => {
    db.query('UPDATE documents SET locked_at=now() WHERE id=$1 AND lock_token=$2', [job.id, job.lock_token]).catch(() => {});
  }, 30_000);
  try {
    const result = await extract({ bytes: Buffer.from(job.bytes), mime: job.mime });
    stage = 'indexing';
    await db.query('UPDATE documents SET stage=$3 WHERE id=$1 AND lock_token=$2', [job.id, job.lock_token, stage]);
    // Reviewer hook (DEMO_FAULTS=true): such a file fails once while indexing, then succeeds.
    if (config.demoFaults && job.filename.includes('simulate-transient') && job.attempts === 1) {
      throw new TransientError('Simulated transient indexing error');
    }
    await index(job, result);
  } catch (e) {
    const final = e.permanent || job.attempts >= maxAttempts;
    const delay = (backoffMs * 2 ** (job.attempts - 1)) / 1000;
    await db.query(
      `UPDATE documents SET status=$3, stage=NULL, failed_stage=$4, error=$5, lock_token=NULL,
              run_after = now() + make_interval(secs => $6::double precision)
        WHERE id=$1 AND lock_token=$2`,
      [job.id, job.lock_token, final ? 'failed' : 'queued', stage, String(e.message).slice(0, 300), delay],
    );
    console.warn(`document ${job.id} ${stage} attempt ${job.attempts} failed: ${e.message}`);
  } finally {
    clearInterval(heartbeat);
  }
}

// Jobs whose process died mid-way go back to the queue (or fail once out of attempts).
async function recoverStale() {
  await db.query(
    `UPDATE documents SET status = CASE WHEN attempts >= $1 THEN 'failed' ELSE 'queued' END,
            failed_stage = COALESCE(stage, 'extraction'), error = 'Processing was interrupted', stage=NULL, lock_token=NULL
      WHERE status='processing' AND locked_at < now() - make_interval(mins => $2::int)`,
    [maxAttempts, staleMinutes],
  );
}

// Processes one due job; returns false when there is none.
async function runOnce() {
  const job = await claim();
  if (!job) return false;
  await run(job);
  return true;
}

async function fill() {
  while (running < concurrency) {
    running++;
    let job;
    try {
      job = await claim();
    } catch (e) {
      console.error('claim failed', e.message);
    }
    if (!job) {
      running--;
      return;
    }
    run(job)
      .catch((e) => console.error('worker error', e.message))
      .finally(() => {
        running--;
        wake();
      });
  }
}

function wake() {
  if (timer) setImmediate(() => fill().catch((e) => console.error(e.message)));
}

function start() {
  if (timer) return;
  let ticks = 0;
  timer = setInterval(() => {
    if (ticks++ % 60 === 0) recoverStale().catch((e) => console.error(e.message));
    wake();
  }, pollMs);
  recoverStale().catch((e) => console.error(e.message));
}

function stop() {
  clearInterval(timer);
  timer = undefined;
}

module.exports = { start, stop, wake, runOnce, recoverStale };
