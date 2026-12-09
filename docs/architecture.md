# Architecture — Java Interview Arena (serverless)

```
 GitHub Pages (static files only)
   └─ index.html + JS chunks (React 19 PWA, hash routes)

 In the candidate's browser
 ┌───────────────────────────────────────────────────────────────────────────┐
 │ UI (features/*)  ──►  services/*  ──►  engine/* (pure, unit-tested)       │
 │                         │   │   │                                         │
 │                         │   │   └─► db/ (Dexie → IndexedDB, export/import)│
 │                         │   └─────► exec/ ─► runner.html iframe ─► CheerpJ 5 (Java 21, WASM)
 │                         └─────────► ai/ ───► https://openrouter.ai  (user's own OAuth key)
 └───────────────────────────────────────────────────────────────────────────┘
```

There is **no application server** (ADR-0009). Everything is static and runs client-side.

## Layers

| Folder | Responsibility |
|---|---|
| `src/domain` | Types: questions (9 types), attempts, feedback, profile |
| `src/data` | Syllabus (14 subjects, 124 topics, 168 subtopics, generated from `tools/gen_syllabus.py`), levels L1–L7, company tracks, **280 curated seed questions**, golden set |
| `src/db` | Dexie schema (14 tables), backup export/import, delete-all |
| `src/ai` | Provider registry for bring-your-own-key (`providers.ts`: OpenAI-compatible and Anthropic protocols), OpenRouter OAuth PKCE (`auth.ts`), resilient client (`client.ts`: quota → circuit breaker → `json_schema` structured output → Zod validation → one repair → clean failure; retries with backoff and jitter on 408/429/5xx only; timeout; usage and cost tracking), live model list, versioned prompts with injection guard, typed provider port |
| `src/exec` | Coding harness generator (Objects.deepEquals per test case), CheerpJ iframe executor (killed on timeout), executor seam for tests |
| `src/engine` | Mastery (recency/difficulty/assistance weighted), SM-2, promotion rule, roadmap builder (compressed to the interview date), readiness per track, adaptive diagnostic, trigram duplicate detection, dashboard stats |
| `src/services` | Seed loading and selection, generation and validation pipeline, grading for every type, progress (mastery, reviews, roadmap), Teaching Mode, mock interviews (+ PDF, share link), career tools |
| `src/features` | 14 pages + shared report page |

## Grading decision table

| Type | Who decides | Fallback |
|---|---|---|
| MCQ, output prediction | Deterministic | — (works offline) |
| Coding | **Tests run in the browser** (70%) + AI quality review (30%); not all tests passing caps the score at 6 | Runtime unavailable: AI judgement labelled "AI-graded — not executed"; no AI either: self-assessment against the reference |
| Machine coding | Compile + demo run in the browser, then AI design review | AI only / self-assessment |
| Spring lab | AI review against the failing-test list (Spring can't run in a browser), always labelled | Self-assessment |
| Conceptual, scenario, behavioural, system design | AI with calibration rules, level-relative | Self-assessment vs model answer (counted as assisted) |

## Data flow of one practice answer

`QuestionRunner` → `evaluate()` → (deterministic | runtime | `ai.evaluate`) → `recordAttempt()` → in one IndexedDB transaction: attempt, topic mastery recomputed, SM-2 review scheduled, roadmap stage completed. `useLiveQuery` re-renders the dashboard automatically.

## Security model

- The AI key belongs to the user (pasted for any provider, or issued by OpenRouter via PKCE with a spending limit and expiry), is stored only in IndexedDB on that device, excluded from exports, and sent only to that provider's base URL (ADR-0010).
- Candidate input is passed to the AI as delimited data with an explicit injection guard; Markdown is rendered without raw HTML; Mermaid runs with `securityLevel: 'strict'`.
- Candidate code runs in a hidden same-origin iframe that is destroyed on timeout. It can only affect the user's own tab.
- The service worker never caches AI or CheerpJ traffic.
