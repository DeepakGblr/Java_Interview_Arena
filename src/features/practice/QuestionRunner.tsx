import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowDown, ArrowRight, ArrowUp, Eye, GraduationCap, Lightbulb, Loader2, Shuffle, Telescope } from 'lucide-react'
import type { Attempt, LevelCode, Question, SessionKind } from '../../domain/types'
import { evaluate, type Evaluation } from '../../services/evaluation'
import { recordAttempt } from '../../services/progress'
import { getHint } from '../../services/teaching'
import { PASS_SCORE } from '../../engine/scoring'
import { Markdown } from '../../components/Markdown'
import { FeedbackPanel } from '../../components/FeedbackPanel'
import { TeachingPanel } from '../../components/TeachingPanel'
import { SpeechButton } from '../../components/SpeechButton'
import { elapsedSec } from '../../components/Timer'
import { ErrorState, Notice, QuestionBadges } from '../../components/ui'
import { McqOptions, OutputInput } from './inputs'

export type NavAction = 'next' | 'harder' | 'easier' | 'variation' | 'followup'

const LAB_LINK: Partial<Record<Question['type'], string>> = { CODING: '/coding', MACHINE_CODING: '/machine-coding', SPRING_LAB: '/spring-lab', SYSTEM_DESIGN: '/system-design' }

