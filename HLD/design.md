# High-level design

## Prototype (what is deployed)

```mermaid
flowchart LR
  U[Browser] -->|cookie session| API[Express API]
  subgraph Server[One Render service]
    API --> AC{Firm + client<br/>access check}
    W[Background worker]
  end
  AC -->|store file, queue| DB[(Supabase Postgres<br/>files, jobs, pages, chunks, cache)]
  W -->|claim job| DB
  W -->|scanned or image pages| G[Sarvam API]
  W -->|pages + chunks + Ready<br/>in one transaction| DB
  AC -->|search filtered by firm, client, Ready| DB
  AC -->|retrieved passages only| G
```

The tenant boundary is the firm; the client workspace is a second boundary inside it. Both are checked on the server for every client route, and search queries also filter by both ids.

## Processing paths

| Input | Path |
|---|---|
| Clean text page | pdf.js text layer; no model call |
| Dense table | same, with cell breaks from horizontal gaps; each row is a passage carrying its header |
| Scan, image, or text page with images | only those pages go to Sarvam Document AI (up to 20 per job), which returns blocks with boxes and table HTML |

Each Sarvam request times out after 90 s and an OCR job after 5 minutes. 429 and 5xx are retried with backoff (3 attempts). If the model is unavailable at question time, matching passages are shown instead of a written answer.

## Production scale assumptions

| Measure | Assumption |
|---|---|
| Firms / accountants | 1,000 / 5,000 |
| Peak concurrent users | 1,000 |
| Uploads | 100,000 files a month, about 4 pages each; month-end peak of 10x the average (about 25 pages/s) |
| Pages needing OCR | 40% |
| Questions | 200,000 a day; peak about 20/s |
| Storage growth | about 30 GB of files a month |

## What changes to get there

| Part | Prototype | At scale | Why scale it separately |
|---|---|---|---|
| API | 1 process | several stateless instances | follows user traffic |
| Workers | in the API process | separate worker pool; OCR pool sized to the provider quota | OCR is slow and bursty |
| File bytes | Postgres `bytea` | object storage, keys in Postgres | cost, backup size |
| Queue | table with `SKIP LOCKED` | same, later a managed queue | simple until claim contention shows |
| Search | Postgres full text | partition chunks by firm; add pgvector for paraphrases | recall and index size |
| Cache | Postgres table | Redis | read latency |

## Fairness and shared limits

- A firm may hold at most 2 of the 3 worker slots, and the firm with the least work in progress is served first.
- Batch and size limits bound what one request can queue.
- At scale, add per-firm daily OCR page quotas and a shared rate limiter for the model provider. The per-firm cap above is only exact with one worker process.

## Signals to watch (not yet instrumented)

| Signal | Alert when |
|---|---|
| Age of the oldest queued job | over 5 minutes |
| Queue depth per firm | rising for 15 minutes |
| Job failure and retry rate | over 5% |
| Model latency, 429 count | p95 over 30 s |
| Search p95 latency | over 1 s |

The prototype only logs failures.

## Trade-offs

- **One Postgres for everything:** one thing to run and transactional Ready status; limited by database size (Supabase free tier: 500 MB).
- **Lexical search, no embeddings:** free, explainable and exact on numbers and clause terms; misses paraphrases outside a small synonym list.
- **Model only where needed:** text pages cost nothing to transcribe. One OCR job per 20 scanned pages, one chat call per document for fields, one per question.
- **Restart:** queued jobs stay queued; jobs stuck in processing for 10 minutes are requeued. Sessions survive because they are signed cookies.
