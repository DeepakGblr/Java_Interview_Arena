# ADR-0004: Code sandbox — custom Docker runner with gVisor, not Judge0

- Status: **Superseded by ADR-0009** (serverless pivot, 2026-12-08). Kept for history.

## Context
We must run untrusted Java for: DSA problems (single file, stdin/stdout, ~5 s), output-prediction snippets, multi-file machine-coding projects, and **Spring Boot labs that run a Maven test suite (~60 s)** with dependencies but no network.

Options considered:
1. **Judge0 (self-hosted).** Mature for single-file stdin/stdout judging. But: its isolate-based sandbox needs privileged containers and has a long history of cgroup v2 problems on modern hosts; multi-file projects and Maven builds with a pre-baked offline dependency cache don't fit its submission model; per-language images are its own, so pinning Java 25 is on its release cadence.
2. **Custom runner service** that starts a fresh, short-lived container per run.

## Decision
Build a small `sandbox-runner` service (Phase 5) that, per run, starts a container from a pinned image (`eclipse-temurin:25-jdk` + offline Maven repo for labs) with:
`--runtime=runsc` (gVisor) · `--network none` · `--read-only` root FS + small `tmpfs` workdir · non-root UID · `--pids-limit` · `--memory`/`--cpus` · wall-clock kill · capped stdout/stderr · `--cap-drop ALL` · `no-new-privileges` · workdir destroyed after run.

The backend talks to it over an internal-only HTTP API through a `SandboxClient` interface. Submissions are queued (Redis) with per-user concurrency limits. The security test list in the master prompt §8 becomes the runner's acceptance suite.

## Consequences
We own ~1–2k lines of runner code and its hardening. In return, one mechanism handles every question type, the Java version is ours to pin, and Spring labs work offline. If gVisor is unavailable on a host, the runner refuses to start unless `SANDBOX_ALLOW_RUNC=true` is set explicitly (dev only).
