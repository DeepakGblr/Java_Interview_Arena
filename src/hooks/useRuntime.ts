import { useSyncExternalStore } from 'react'
import { getExecutor } from '../exec/executor'
import { CheerpJExecutor } from '../exec/cheerpj'

type Status = 'idle' | 'loading' | 'ready' | 'unavailable'
let state: { status: Status; reason: string } = { status: 'idle', reason: '' }
const listeners = new Set<() => void>()
const set = (s: typeof state) => { state = s; listeners.forEach((l) => l()) }

/** Boots the in-browser Java runtime on demand and shares its status app-wide. */
export function ensureRuntime(force = false): Promise<boolean> {
  const exec = getExecutor()
  if (force && exec instanceof CheerpJExecutor) exec.reset()
  if (state.status === 'loading') return exec.available()
  if (state.status === 'ready' && !force) return Promise.resolve(true)
  set({ status: 'loading', reason: '' })
  return exec.available().then((ok) => {
    set(ok ? { status: 'ready', reason: '' } : { status: 'unavailable', reason: exec instanceof CheerpJExecutor ? exec.unavailableReason : 'Runtime unavailable' })
    return ok
  })
}

export function useRuntime() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => state)
}
