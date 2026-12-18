# UBI (Unified Business Interface): Practice Desk take-home

Document intelligence for accounting practices: firms upload client paperwork and ask questions answered with page citations.

## Demo

- Demo link: https://drive.google.com/file/d/10ZHUeTKo0t6H1DUm1kBIr4YQoFddXDCy/view?usp=sharing

## Run locally (Node 22.13+)

```bash
npm ci --prefix Backend
npm ci --prefix Frontend
cp Backend/.env.example Backend/.env   # then fill in the values
npm run build --prefix Frontend
npm start                              # http://localhost:4000
```

For frontend development, run `npm run dev` here (API) and `npm run dev` in `Frontend/`.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Supabase "Session pooler" connection string. Empty uses an embedded local Postgres (PGlite). |
| `DATABASE_CA_CERT` | Optional Supabase CA certificate. Without it the connection is encrypted but the server is not authenticated. |
| `JWT_SECRET` | Signs session cookies. Required in production. |
| `SARVAM_API_KEY`, `SARVAM_MODEL`, `SARVAM_OCR_LANGUAGE` | Sarvam OCR, invoice fields and written answers. |
| `SEED_DEMO`, `SEED_PASSWORD` | Create the demo firms on first start. |
| `DEMO_FAULTS` | A file named `*simulate-transient*` fails once, then succeeds. |

Tables are created on start. On Supabase, Row Level Security is enabled on every table so the public REST API cannot read them.

## Demo users (password = `SEED_PASSWORD`)

| User | Sees |
|---|---|
| owner@northwind.example | Juniper Transit, Meridian Venue Works |
| asha@northwind.example | Juniper Transit only |
| ravi@northwind.example | Meridian Venue Works only |
| client@juniper.example | Juniper Transit only (client user) |
| owner@harbor.example | Cedar Fulfilment (a second firm) |

## Tests

```bash
npm test
```

Tests run on an in-memory database with no model key. Results: [EVALUATION.md](EVALUATION.md).

## Input limits

PDF, PNG or JPEG (checked by content, not file name); 15 MB and 60 pages per file; 20 files per batch; 50 PDFs per client workspace. Damaged, password-protected or unsupported files are rejected with a reason.

## Without a Sarvam key

Text PDFs are still transcribed, searched and parsed by rules. Scans and images fail with a clear message, and answers quote the matching passages instead of being written.

## Landing page

`Frontend/src/components/ui/clipboard-hero.tsx` is adapted from the MouseUI clipboard hero (mouseui.21st.dev). Its preview panel shows made-up sample documents. Components live in `src/components/ui`, the shadcn default (`components.json`), with Tailwind CSS 4 and TypeScript.

The card carousel is Warp Carousel by [Louis Studios](https://studios.lou15.com). The scrolling particle lines near the end (`particle-marquee.tsx`) combine a particle-text snippet and a marquee snippet.

## Design

- [HLD/design.md](HLD/design.md): architecture, scale, limits and costs
- [LLD/design.md](LLD/design.md): API, data model, access checks, job states, citations

## Tools and APIs used

Express, React, Vite, PostgreSQL (Supabase; PGlite locally), pdf.js, pdf-lib, multer, bcryptjs, jsonwebtoken, PDFKit (tests only), Sarvam Document AI and chat completions (`sarvam-105b`). Built with help from Claude Code.

Scanned pages and passages are sent to Sarvam, so upload only synthetic or redacted files. Sarvam calls use account credits.
