# ADR-0002: Modular monolith with Spring Modulith boundaries

- Status: **Superseded by ADR-0009** (serverless pivot, 2026-12-08). Kept for history.

## Context
The product has ~11 feature areas but one team and one database. Microservices would add network failure modes, distributed transactions and deployment cost with no scaling benefit at this size.

## Decision
- One Spring Boot application. Each feature is a top-level package under `com.jia.arena` (`auth`, `profile`, `syllabus`, `question`, `evaluation`, `learning`, `execution`, `interview`, `career`, `analytics`, `ai`, plus `shared`).
- Inside a module: `api` (controllers + DTO records), `domain` (entities, value types), `service`, `repository`. Only types in the module's root package or `api` package are used by other modules.
- `ApplicationModules.of(ArenaApplication.class).verify()` runs as a unit test (Spring Modulith 2.2) and fails the build on illegal cross-module access or cycles.
- The **sandbox** is the one separate service, for security isolation only (ADR-0004).

## Consequences
Simple deployment and local transactions. If a module ever needs to scale independently, its boundary is already enforced, so extraction is mechanical.
