import { Cpu, Loader2 } from 'lucide-react'
import { ensureRuntime, useRuntime } from '../hooks/useRuntime'

export function RuntimeStatus() {
  const rt = useRuntime()
  const label = { idle: 'Java runtime not loaded', loading: 'Loading Java 21 runtime… (first time can take a minute)', ready: 'Java 21 runtime ready (runs in your browser)', unavailable: 'Java runtime unavailable — AI will grade without executing' }[rt.status]
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" role="status">
      {rt.status === 'loading' ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Cpu className={`size-3.5 ${rt.status === 'ready' ? 'text-emerald-500' : 'text-zinc-400'}`} aria-hidden="true" />}
      <span className="muted" title={rt.reason}>{label}</span>
      {rt.status === 'idle' && <button type="button" className="underline" onClick={() => void ensureRuntime()}>Load now</button>}
      {rt.status === 'unavailable' && <button type="button" className="underline" onClick={() => void ensureRuntime(true)}>Retry</button>}
    </div>
  )
}
