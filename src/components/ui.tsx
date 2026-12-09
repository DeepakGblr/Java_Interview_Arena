import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, Bot, CheckCircle2, Info, Inbox, RotateCw, Sparkles } from 'lucide-react'
import type { Question, Verdict } from '../domain/types'
import { VERDICT_LABEL } from '../engine/scoring'

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-zinc-200 dark:bg-zinc-800 ${className}`} />
}

export function LoadingBlock({ label, lines = 3 }: { label: string; lines?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="space-y-2">
      {Array.from({ length: lines }, (_, i) => <Skeleton key={i} className={`h-4 ${i === lines - 1 ? 'w-2/3' : 'w-full'}`} />)}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }: { title?: string; message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-4 text-sm dark:border-red-900 dark:bg-red-950/40">
      <div className="flex items-center gap-2 font-medium text-red-800 dark:text-red-300"><AlertTriangle className="size-4 shrink-0" aria-hidden="true" />{title}</div>
      <p className="text-red-700 dark:text-red-300/90">{message}</p>
      {onRetry && <button type="button" onClick={onRetry} className="btn-secondary"><RotateCw className="size-4" aria-hidden="true" /> Try again</button>}
    </div>
  )
}

export function EmptyState({ title, children, icon, action }: { title: string; children?: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-zinc-300 px-4 py-6 text-center dark:border-zinc-700">
      <span className="text-zinc-400 dark:text-zinc-400">{icon ?? <Inbox className="size-6" aria-hidden="true" />}</span>
      <p className="text-sm font-medium">{title}</p>
      {children && <div className="max-w-prose text-sm muted">{children}</div>}
      {action}
    </div>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'success'; children: ReactNode }) {
  const styles = {
    info: 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900',
    warn: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
    success: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  }[tone]
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'warn' ? AlertTriangle : Info
  return (
    <div className={`flex gap-2.5 rounded-xl border p-3 text-sm ${styles}`}>
      <Icon className="mt-0.5 size-4 shrink-0 opacity-70" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** Shown wherever a feature needs the user's AI sign-in. */
export function AiRequired({ what }: { what: string }) {
  return (
    <Notice tone="warn">
      <p><strong>{what}</strong> needs AI. Connect an AI provider with your own key in <Link to="/settings" className="underline">Settings → AI connection</Link>; calls go straight from your browser to that provider.</p>
    </Notice>
  )
}

const TYPE_LABEL: Record<Question['type'], string> = {
  MCQ: 'MCQ', OUTPUT_PREDICTION: 'Output', CODING: 'Coding', MACHINE_CODING: 'Machine coding', CONCEPTUAL: 'Conceptual',
  SCENARIO: 'Scenario', SPRING_LAB: 'Spring lab', SYSTEM_DESIGN: 'System design', BEHAVIOURAL: 'Behavioural',
}
export const typeLabel = (t: Question['type']) => TYPE_LABEL[t]

export function QuestionBadges({ q }: { q: Question }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="badge bg-accent-500/15 text-accent-700 dark:text-accent-400">{TYPE_LABEL[q.type]}</span>
      <span className="badge bg-zinc-100 font-mono text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{q.level}</span>
      <span className="badge bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400" title="Difficulty (1–5)">{'●'.repeat(q.difficulty)}{'○'.repeat(5 - q.difficulty)}</span>
      {q.source === 'AI'
        ? <span className="badge border border-zinc-200 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400"><Sparkles className="size-3" aria-hidden="true" />AI{q.verification === 'RUNTIME' ? ' · verified' : q.verification === 'UNVERIFIED' && (q.type === 'CODING' || q.type === 'OUTPUT_PREDICTION') ? ' · unverified' : ''}</span>
        : <span className="badge border border-zinc-200 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">Curated</span>}
    </div>
  )
}

const VERDICT_STYLE: Record<Verdict, string> = {
  STRONG_HIRE: 'bg-emerald-600 text-white', HIRE: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  LEAN_HIRE: 'bg-sky-500/15 text-sky-700 dark:text-sky-400', LEAN_NO: 'bg-amber-500/15 text-amber-700 dark:text-amber-400', NO_HIRE: 'bg-red-500/15 text-red-700 dark:text-red-400',
}
export function VerdictBadge({ v }: { v: Verdict }) {
  return <span className={`badge ${VERDICT_STYLE[v]}`}>{VERDICT_LABEL[v]}</span>
}

export function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const r = size / 2 - 5
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(10, score)) / 10
  const color = score >= 7 ? 'stroke-emerald-500' : score >= 5 ? 'stroke-amber-500' : 'stroke-red-500'
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Score ${score} out of 10`}>
      <circle cx={size / 2} cy={size / 2} r={r} className="fill-none stroke-zinc-200 dark:stroke-zinc-800" strokeWidth="6" />
      <circle cx={size / 2} cy={size / 2} r={r} className={`fill-none ${color}`} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="fill-current text-sm font-semibold">{score.toFixed(score % 1 ? 1 : 0)}</text>
    </svg>
  )
}

export function AiBadge({ model }: { model?: string }) {
  if (!model) return null
  return <span className="badge border border-zinc-200 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400" title="Model that produced this"><Bot className="size-3" aria-hidden="true" />{model}</span>
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
      {items.map((it) => (
        <button key={it.id} role="tab" type="button" aria-selected={value === it.id} onClick={() => onChange(it.id)}
          className={`min-h-9 shrink-0 rounded-lg px-3 text-sm font-medium ${value === it.id ? 'bg-white shadow-sm dark:bg-zinc-800' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'}`}>
          {it.label}
        </button>
      ))}
    </div>
  )
}
