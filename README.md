# Enterprise RAG Assistant

A document question-answering app built on retrieval-augmented generation (RAG):
upload a document, ask questions about it, and get answers whose citations are
**verified against the retrieved text** before they are shown. An optional
LLM-as-judge step scores each answer for faithfulness, relevance, and
completeness.

**Live demo:** https://enterprise-rag-assistant.lovable.app

## What it does

- Sign up / log in (Supabase Auth), with per-user data isolation enforced by
  Postgres row-level security (RLS).
- Upload **PDF, DOCX, TXT, or MD** files (up to 4 MB, ~600 chunks max).
- Ask questions across all your documents or scoped to a single document;
  chat history is persisted.
- Every answer carries numbered citations `[1]`, `[2]`, … pointing to the
  exact document, page, and a verbatim quote. Citations whose quote does not
  actually occur in a retrieved passage are dropped — and if no citation
  survives verification, the answer is withheld rather than shown unverified.
- Optionally evaluate an answer with an LLM judge (1–5 scores for
  faithfulness, relevance, completeness, plus an explanation); the result is
  stored with the message.
- Daily usage limits for uploads/questions are enforced in the database
  (`consume_usage` RPC).

## RAG pipeline

```
Upload ──▶ parse (per page) ──▶ chunk ──▶ embed ──▶ pgvector (Supabase)
Question ─▶ embed query ─▶ match_chunks (cosine, top-8) ─▶ LLM answer
         ─▶ citation verification ─▶ answer + verified citations
         ─▶ (on demand) LLM-as-judge evaluation
```

1. **Parsing** (`src/lib/document-parse.server.ts`) — PDFs are extracted page
   by page with `unpdf`; DOCX via `mammoth`; TXT/MD are read as UTF-8. Only
   PDFs have real page numbers; other formats are a single section.
2. **Chunking** (`src/lib/chunk.ts`) — page-aware chunking: chunks never cross
   a page boundary, so each chunk has one exact page number. Default size
   1,200 characters with 200 characters of overlap, preferring to cut at
   sentence boundaries.
3. **Embeddings** (`src/lib/ai.server.ts`) — `google/gemini-embedding-2`
   through the Lovable AI gateway, 768 dimensions, L2-normalized, batched
   50 texts per request. Documents are embedded with a `title: … | text: …`
   prefix and queries with a `task: search result | query: …` prefix.
4. **Storage & retrieval** (`drizzle/migrations/0000_create_docquery_workspace.sql`)
   — chunks are stored in Postgres with the **pgvector** extension
   (`embedding vector(768)`). The `match_chunks` SQL function returns the
   top-k (default 8, capped at 20) chunks by cosine distance
   (`1 - (embedding <=> query)` as the score), restricted to the signed-in
   user's own documents (`auth.uid()`), optionally filtered to one document.
5. **Answering** (`src/lib/rag.server.ts`) — `google/gemini-3.8-flash`
   (via the Lovable AI gateway) answers using **only** the numbered retrieved
   passages, returning strict JSON (`found`, `answer`, `citations[]` with a
   verbatim 5–40 word quote per citation). Source text is treated as
   untrusted data in the prompt. If the sources don't contain the answer, the
   model returns `found: false` and the app shows a refusal instead of
   guessing.
6. **Citation verification** (`src/lib/rag-utils.ts`) — each quoted citation
   is checked (after Unicode/whitespace normalization) to actually occur in a
   retrieved passage; unverifiable citations are dropped, markers are
   renumbered, and the displayed document/page come from the database row,
   not from the model. No surviving citation ⇒ no answer shown.
7. **Evaluation** (`evaluate` in `src/lib/rag.server.ts`, exposed via
   `evaluateAnswer` in `src/lib/chats.functions.ts`) — an LLM judge scores
   faithfulness / relevance / completeness (1–5 each) against the retrieved
   context that produced the answer; a correct refusal scores 5.

## Stack

- **Frontend / full-stack:** TanStack Start + TanStack Router + React 19,
  Tailwind CSS 4, shadcn/ui-style Radix components, Vite
- **Backend:** TanStack Start server functions (`src/lib/*.functions.ts`),
  Zod input validation