export function QuestionRunner({ question: q, level, sessionKind, aiConnected, onNavigate, navBusy, onAttempt }: {
  question: Question
  level: LevelCode
  sessionKind: SessionKind
  aiConnected: boolean
  onNavigate?: (action: NavAction, ctx: { question: Question; answer: string }) => void
  navBusy?: boolean
  onAttempt?: (a: Attempt) => void
}) {
  const [startedAt] = useState(() => Date.now())
  const [answer, setAnswer] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [hints, setHints] = useState<{ text: string; source: string }[]>([])
  const [hintBusy, setHintBusy] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ ev: Evaluation; saved: Attempt | null } | null>(null)
  const [selfScore, setSelfScore] = useState(5)
  const [teaching, setTeaching] = useState(false)

  const lab = LAB_LINK[q.type]
  if (lab) {
    return (
      <div className="card space-y-3">
        <QuestionBadges q={q} />
        <h2 className="text-lg font-semibold">{q.title}</h2>
        <Notice>This is a {q.type.toLowerCase().replace('_', ' ')} question. <Link className="underline" to={`${lab}?q=${encodeURIComponent(q.id)}`}>Open it in the lab →</Link></Notice>
      </div>
    )
  }

  const submitted = result !== null && !result.ev.needsSelfScore
  const canSubmit = q.payload.kind === 'MCQ' ? selected.length > 0 : answer.trim().length > 0

  const run = async (opts: { dontKnow?: boolean; selfScore?: number } = {}) => {
    setBusy(true); setError('')
    try {
      const ev = await evaluate(q, {
        answer, selected, dontKnow: opts.dontKnow, selfScore: opts.selfScore, hintsUsed: hints.length, revealed,
        timeSpentSec: elapsedSec(startedAt), sessionKind, level,
      })
      if (ev.needsSelfScore) { setResult({ ev, saved: null }); return }
      const { attempt } = await recordAttempt(ev.attempt)
      setResult({ ev, saved: attempt })
      onAttempt?.(attempt)
      if (attempt.score < PASS_SCORE || opts.dontKnow) setTeaching(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const askHint = async () => {
    setHintBusy(true)
    const h = await getHint(q, hints.length + 1, answer)
    setHints((x) => [...x, h])
    setHintBusy(false)
  }

  return (
    <div className="space-y-4">
      <article className="card space-y-3" aria-labelledby={`q-${q.id}`}>
        <QuestionBadges q={q} />
        <h2 id={`q-${q.id}`} className="text-lg font-semibold">{q.title}</h2>
        {q.payload.kind !== 'OUTPUT_PREDICTION' && <Markdown>{q.body}</Markdown>}

        {q.payload.kind === 'SCENARIO' && q.payload.artifacts.map((a) => (
          <div key={a.label}>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide muted">{a.label}</p>
            <pre className="max-h-72 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100">{a.content}</pre>
          </div>
        ))}
        {q.payload.kind === 'MCQ' && <McqOptions name={`mcq-${q.id}`} payload={q.payload} selected={selected} onChange={setSelected} disabled={submitted} reveal={submitted || revealed} />}
        {q.payload.kind === 'OUTPUT_PREDICTION' && <><p className="text-sm">{q.body}</p><OutputInput payload={q.payload} value={answer} onChange={setAnswer} disabled={submitted} /></>}
        {(q.payload.kind === 'CONCEPTUAL' || q.payload.kind === 'BEHAVIOURAL' || q.payload.kind === 'SCENARIO') && (
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor={`ans-${q.id}`} className="label mb-0">Your answer</label>
              {!submitted && <SpeechButton onText={(t) => setAnswer((a) => a + t)} />}
            </div>
            <textarea id={`ans-${q.id}`} className="input min-h-44" value={answer} disabled={submitted} onChange={(e) => setAnswer(e.target.value)}
              placeholder={q.type === 'BEHAVIOURAL' ? 'Situation → Task → Action → Result…' : 'Answer as you would in the interview: mechanism, trade-offs, a real example…'} />
            <p className="mt-1 text-xs muted">{answer.trim().split(/\s+/).filter(Boolean).length} words</p>
          </div>
        )}

        {hints.length > 0 && (
          <ol className="space-y-1.5" aria-label="Hints">
            {hints.map((h, i) => <li key={i} className="rounded-lg bg-amber-500/10 p-2.5 text-sm"><strong>Hint {i + 1}:</strong> {h.text}</li>)}
          </ol>
        )}
        {revealed && !submitted && q.idealAnswer && (
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"><p className="mb-1 text-xs font-semibold uppercase muted">Solution (attempt marked as assisted)</p><Markdown>{q.idealAnswer}</Markdown></div>
        )}
        {error && <ErrorState message={error} onRetry={() => void run()} />}

        {!submitted && !result?.ev.needsSelfScore && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={!canSubmit || busy} onClick={() => void run()}>{busy ? <><Loader2 className="size-4 animate-spin" aria-hidden="true" />Grading…</> : 'Submit answer'}</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run({ dontKnow: true })}>I don't know</button>
            <button type="button" className="btn-ghost" disabled={busy || hintBusy || hints.length >= 3} onClick={() => void askHint()} title="Each hint costs 1 point"><Lightbulb className="size-4" aria-hidden="true" />Hint {hints.length}/3</button>
            <button type="button" className="btn-ghost" disabled={busy || revealed} onClick={() => setRevealed(true)}><Eye className="size-4" aria-hidden="true" />Reveal</button>
            <button type="button" className="btn-ghost" onClick={() => setTeaching(true)}><GraduationCap className="size-4" aria-hidden="true" />Explain concept</button>
          </div>
        )}

        {result?.ev.needsSelfScore && (
          <div className="space-y-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
            <Notice tone="warn">{result.ev.notes.join(' ')}</Notice>
            {q.idealAnswer && <details open className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"><summary className="cursor-pointer text-sm font-semibold">Model answer</summary><Markdown className="mt-2">{q.idealAnswer}</Markdown></details>}
            <label className="label" htmlFor={`self-${q.id}`}>How close was your answer? <strong>{selfScore}/10</strong></label>
            <input id={`self-${q.id}`} type="range" min={0} max={10} step={1} value={selfScore} onChange={(e) => setSelfScore(Number(e.target.value))} className="w-full accent-[var(--color-accent-600)]" />
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void run({ selfScore })}>Save self-assessment</button>
          </div>
        )}
      </article>

      {submitted && result.saved && <FeedbackPanel attempt={result.saved} notes={result.ev.notes} />}
      {teaching && <TeachingPanel topicCode={q.topicCode} level={level} question={q} onClose={() => setTeaching(false)} />}

      {onNavigate && (
        <nav aria-label="Question controls" className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={navBusy} onClick={() => onNavigate('next', { question: q, answer })}>{navBusy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="size-4" aria-hidden="true" />}{submitted ? 'Next question' : 'Skip'}</button>
          <button type="button" className="btn-secondary" disabled={navBusy} onClick={() => onNavigate('harder', { question: q, answer })}><ArrowUp className="size-4" aria-hidden="true" />Harder</button>
          <button type="button" className="btn-secondary" disabled={navBusy} onClick={() => onNavigate('easier', { question: q, answer })}><ArrowDown className="size-4" aria-hidden="true" />Easier</button>
          <button type="button" className="btn-secondary" disabled={navBusy || !aiConnected} title={aiConnected ? '' : 'Needs AI sign-in'} onClick={() => onNavigate('variation', { question: q, answer })}><Shuffle className="size-4" aria-hidden="true" />New variation</button>
          <button type="button" className="btn-secondary" disabled={navBusy || !aiConnected || !submitted} title={!aiConnected ? 'Needs AI sign-in' : !submitted ? 'Answer first' : ''} onClick={() => onNavigate('followup', { question: q, answer })}><Telescope className="size-4" aria-hidden="true" />Deeper follow-up</button>
        </nav>
      )}
    </div>
  )
}
