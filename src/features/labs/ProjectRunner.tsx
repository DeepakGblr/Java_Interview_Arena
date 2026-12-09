import { useEffect, useState } from 'react'
import { Loader2, Play, Send } from 'lucide-react'
import type { Attempt, LevelCode, Question, SessionKind } from '../../domain/types'
import type { SourceFile } from '../../exec/types'
import { getExecutor, RUN_LIMITS } from '../../exec/executor'
import { mainClassOf } from '../../exec/harness'
import { ensureRuntime, useRuntime } from '../../hooks/useRuntime'
import { evaluate, type Evaluation } from '../../services/evaluation'
import { recordAttempt } from '../../services/progress'
import { MultiFileEditor } from '../../components/MultiFileEditor'
import { FeedbackPanel } from '../../components/FeedbackPanel'
import { Markdown } from '../../components/Markdown'
import { RuntimeStatus } from '../../components/RuntimeStatus'
import { Timer, elapsedSec } from '../../components/Timer'
import { ErrorState, Notice, QuestionBadges } from '../../components/ui'

const draftKey = (id: string) => `arena.files.${id}`

/** Multi-file lab runner: machine coding (compile + demo in browser, AI design review) and Spring labs (AI review). */
export function ProjectRunner({ question: q, level, sessionKind, onSubmitted, timed = true }: { question: Question; level: LevelCode; sessionKind: SessionKind; onSubmitted?: (a: Attempt) => void; timed?: boolean }) {
  const isMachine = q.payload.kind === 'MACHINE_CODING'
  const initial: SourceFile[] = q.payload.kind === 'MACHINE_CODING' ? q.payload.starterFiles : q.payload.kind === 'SPRING_LAB' ? q.payload.files : []
  const [startedAt] = useState(() => Date.now())
  const [files, setFiles] = useState<SourceFile[]>(() => { try { const s = localStorage.getItem(draftKey(q.id)); return s ? (JSON.parse(s) as SourceFile[]) : initial } catch { return initial } })
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null)
  const [output, setOutput] = useState<{ ok: boolean; text: string } | null>(null)
  const [result, setResult] = useState<{ ev: Evaluation; saved: Attempt | null } | null>(null)
  const [error, setError] = useState('')
  const rt = useRuntime()

  useEffect(() => { if (isMachine) void ensureRuntime() }, [isMachine])
  useEffect(() => { try { localStorage.setItem(draftKey(q.id), JSON.stringify(files)) } catch { /* ignore */ } }, [files, q.id])

  const runDemo = async () => {
    setBusy('run')
    const demo = q.payload.kind === 'MACHINE_CODING' ? q.payload.demoMainClass : undefined
    const main = files.find((f) => demo && mainClassOf(f) === demo) ?? files.find((f) => /static\s+void\s+main\s*\(/.test(f.content))
    const r = await getExecutor().run({ files: files.filter((f) => f.path.endsWith('.java')), mainClass: main ? mainClassOf(main) : null, timeoutMs: RUN_LIMITS.machineCodingMs })
    setOutput({ ok: r.status === 'OK', text: r.status === 'COMPILE_ERROR' ? r.compileOutput : r.status === 'TIMEOUT' ? 'Stopped: time limit exceeded.' : r.status === 'UNAVAILABLE' ? (r.detail ?? 'Runtime unavailable') : r.stdout || '(no output)' })
    setBusy(null)
  }
  const submit = async (selfScore?: number) => {
    setBusy('submit'); setError('')
    try {
      const ev = await evaluate(q, { files, hintsUsed: 0, revealed: selfScore != null, timeSpentSec: elapsedSec(startedAt), sessionKind, level, selfScore })
      if (ev.needsSelfScore) { setResult({ ev, saved: null }); return }
      const { attempt } = await recordAttempt(ev.attempt)
      setResult({ ev, saved: attempt }); onSubmitted?.(attempt)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(null) }
  }

  const submitted = !!result?.saved
  return (
    <div className="space-y-4">
      <article className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><QuestionBadges q={q} />{timed && q.payload.kind === 'MACHINE_CODING' && !submitted && <Timer minutes={q.payload.durationMinutes} startedAt={startedAt} />}</div>
        <h2 className="text-lg font-semibold">{q.title}</h2>
        <Markdown>{q.body}</Markdown>
        {q.payload.kind === 'MACHINE_CODING' && <div><h3 className="text-sm font-semibold">Requirements</h3><ul className="list-disc space-y-0.5 pl-5 text-sm">{q.payload.requirements.map((r) => <li key={r}>{r}</li>)}</ul></div>}
        {q.payload.kind === 'SPRING_LAB' && (
          <>
            <p className="text-sm"><strong>Task:</strong> {q.payload.task}</p>
            <div><h3 className="text-sm font-semibold">Tests that must pass after your fix</h3><ul className="list-disc pl-5 font-mono text-xs">{q.payload.failingTests.map((t) => <li key={t}>{t}</li>)}</ul></div>
            <Notice tone="warn">Spring Boot can't run in a browser, so this lab is <strong>graded by AI review</strong> against the tests above (not executed).</Notice>
          </>
        )}
      </article>
      <MultiFileEditor files={files} onChange={setFiles} readOnly={submitted} allowAdd={isMachine} />
      {isMachine && <RuntimeStatus />}
      {!submitted && !result?.ev.needsSelfScore && (
        <div className="flex flex-wrap gap-2">
          {isMachine && <button type="button" className="btn-secondary" disabled={!!busy || rt.status !== 'ready'} onClick={() => void runDemo()}>{busy === 'run' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}Compile &amp; run demo</button>}
          <button type="button" className="btn-primary" disabled={!!busy} onClick={() => void submit()}>{busy === 'submit' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}Submit for review</button>
          <button type="button" className="btn-ghost" onClick={() => setFiles(initial)}>Reset files</button>
        </div>
      )}
      {output && <pre className={`max-h-64 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs ${output.ok ? 'text-zinc-100' : 'text-red-300'}`} aria-label="Program output">{output.text}</pre>}
      {error && <ErrorState message={error} />}
      {result?.ev.needsSelfScore && (
        <div className="card space-y-2">
          <p className="text-sm">{result.ev.notes.join(' ')}</p>
          {q.idealAnswer && <details open><summary className="cursor-pointer text-sm font-semibold">What a strong solution contains</summary><Markdown className="mt-2">{q.idealAnswer}</Markdown></details>}
          <div className="flex flex-wrap gap-2">{[0, 3, 5, 7, 10].map((s) => <button key={s} type="button" className="btn-secondary" onClick={() => void submit(s)}>{s}/10</button>)}</div>
        </div>
      )}
      {result?.saved && <FeedbackPanel attempt={result.saved} notes={result.ev.notes} />}
    </div>
  )
}
