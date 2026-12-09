# ADR-0003: PostgreSQL 17 + pgvector, Flyway owns the schema

- Status: **Superseded by ADR-0009** (serverless pivot, 2026-12-08). Kept for history.

## Context
We need relational integrity (attempts → evaluations → mastery), JSON for AI payloads, and vector similarity for duplicate-question detection and weak-area retrieval.

## Decision
- PostgreSQL 17 (`pgvector/pgvector:pg17` image) is the single datastore. Redis is a cache/limiter only, never a source of truth.
- Flyway migrations are the only way the schema changes; Hibernate runs with `ddl-auto=validate`.
- Migration layout: `V1` core relational schema · `V2` pgvector extension + embedding column + HNSW index · `V3+` reference/seed data. Keeping pgvector in its own migration isolates the one extension dependency.
- AI payloads (rubric breakdowns, feedback) are stored as `jsonb` *after* schema validation; queryable facts (score, verdict, level bar) are also real columns.
- Embeddings: `vector(1536)` (OpenAI `text-embedding-3-small` size). Changing embedding model = new column + backfill migration.

## Consequences
One database to operate and back up. pgvector HNSW is fine to well beyond 1M questions. Local dev and CI must use the pgvector image (Testcontainers does this).
