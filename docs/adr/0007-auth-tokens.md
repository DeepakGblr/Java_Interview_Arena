# ADR-0007: Auth — short-lived JWT access token + rotating refresh token cookie

- Status: **Superseded by ADR-0009** (serverless pivot, 2026-12-08). Kept for history.

## Decision
- Access token: signed JWT (15 min), held in memory by the SPA, sent as `Authorization: Bearer`.
- Refresh token: opaque random 256-bit value, stored **hashed** in `refresh_tokens`, sent as `HttpOnly; Secure; SameSite=Strict` cookie scoped to `/api/v1/auth`. Rotated on every use; reuse of a revoked token revokes the whole token family (theft detection).
- Passwords: Argon2id via Spring Security's `Argon2PasswordEncoder`.
- Optional OAuth2 login (Google/GitHub) maps to the same user table via `auth_provider` + `provider_subject`.

## Consequences
XSS can't read the refresh token; CSRF is limited to the refresh endpoint, which is SameSite=Strict and requires a custom header.