- **Database / auth / storage:** Supabase (Postgres + pgvector, Auth, Storage
  bucket for original files, RLS policies on every table)
- **AI:** Lovable AI gateway (`@lovable.dev/ai-gateway`) —
  `google/gemini-embedding-2` for embeddings, `google/gemini-3.8-flash` for
  answering and judging. There is no direct Gemini API key in this codebase;
  model access goes through the gateway.
- **Tests:** Vitest + Testing Library (jsdom)

## Getting started

### Prerequisites

- Node.js 22+ and npm
- A Supabase project (for Postgres/pgvector, Auth, and Storage)
- Access to the Lovable AI gateway for embeddings/chat (the app was built and
  is hosted on Lovable; running the AI features outside that environment
  requires equivalent gateway access)

### 1. Install

```bash
git clone https://github.com/abdulkashim444-lgtm/Enterprise-rag-assistant.git
cd Enterprise-rag-assistant
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in your Supabase project's URL and publishable (anon) key. Never commit
`.env` — it is gitignored. The service-role key, if used, must stay
server-side only.

### 3. Set up the database

Apply the SQL migrations in `drizzle/migrations/` (in order, starting with
`0000_create_docquery_workspace.sql`) to your Supabase Postgres database —
via the Supabase SQL editor or your migration tooling. The first migration
enables the `vector` (pgvector) extension and creates the `documents`,
`chunks`, `chats`, `messages`, and `usage_daily` tables, RLS policies, the
`match_chunks` and `consume_usage` functions, and storage policies for the
private `documents` bucket (create that bucket in Supabase Storage if it
doesn't exist). Later migrations add user profiles.

### 4. Run

```bash
npm run dev      # development server
npm run build    # production build
npm run preview  # preview the production build
npm run lint     # ESLint
```

## Tests

```bash
npm test         # vitest run
npm run test:watch
```

Tests live in `src/test/` and cover, among other things, page-preserving
chunking and citation verification (a verified quote keeps its database
page/file; an answer whose quote doesn't exist in the sources is withheld;
a `found: false` result returns the refusal).

## Project structure

```
src/
  lib/
    chunk.ts                  page-aware chunking
    document-parse.server.ts  PDF/DOCX/TXT/MD text extraction
    ai.server.ts              embeddings + structured JSON generation
    rag.server.ts             retrieval (match_chunks), answering, LLM judge
    rag-utils.ts              citation verification
    documents.functions.ts    upload/list/delete server functions
    chats.functions.ts        ask/search/evaluate server functions
  routes/                     TanStack Router routes (auth + workspace)
  integrations/supabase/      Supabase clients + auth middleware
  test/                       Vitest tests
drizzle/migrations/           SQL schema (pgvector, RLS, RPC functions)
supabase/config.toml          Supabase project config
```

## Honest limitations

- **No ANN index yet:** `chunks.embedding` has no HNSW/IVFFlat index, so
  `match_chunks` does an exact cosine scan over the user's chunks. Fine at
  demo scale; it will not scale to large corpora without an index.
- **Small documents only:** uploads are capped at 4 MB / 600 chunks
  (~250 pages), and daily upload/question quotas apply.
- **No OCR:** scanned/image-only PDFs are rejected; only extractable text is
  indexed. DOCX/TXT/MD have no real page numbers (single section).
- **Retrieval is dense-only:** no keyword/BM25 hybrid search, no reranking,
  and no similarity threshold — the top-8 chunks are always passed to the
  model, which then decides whether they actually answer the question.
- **LLM-as-judge is indicative, not ground truth:** scores come from the same
  model family that answers, are computed on demand per message, and there is
  no labelled evaluation dataset or offline eval harness in this repo.
- **AI access is coupled to the Lovable gateway:** embeddings and chat go
  through `@lovable.dev/ai-gateway`; self-hosting the AI features requires
  swapping that layer for a direct provider API.
- **"Enterprise" is aspirational:** this is a portfolio/demo application —
  single-user workspaces, no SSO, no admin/audit tooling, no multi-tenancy
  beyond per-user RLS.
