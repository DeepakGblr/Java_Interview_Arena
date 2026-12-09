# ADR-0006: Stack versions (revised for the serverless app)

- Status: Accepted · Date: 2026-12-08 (revised the same day after ADR-0009)

Versions confirmed against the npm registry and upstream release tags on 2026-12-08:

| Component | Version | Note |
|---|---|---|
| React | 19.3 | |
| TypeScript | 6.0 | pinned below 7.0 because typescript-eslint 8.75 does not support TS 7 yet |
| Vite | 8.4 (Rolldown) | `base: './'` so the build works at any GitHub Pages sub-path |
| React Router | 8.5 | hash routes (`createHashRouter`): no server rewrites needed |
| Tailwind CSS | 4.3 | accent colours are CSS variables switched at runtime |
| Dexie | 4 | IndexedDB wrapper + `useLiveQuery` |
| Zod | 4.6 | runtime validation of every AI response; `z.toJSONSchema` for structured outputs |
| Monaco Editor | 0.58 | bundled locally (no CDN), editor core + basic-language tokenizers |
| CheerpJ | 5.0 (Java 21) | loaded from `cjrtnc.leaningtech.com/5.0/loader.js` inside `public/runner.html` |
| Mermaid / pdf.js / mammoth / jsPDF / Recharts | latest | all lazy-loaded |
| Vitest | 5.1 | jsdom + fake-indexeddb; V8 coverage |
| Playwright | latest | desktop + 360 px mobile projects, axe-core checks |

AI models are not pinned: the app reads OpenRouter's live model list and shows only models that support structured outputs.
