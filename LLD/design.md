# Low-level design

## API (JSON; session cookie)

| Method and path | Body | Result |
|---|---|---|
| POST `/api/auth/signup` | name, email, password, firmName or inviteToken | 201, cookie |
| POST `/api/auth/login`, `/logout`, `/accept-invite` | | ok |
| GET `/api/auth/me` | | user, firms, visible clients |
| POST `/api/firms/:firmId/clients` | name | owner/admin only |
| GET `/api/firms/:firmId/members` | | owner/admin only |
| POST `/api/firms/:firmId/invites` | email, role, clientId | inviteToken (7 days, bound to the email) |
| POST `/api/firms/:firmId/assignments` | clientId, userId, assigned | owner/admin only |
| POST `/api/clients/:clientId/documents` | multipart `files` | 202 with `{id, status, duplicate}` or a reason per file |
| GET `/api/clients/:clientId/documents` | | status list |
| GET `.../documents/:docId` | | extraction and pages |
| GET `.../documents/:docId/export`, `/file` | | JSON export, original file |
| POST `.../documents/:docId/retry`, DELETE `.../:docId` | | |
| POST `/api/clients/:clientId/chat` | question, documentId? | answer |
| GET `/api/clients/:clientId/chat` | | this user's history in this workspace |

### Output contract

```json
{
  "docType": "invoice",
  "fields": { "total": { "value": 1500, "printed": "1,500.00",
      "source": { "documentId": "uuid", "page": 1, "anchor": "Grand Total | 1,500.00", "bbox": [0.07, 0.2, 0.8, 0.22] } } },
  "lineItems": [{ "description": "Steel rod", "quantity": 10, "unitPrice": 100, "amount": 1000, "source": {} }],
  "gstins": [{ "value": "...", "owner": null, "source": {} }],
  "warnings": [{ "type": "total_mismatch", "message": "...", "source": {} }],
  "pages": [{ "page_no": 1, "method": "text", "text": "..." }]
}
```

A missing value is `null`, never 0. `bbox` is `[x0, y0, x1, y1]` as fractions of the page, origin top-left.

```json
{ "found": true, "answer": "...", "citations": ["E1"], "conflict": null, "mode": "model",
  "cache": { "status": "fresh", "indexVersion": 3 },
  "evidence": [{ "ref": "E1", "documentId": "uuid", "filename": "a.pdf", "page": 14,
                 "section": "3. Claims", "passage": "...", "context": "..." }] }
```

## Data model

```mermaid
erDiagram
  firms ||--o{ memberships : has
  users ||--o{ memberships : has
  firms ||--o{ clients : owns
  clients ||--o{ assignments : grants
  users ||--o{ assignments : receives
  clients ||--o{ documents : holds
  documents ||--o{ pages : has
  documents ||--o{ chunks : has
  clients ||--o{ messages : records
  clients ||--o{ search_cache : scopes
```

## Access checks (`Backend/middleware/access.js`)

1. A valid session cookie, otherwise 401.
2. The user is a member of the client's firm.
3. The role is owner or admin, or an assignment exists.
4. Documents are looked up by `docId` AND `client_id` AND `firm_id`.

Failures return 404, so ids cannot be probed.

## Job states

```mermaid
stateDiagram-v2
  [*] --> queued: upload
  queued --> processing: claimed
  processing --> ready: pages, chunks, status in one transaction
  processing --> queued: transient error, attempts < 3
  processing --> failed: permanent error or 3rd attempt
  failed --> queued: manual retry
```

- `failed_stage` is `extraction` or `indexing`.
- **Dedup:** unique `(client_id, sha256)`. The same name with new bytes is a new document.
- **Safe retry:** indexing deletes then inserts the document's pages and chunks in one transaction, and only while the worker still holds the job's `lock_token`.
- **Backoff:** 5 s, then 10 s. A heartbeat keeps `locked_at` fresh; 10 minutes without it requeues the job.

## Upload to search

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as Postgres
  participant W as Worker
  participant M as Sarvam
  B->>A: POST files
  A->>D: check access, insert (queued)
  A-->>B: 202 document id
  W->>D: claim job (SKIP LOCKED)
  W->>M: OCR pages that need it, extract fields
  W->>D: pages + chunks + ready, index_version+1
  B->>A: POST question
  A->>D: cache lookup by firm, client, version
  A->>D: rank Ready passages
  A->>M: question + passages
  A-->>B: answer + citations
```

## Retrieval and citations (`Backend/services/search.js`)

- A passage is a clause, paragraph or table row with its page and section heading.
- Candidates come from Postgres full text, then are reranked by rare-term coverage. The top 8 are kept, with up to 4 different documents represented. Each carries two neighbouring passages on each side.
- If the best match is weak, the model suggests other search words (from the question and section headings) and the same firm and client scoped search runs again.
- The model may cite only the references it was given; an answer with no valid citation becomes "Not found".
- Without a model, passages are quoted only when coverage is strong enough.

## Cache

- **What:** ranked evidence with its assembled context. Model answers are not cached.
- **Key:** SHA-256 of firm, client, `index_version`, document filter, normalised question, retrieval version and model.
- **Limits:** 10 minutes, 500 entries.
- **Invalidation:** a document becoming Ready or being deleted bumps `index_version`, so old keys are never read again.
- The response says `reused` or `fresh`.
