import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'

/** Countdown from `minutes`, starting at `startedAt`. Calls onExpire once. */
export function Timer({ minutes, startedAt, onExpire }: { minutes: number; startedAt: number; onExpire?: () => void }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const left = Math.max(0, startedAt + minutes * 60_000 - now)
  const expired = left === 0
  useEffect(() => { if (expired) onExpire?.() }, [expired, onExpire])
  const m = Math.floor(left / 60_000)
  const s = Math.floor((left % 60_000) / 1000)
  return (
    <span role="timer" aria-label={`${m} minutes ${s} seconds left`} className={`badge font-mono text-sm ${expired ? 'bg-red-500/15 text-red-600' : left < 5 * 60_000 ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400' : 'bg-zinc-100 dark:bg-zinc-800'}`}>
      <Clock className="size-3.5" aria-hidden="true" />{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
    </span>
  )
}

export const elapsedSec = (startedAt: number) => Math.round((Date.now() - startedAt) / 1000)
