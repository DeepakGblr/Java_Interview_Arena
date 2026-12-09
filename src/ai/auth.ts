import { db, getKv, setKv } from '../db/db'

/** OpenRouter OAuth PKCE (https://openrouter.ai/docs/use-cases/oauth-pkce). No server involved. */
export const OPENROUTER_AUTH_URL = 'https://openrouter.ai/auth'
export const OPENROUTER_KEYS_URL = 'https://openrouter.ai/api/v1/auth/keys'
const PENDING_KEY = 'arena.pkce'
const AUTH_KV = 'ai.auth'

export interface AiAuth { key: string; obtainedAt: number; limitUsd: number | null; expiration: string }
export type Expiration = '1-day' | '7-days' | '30-days' | '90-days' | 'never'

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function createVerifier(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return b64url(bytes)
}

export async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return b64url(new Uint8Array(digest))
}

/** The page the user returns to: this app's own URL without query or hash. */
export const callbackUrl = () => `${location.origin}${location.pathname}`

export async function buildAuthUrl(opts: { limitUsd: number | null; expiration: Expiration }) {
  const verifier = createVerifier()
  const state = createVerifier()
  const challenge = await challengeFor(verifier)
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, state, ...opts }))
  const p = new URLSearchParams({
    callback_url: callbackUrl(),
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    key_label: 'Java Interview Arena',
    expiration: opts.expiration,
  })
  if (opts.limitUsd != null) p.set('limit', String(opts.limitUsd))
  return `${OPENROUTER_AUTH_URL}?${p.toString()}`
}

export class AuthError extends Error {}

/** Called on boot when the URL carries ?code=... from OpenRouter. */
export async function completeSignIn(code: string, state: string | null, fetchImpl: typeof fetch = fetch): Promise<AiAuth> {
  const raw = sessionStorage.getItem(PENDING_KEY)
  sessionStorage.removeItem(PENDING_KEY)
  if (!raw) throw new AuthError('Sign-in was not started from this browser tab. Please try again.')
  const pending = JSON.parse(raw) as { verifier: string; state: string; limitUsd: number | null; expiration: string }
  if (state !== null && state !== pending.state) throw new AuthError('Sign-in response did not match this request (state mismatch).')
  const res = await fetchImpl(OPENROUTER_KEYS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: pending.verifier, code_challenge_method: 'S256' }),
  })
  if (!res.ok) throw new AuthError(`OpenRouter refused the sign-in (HTTP ${res.status}). Codes expire after 10 minutes — try again.`)
  const body = (await res.json()) as { key?: unknown }
  if (typeof body.key !== 'string' || body.key.length < 10) throw new AuthError('OpenRouter returned no key.')
  const auth: AiAuth = { key: body.key, obtainedAt: Date.now(), limitUsd: pending.limitUsd, expiration: pending.expiration }
  await setKv(AUTH_KV, auth)
  return auth
}

export const getAuth = () => getKv<AiAuth | null>(AUTH_KV, null)
export const signOut = () => db.kv.delete(AUTH_KV)
