import { useEffect, useState } from 'react'
import { Eye, Lightbulb, Loader2, Play, Send } from 'lucide-react'
import type { Attempt, CodeRunSummary, CodingPayload, LevelCode, Question, SessionKind } from '../../domain/types'
import { codingFiles, summariseCodingRun } from '../../exec/harness'
import { getExecutor, RUN_LIMITS } from '../../exec/executor'
import { ensureRuntime, useRuntime } from '../../hooks/useRuntime'
import { evaluate, type Evaluation } from '../../services/evaluation'
import { recordAttempt } from '../../services/progress'
import { getHint } from '../../services/teaching'
import { CodeEditor } from '../../components/CodeEditor'
import { FeedbackPanel, RunResults } from '../../components/FeedbackPanel'
import { Markdown } from '../../components/Markdown'
import { RuntimeStatus } from '../../components/RuntimeStatus'
import { TeachingPanel } from '../../components/TeachingPanel'
import { elapsedSec } from '../../components/Timer'
import { ErrorState, QuestionBadges } from '../../components/ui'

const draftKey = (id: string) => `arena.draft.${id}`

export function CodingRunner({ question: q, level, sessionKind, onSubmitted }: { question: Question; level: LevelCode; sessionKind: SessionKind; onSubmitted?: (a: Attempt) => void }) {
  const p = q.payload as CodingPayload
  const [startedAt] = useState(() => Date.now())
  const [code, setCode] = useState(() => { try { return localStorage.getItem(draftKey(q.id)) ?? p.starterCode } catch { return p.starterCode } })
  const [runResult, setRunResult] = useState<CodeRunSummary | null>(null)
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null)
  const [hints, setHints] = useState<string[]>([])
  const [revealed, setRevealed] = useState(false)
  const [result, setResult] = useState<{ ev: Evaluation; saved: Attempt | null } | null>(null)
  const [error, setError] = useState('')
  const [teach, setTeach] = useState(false)
  const rt = useRuntime()

  useEffect(() => { void ensureRuntime() }, [])
  useEffect(() => { try { localStorage.setItem(draftKey(q.id), code) } catch { /* ignore */ } }, [code, q.id])

  const runVisible = async () => {
    setBusy('run'); setError('')
    const visible: CodingPayload = { ...p, tests: p.tests.filter((t) => !t.hidden) }
    const r = await getExecutor().run({ files: codingFiles(visible, code), mainClass: 'Main', timeoutMs: RUN_LIMITS.dsaMs })
    if (r.status === 'UNAVAILABLE') setError('The Java runtime is not available in this browser. Submit to get an AI review instead.')
    else setRunResult(summariseCodingRun(visible, r))
    setBusy(null)
  }

  const submit = async (selfScore?: number) => {
    setBusy('submit'); setError('')
    try {
      const ev = await evaluate(q, { files: [{ path: 'Solution.java', content: code }], hintsUsed: hints.length, revealed, timeSpentSec: elapsedSec(startedAt), sessionKind, level, selfScore })
      if (ev.needsSelfScore) { setResult({ ev, saved: null }); return }
      const { attempt } = await recordAttempt(ev.attempt)
      setResult({ ev, saved: attempt })
      onSubmitted?.(attempt)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(null) }
  }

  const submitted = !!result?.saved
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <article className="card min-w-0 space-y-3">
          <QuestionBadges q={q} />
          <h2 className="text-lg font-semibold">{q.title}</h2>
          <Markdown>{q.body}</Markdown>
          <p className="font-mono text-xs muted">{p.signature}</p>
          {p.constraints.length > 0 && <div><h3 className="text-sm font-semibold">Constraints</h3><ul className="list-disc pl-5 text-sm">{p.constraints.map((c) => <li key={c}>{c}</li>)}</ul></div>}
          {p.examples.map((e, i) => (
            <div key={i} className="rounded-lg bg-zinc-100 p-2.5 font-mono text-xs dark:bg-zinc-800">
              <div><strong>Input:</strong> {e.input}</div><div><strong>Output:</strong> {e.output}</div>{e.explanation && <div className="mt-1 font-sans muted">{e.explanation}</div>}
            </div>
          ))}
          <p className="text-xs muted">{p.tests.filter((t) => !t.hidden).length} visible + {p.tests.filter((t) => t.hidden).length} hidden tests · pattern hidden until you finish</p>
          {hints.map((h, i) => <p key={i} className="rounded-lg bg-amber-500/10 p-2.5 text-sm"><strong>Hint {i + 1}:</strong> {h}</p>)}
          {revealed && q.idealAnswer && <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"><p className="mb-1 text-xs font-semibold uppercase muted">Reference solution (assisted)</p><Markdown>{q.idealAnswer}</Markdown></div>}
        </article>
        <div className="min-w-0 space-y-2">
          <CodeEditor label="Solution.java" value={code} onChange={setCode} height={440} readOnly={submitted} />
          <RuntimeStatus />
          {!submitted && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary" disabled={!!busy || rt.status !== 'ready'} onClick={() => void runVisible()}>{busy === 'run' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}Run examples</button>
              <button type="button" className="btn-primary" disabled={!!busy || rt.status === 'loading'} onClick={() => void submit()}>{busy === 'submit' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}Submit</button>
              <button type="button" className="btn-ghost" disabled={hints.length >= 3} onClick={() => void getHint(q, hints.length + 1, code).then((h) => setHints((x) => [...x, h.text]))}><Lightbulb className="size-4" aria-hidden="true" />Hint {hints.length}/3</button>
              <button type="button" className="btn-ghost" disabled={revealed} onClick={() => setRevealed(true)}><Eye className="size-4" aria-hidden="true" />Reveal solution</button>
              <button type="button" className="btn-ghost" onClick={() => { setCode(p.starterCode) }}>Reset</button>
            </div>
          )}
          {error && <ErrorState message={error} />}
          {runResult && !submitted && <div className="card"><h3 className="mb-2 text-sm font-semibold">Example run: {runResult.passed}/{runResult.total} passed</h3><RunResults run={runResult} /></div>}
          {result?.ev.needsSelfScore && (
            <div className="card space-y-2">
              <p className="text-sm">{result.ev.notes.join(' ')}</p>
              <p className="text-sm">Compare with the reference solution, then rate your solution:</p>
              <div className="flex flex-wrap gap-2">{[0, 3, 5, 7, 10].map((s) => <button key={s} type="button" className="btn-secondary" onClick={() => { setRevealed(true); void submit(s) }}>{s}/10</button>)}</div>
            </div>
          )}
        </div>
      </div>
      {result?.saved && <FeedbackPanel attempt={result.saved} notes={result.ev.notes} />}
      {result?.saved && result.saved.score < 6 && !teach && <button type="button" className="btn-secondary" onClick={() => setTeach(true)}>Explain the pattern ({p.pattern})</button>}
      {teach && <TeachingPanel topicCode={q.topicCode} level={level} question={q} onClose={() => setTeach(false)} />}
    </div>
  )
}
