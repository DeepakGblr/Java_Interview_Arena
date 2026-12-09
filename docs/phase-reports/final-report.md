# Final report — all phases (serverless rebuild)

Date: 2026-12-08 · Supersedes the Phase 1 report's backend plan (see ADR-0009).

## Scope change agreed with the product owner
- Runs on the web **without any server** (static GitHub Pages).
- Questions and grading through the user's own AI key: **bring your own key** for OpenAI, Anthropic, Gemini, Groq, Mistral, DeepSeek, xAI, Ollama or any OpenAI-compatible server, or **OpenRouter OAuth (PKCE)** (ADR-0010).
- Java code **runs in the browser** (CheerpJ 5, Java 21) with **AI grading as the fallback**.
- **Progress is saved in the browser**, with export/import to move between devices.
- Design tweak: the request didn't specify one, so the app adds an accent-colour picker (amber/blue/emerald/violet/rose), a light/dark/system theme, refreshed cards and contrast-safe buttons. Easy to change.

## Verification summary

| Check | Result |
|---|---|
| TypeScript (strict, `noUncheckedIndexedAccess`) | ✅ clean |
| ESLint (incl. React 19 hooks/purity rules) | ✅ clean |
| Unit + component tests (Vitest, fake providers, fake IndexedDB) | ✅ **168 passed** (88.8% statement coverage), 1 skipped (golden drift needs a real key) |
| Coverage of engine/services/ai/db/harness | ✅ **90.6 % lines** (target 80 %) |
| Seed bank verified on a real JDK 21 | ✅ 10 output-prediction answers exact; 14 coding reference solutions pass all their tests; all 14 starter stubs compile and fail |
| Playwright E2E (desktop 1366 px + mobile 360 px) | ✅ **14 passed**: BYOK Anthropic (wrong key rejected → connect → test connection → AI-graded answer → disconnect); onboarding → diagnostic → roadmap → practice → dashboard; OpenRouter sign-in (OAuth redirect simulated) → AI-graded answer → deeper follow-up; coding with runtime unavailable → labelled AI review; full mock round → report with PDF + share link; axe (WCAG 2.2 AA tags) no serious/critical issues on 6 pages; no horizontal scroll on all 15 pages |
| Production build | ✅ entry 167 KB gzip; pages, Monaco, Mermaid and pdf.js lazy-loaded; service worker precaches 711 KB shell |

## Phase status

| Phase | Status | Notes |
|---|---|---|
| 1 Foundations | ✅ | Repo, ADRs, syllabus seed, responsive shell, CI. Spring backend removed per ADR-0009 |
| 2 Auth & profile | ✅ (redefined) | No accounts (no server). OpenRouter OAuth PKCE with spending limit and expiry; profile and onboarding form in IndexedDB; data export/import/delete (GDPR-style) |
| 3 AI layer | ✅ | Structured outputs + Zod validation, one repair, retries (transient only), timeout, circuit breaker → seed fallback, daily quota, usage and cost tracking, versioned prompts, injection guard, fake provider for tests, golden set + manual drift job |
| 4 Practice | ✅ | MCQ, output prediction, conceptual, scenario, behavioural; Next/Harder/Easier/New variation/Deeper follow-up/tiered hints/Explain/Reveal/I don't know; Teaching Mode (≤2 simpler loops, then spaced review); history with filters, pagination, re-attempt |
| 5 Sandbox + coding | ✅ / ⚠️ | Coding playground with hidden tests, run vs submit, AI complexity review. **In-browser execution is wired but could not be exercised here** (the CheerpJ CDN is blocked in the build environment): verify with Settings → Java runtime → Run self-test once deployed |
| 6 Learning engine | ✅ | Mastery, SM-2, adaptive 14-question diagnostic, promotion rule with checklist and level assessment, test-out, personalised roadmap compressed to the interview date |
| 7 Labs | ✅ | Machine coding (multi-file, timer, compile + demo), Spring Boot lab (AI-graded, labelled), scenario & debugging lab |
| 8 System design & mocks | ✅ | HLD write-up + Mermaid + AI follow-ups; mock interviews for all 4 tracks or single rounds, interviewer follow-ups, scorecards, report (PDF + share link), project deep-dive, voice answers (Web Speech API where supported) |
| 9 Career & analytics | ✅ | Resume analyser (PDF/DOCX parsed in-browser), JD matcher → gap analysis → targeted practice set, STAR story bank with critique; analytics charts, heatmap, readiness per track |
| 10 Hardening | ✅ / ⚠️ | Accessibility (axe), responsive checks, code splitting, PWA, GitHub Pages deploy workflow. No production compose/K8s (nothing to run server-side) |

## ⚠️ Known limits and honest caveats
- **In-browser Java not tested end-to-end here.** The CheerpJ runner follows JavaFiddle's integration and the documented `cheerpjInit({ version: 21 })`, plus a compile probe that reports "unavailable" clearly if `javac` is missing from the runtime. If the probe fails on real devices, coding still works through the labelled AI fallback.
- **Cross-device progress** needs manual export/import (no server). A sync option (e.g. the user's own Google Drive) could be added later.
- **Golden-set scores** were assigned by the author, not yet by independent human raters; run `npm run eval:golden` with a key to measure drift.
- **AI costs** are the user's (billed by their provider), capped by their key's limit and the daily call quota.
- **BYOK limits:** only providers that allow browser (CORS) requests work directly (all listed ones do; Anthropic via its browser-access header). The key sits in browser storage, so use a dedicated, spending-limited key. Only the Anthropic and OpenAI-style adapters were tested against fakes here, not live provider accounts.
- **CheerpJ licence:** free for personal, open-source and one-person projects; a company deploying this commercially needs a CheerpJ licence.
- Generated questions are cached per device; "reuse across users" (§5.2.4) is impossible without a server.
- Monaco is replaced by a plain editor on touch devices by default (better typing on phones).

## Acceptance criteria (§18), re-read for a serverless app
| Criterion | Status |
|---|---|
| Register/login/refresh/logout; progress across devices | ⚠️ AI sign-in/out ✅; no accounts by design; cross-device via export/import |
| Diagnostic assigns a level; all 7 levels and 4 tracks selectable | ✅ E2E |
| AI generates validated, non-duplicate questions per subject; seed bank works offline | ✅ unit (pipeline, dedupe, runtime verification); 280 curated questions ≥20/subject |
| All question types work end to end with level-relative feedback | ✅ (Spring lab AI-graded by design) |
| Teaching Mode and spaced repetition | ✅ unit + UI tests |
| Candidate code only in the sandbox; sandbox security tests | ⚠️ Runs only in the browser JVM iframe (killed on timeout); server-sandbox security tests no longer apply |
| Mastery, promotion checklist, roadmap update from real attempts | ✅ |
| Mock loops produce a downloadable report | ✅ E2E (PDF + share link) |
| Resume analyser and JD matcher produce gap analysis | ✅ unit |
| 360 px + desktop, no horizontal scroll, basic WCAG | ✅ E2E + axe |
| Whole stack from a clean machine | ✅ `npm ci && npm run build` (static); GitHub Pages workflow |
| CI green without an AI key | ✅ locally; workflows not yet run on GitHub |
