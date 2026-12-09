import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { AiAuth } from '../ai/auth'
import { DEFAULT_DAILY_QUOTA } from '../ai/client'
import { AUTO_MODEL, AUTO_PICK_KV, CONN_KV, connectionId, providerDef, type AiConnection } from '../ai/providers'

/** Reactive reads from IndexedDB: components re-render when the data changes. */
export function useProfile() {
  // null = no profile yet; undefined = still loading
  return useLiveQuery(async () => (await db.profile.get('me')) ?? null, [], undefined)
}

export interface AiStatus {
  loading: boolean
  connected: boolean
  signedIn: boolean
  model: string | null
  quota: number
  auth: AiAuth | null
  conn: AiConnection | null
  providerName: string
  /** True when the app picks the model (Auto). */
  auto: boolean
  /** The model actually in use: the chosen one, or the one Auto last succeeded with (null until first use). */
  activeModel: string | null
}

export function useAiStatus(): AiStatus {
  const rows = useLiveQuery(() => db.kv.bulkGet(['ai.auth', 'ai.model', 'ai.dailyQuota', CONN_KV, AUTO_PICK_KV]), [], undefined)
  if (!rows) return { loading: true, connected: false, signedIn: false, model: null, quota: DEFAULT_DAILY_QUOTA, auth: null, conn: null, providerName: '', auto: false, activeModel: null }
  const auth = (rows[0]?.value as AiAuth | undefined) ?? null
  const model = (rows[1]?.value as string | undefined) ?? null
  let conn = (rows[3]?.value as AiConnection | undefined) ?? null
  // legacy: an OpenRouter OAuth sign-in from before BYOK
  if (!conn && auth) conn = { provider: 'openrouter', apiKey: auth.key, baseUrl: providerDef('openrouter').baseUrl, via: 'oauth', savedAt: auth.obtainedAt }
  const auto = model === AUTO_MODEL
  const pick = (rows[4]?.value as { conn: string; model: string } | undefined) ?? null
  const activeModel = auto ? (conn && pick?.conn === connectionId(conn) ? pick.model : null) : model
  return {
    loading: false,
    auto,
    activeModel,
    connected: !!conn && !!model,
    signedIn: !!conn,
    model,
    quota: (rows[2]?.value as number | undefined) ?? DEFAULT_DAILY_QUOTA,
    auth,
    conn,
    providerName: conn ? providerDef(conn.provider).name : '',
  }
}

export const useAttempts = () => useLiveQuery(() => db.attempts.orderBy('createdAt').toArray(), [], undefined)
export const useMastery = () => useLiveQuery(() => db.mastery.toArray(), [], undefined)
