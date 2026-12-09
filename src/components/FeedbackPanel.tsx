import { Link } from 'react-router'
import { CheckCircle2, CircleAlert, XCircle } from 'lucide-react'
import type { Attempt, CodeRunSummary } from '../domain/types'
import { topicByCode } from '../data/syllabus'
import { Markdown } from './Markdown'
import { AiBadge, ScoreRing, VerdictBadge } from './ui'

const RUBRIC: [keyof NonNullable<Attempt['feedback']>['rubricBreakdown'], string][] = [
  ['conceptual', 'Conceptual'], ['accuracy', 'Accuracy'], ['depth', 'Depth'], ['practical', 'Practical'], ['edgeCases', 'Edge cases'], ['communication', 'Communication'],
]
const EVALUATOR_LABEL: Record<Attempt['evaluator'], string> = {
  DETERMINISTIC: 'Auto-checked', RUNTIME: 'Tests executed in your browser', AI: 'AI-graded', 'RUNTIME+AI': 'Tests executed + AI review',
  AI_NOT_EXECUTED: 'AI-graded — not executed', SELF: 'Self-assessed',
}

function List({ title, items, icon }: { title: string; items: string[]; icon: React.ReactNode }) {
  if (!items.length) return null
  return (
    <div>
      <h4 className="mb-1 flex items-center gap-1.5 text-sm font-semibold">{icon}{title}</h4>
      <ul className="space-y-1 pl-5 text-sm [list-style:disc]">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  )
}

export function RunResults({ run }: { run: CodeRunSummary }) {
  return (
    <div className="space-y-2">
      {!run.compiled && run.compileOutput && <pre className="max-h-48 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs text-red-300">{run.compileOutput}</pre>}
      {run.cases.length > 0 && (
        <ul className="grid gap-1.5 sm:grid-cols-2" aria-label="Test results">
          {run.cases.map((c) => (
            <li key={c.index} className="rounded-lg border border-zinc-200 p-2 text-xs dark:border-zinc-800">
              <span className="flex items-center gap-1.5 font-medium">
                {c.status === 'PASS' ? <CheckCircle2 className="size-3.5 text-emerald-500" aria-hidden="true" /> : <XCircle className="size-3.5 text-red-500" aria-hidden="true" />}
                Test {c.index + 1}{c.hidden ? ' (hidden)' : ''}: {c.status}
              </span>
              {!c.hidden && c.status !== 'PASS' && <span className="mt-1 block break-all font-mono muted">got {c.actual || '—'}{c.expected ? ` · expected ${c.expected}` : ''}</span>}
            </li>
          ))}
        </ul>
      )}
      {run.stdout && <details><summary className="cursor-pointer text-xs muted">Program output</summary><pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs text-zinc-100">{run.stdout}</pre></details>}
    </div>
  )
}

export function FeedbackPanel({ attempt, notes }: { attempt: Attempt | Omit<Attempt, 'id'>; notes: string[] }) {
  const f = attempt.feedback
  return (
    <section aria-label="Feedback" className="card space-y-4" aria-live="polite">
      <div className="flex flex-wrap items-center gap-4">
        <ScoreRing score={attempt.score} />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <VerdictBadge v={attempt.verdict} />
            <span className={`badge ${attempt.meetsLevelBar ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'}`}>
              {attempt.meetsLevelBar ? `Meets ${attempt.level} bar` : `Below ${attempt.level} bar`}
            </span>
            <span className="badge bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">{EVALUATOR_LABEL[attempt.evaluator]}</span>
            <AiBadge model={attempt.model} />
          </div>
          {attempt.hintsUsed > 0 && <p className="text-xs muted">−{attempt.hintsUsed} for {attempt.hintsUsed} hint{attempt.hintsUsed > 1 ? 's' : ''}{attempt.revealed ? ' · solution revealed (assisted)' : ''}</p>}
        </div>
      </div>
      {notes.length > 0 && <ul className="space-y-1 text-xs muted">{notes.map((n) => <li key={n}>• {n}</li>)}</ul>}
      {attempt.run && <RunResults run={attempt.run} />}
      {f && (attempt.evaluator === 'AI' || attempt.evaluator === 'RUNTIME+AI' || attempt.evaluator === 'AI_NOT_EXECUTED') && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
          {RUBRIC.map(([k, label]) => (
            <div key={k}>
              <div className="flex justify-between text-xs"><span>{label}</span><span className="tabular-nums muted">{f.rubricBreakdown[k]}</span></div>
              <div className="mt-0.5 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800"><div className="h-1.5 rounded-full bg-accent-500" style={{ width: `${f.rubricBreakdown[k] * 10}%` }} /></div>
            </div>
          ))}
        </div>
      )}
      {f && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <List title="What you got right" items={f.correctPoints} icon={<CheckCircle2 className="size-4 text-emerald-500" aria-hidden="true" />} />
            <List title="Missing concepts" items={f.missingConcepts} icon={<CircleAlert className="size-4 text-amber-500" aria-hidden="true" />} />
          </div>
          <List title="Incorrect assumptions" items={f.incorrectAssumptions} icon={<XCircle className="size-4 text-red-500" aria-hidden="true" />} />
          {f.explanation && <div><h4 className="mb-1 text-sm font-semibold">Explanation</h4><Markdown>{f.explanation}</Markdown></div>}
          {f.idealAnswer && <details className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"><summary className="cursor-pointer text-sm font-semibold">Model answer</summary><Markdown className="mt-2">{f.idealAnswer}</Markdown></details>}
          {f.realWorldExample && <div><h4 className="mb-1 text-sm font-semibold">Real-world example</h4><Markdown>{f.realWorldExample}</Markdown></div>}
          <List title="Follow-up questions an interviewer would ask" items={f.followUpQuestions} icon={null} />
          {f.revisionTopics.length > 0 && (
            <div>
              <h4 className="mb-1 text-sm font-semibold">Revise</h4>
              <ul className="flex flex-wrap gap-2">
                {f.revisionTopics.map((r) => (
                  <li key={r.topicId + r.reason}>
                    <Link to={`/practice?topic=${encodeURIComponent(r.topicId)}`} className="badge border border-zinc-300 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800" title={r.reason}>
                      {topicByCode(r.topicId)?.name ?? r.topicId}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
