# Phase 1 report — foundations (historical; superseded by final-report.md)

Date: 2026-12-08

## Environment constraints during this phase

The build workspace could reach npm and GitHub but **not Maven Central**. It had **JDK 21 (no JDK 25)**, **no Docker daemon** and **no pgvector**. As a result:

- the **backend was not compiled or run here**. Its first real compile and test run happens in CI (or on your machine);
- `docker compose up` and the pgvector migration (V2) were not executed here.

Every item below says how it was verified.

## ✅ Done

| Item | How verified |
|---|---|
| Architecture overview + 8 ADRs (`docs/`) | Written; versions confirmed against upstream release tags (Spring Boot v4.2.0, Modulith 2.2.0, springdoc 3.2.1, Testcontainers 2.0.5) |
| Flyway V1 core schema: all 26 tables from §13.1 + `topic_tracks`, with indexes for history pagination, mastery, review queue and AI usage | Applied to local PostgreSQL 16 with `ON_ERROR_STOP` → 27 tables |
| V3 seed: 7 levels, 4 company tracks (rounds, durations, readiness weights) | Applied; checked that every track's weights sum to 1.0 |
| V4 syllabus seed: 14 subjects (A–N), 124 topics, 168 subtopics, all tagged with min level + tracks; core topics at every level L1–L7 | Applied; checked no untagged topics, and core-topic counts per level (13/19/24/19/14/4/3) |
| Frontend shell: desktop sidebar (14 pages), mobile bottom nav + "More", dark default + light toggle, skip link, focus rings, PWA manifest/icons/service worker (offline shell; API never cached) | `tsc` clean · ESLint clean · **14/14 Vitest tests pass** · `vite build` OK |
| Dashboard wired to real endpoints: catalogue counts, track list, subject grid; activity shown as an explicit empty state (— instead of 0%) | Vitest (incl. API error → retry → recovery); headless Chrome screenshots against a preview server that answered from the migrated seed DB |
| Roadmap page: real syllabus explorer (expand subject → topic tree, filter by level, deep-link `?subject=`) | Vitest + screenshot |
| Unbuilt pages: say "Not built yet — Phase N" with their scope; no fake buttons | Vitest asserts no buttons are rendered |
| No horizontal scroll at 360 px | Headless Chrome: `scrollWidth == 360` on dashboard, roadmap and More; 1366 px desktop also checked; 0 console errors |
| Seed generator ↔ V4 in sync | `diff` (also a CI job) |
| docker-compose.yml, Dockerfiles (non-root, multi-stage, CDS archive, healthchecks), nginx (same-origin `/api` proxy, security headers) | `docker compose config` validates; YAML parses. **Not run** (no daemon) |
| GitHub Actions CI: backend `mvn verify` (unit + Testcontainers ITs + JaCoCo), frontend typecheck/lint/test/build, seed-sync check, OWASP dependency check, image build + compose smoke test through nginx | YAML parses; **not executed yet** |

## ⚠️ Partial

- **Backend (Spring Boot 4.2, Java 25):** syllabus + dashboard modules, ProblemDetail error handling, CORS, API versioning, actuator/Prometheus, springdoc, plus tests: `SyllabusServiceTest`, `SyllabusControllerTest` (incl. 404 problem+json, 400 on bad code, unsupported version), `DashboardControllerTest`, `DashboardServiceTest`, `ModularityTest`, and `ApiIntegrationIT` (Testcontainers pgvector: migrations, Hibernate `validate`, all endpoints, health).
  *Verified:* javac's parser accepts every file, and all project-internal references resolve; the only errors are the missing external libraries.
  *Not verified:* compilation against the real dependencies, and the test run. Highest-risk spots on the first CI run: the jsonb-as-`String` mapping under `ddl-auto=validate`, `@JdbcTypeCode(CHAR)` for `subjects.letter`, the `spring.mvc.apiversion.*` path-segment config, and the Jackson 3 `TypeFactory` call.
- **V2 pgvector migration:** written, not applied (no pgvector here). `ApiIntegrationIT` checks it on the real image in CI.
- **Typed API client:** hand-written + Zod runtime validation. OpenAPI generation is wired in Phase 2 (ADR-0008).

## ❌ Not started (by plan)

Auth (P2) · AI layer (P3) · practice (P4) · sandbox (P5) · mastery/diagnostic (P6) · labs (P7) · mocks (P8) · career tools (P9) · prod compose/K8s/E2E (P10). Redis is in compose but not used by the backend until Phase 3.

## 🐞 Known issues

- Main JS bundle is 475 kB (145 kB gzip); route-level code splitting is planned for the Phase 10 performance pass.
- TypeScript is pinned to 6.0 because typescript-eslint does not support TS 7 yet.
- Local SQL verification used PostgreSQL 16; compose and CI use 17. V1/V3/V4 use nothing 17-specific.

## ▶ Next: Phase 2 plan

1. First: get CI green on the backend (fix anything from the unverified list above).
2. Spring Security 7: register/login (Argon2id), 15-min JWT access token, rotating hashed refresh tokens in an HttpOnly cookie with reuse detection (ADR-0007), logout and revoke-all.
3. Optional OAuth2 login (Google/GitHub), off unless credentials are configured.
4. Profile + preferences endpoints, onboarding form (role, YOE, track, interview date); dashboard becomes per-user.
5. Rate limiting on auth endpoints; audit_log entries for auth events.
6. Frontend: auth pages, in-memory token + silent refresh, protected routes; OpenAPI-generated types + drift check in CI.
