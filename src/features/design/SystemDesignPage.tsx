import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Loader2, Send } from 'lucide-react'
import type { Attempt, LevelCode, Question, SessionKind } from '../../domain/types'
import { ai } from '../../ai/provider'
import { useTheme } from '../../app/theme'
import { useAiStatus } from '../../hooks/useData'
import { useLearner } from '../../hooks/useLearner'
import { getQuestion } from '../../services/bank'
import { evaluate, type Evaluation } from '../../services/evaluation'
import { recordAttempt } from '../../services/progress'
import { PageHeader } from '../../components/PageHeader'
import { Markdown } from '../../components/Markdown'
import { MermaidPreview } from '../../components/Mermaid'
import { FeedbackPanel } from '../../components/FeedbackPanel'
import { SpeechButton } from '../../components/SpeechButton'
import { Timer, elapsedSec } from '../../components/Timer'
import { ErrorState, Notice, QuestionBadges } from '../../components/ui'
import { LabList } from '../labs/LabList'

const STARTER_DIAGRAM = `flowchart LR
  Client --> LB[Load balancer]
  LB --> API[API service]
  API --> Cache[(Redis)]
  API --> DB[(PostgreSQL)]
  API --> Q[[Kafka]]`

export function DesignRunner({ question: q, level, sessionKind, onSubmitted, minutes = 45 }: { question: Question; level: LevelCode; sessionKind: SessionKind; onSubmitted?: (a: Attempt) => void; minutes?: number }) {
  const { resolved } = useTheme()
  const aiStatus = useAiStatus()
  const [startedAt] = useState(() => Date.now())
  const [design, setDesign] = useState('## Requirements & estimates\n\n## High-level design\n\n## Data model\n\n## Deep dives (bottlenecks, consistency, failures)\n\n## Trade-offs\n')
  const [diagram, setDiagram] = useState(STARTER_DIAGRAM)
  const [followUps, setFollowUps] = useState<{ q: string; a: string }[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ ev: Evaluation; saved: Attempt | null } | null>(null)

  const full = () => `${design}\n\n### Diagram (Mermaid)\n\`\`\`mermaid\n${diagram}\n\`\`\`${followUps ? `\n\n### Interviewer follow-ups\n${followUps.map((f, i) => `Q${i + 1}: ${f.q}\nA${i + 1}: ${f.a || '(no answer)'}`).join('\n\n')}` : ''}`

  const askFollowUps = async () => {
    setBusy(true); setError('')
    try {
      const r = await ai.designFollowUps(q, level, full())
      setFollowUps(r.data.followUps.map((x) => ({ q: x, a: '' })))
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const finish = async (selfScore?: number) => {
    setBusy(true); setError('')
    try {
      const ev = await evaluate(q, { answer: full(), hintsUsed: 0, revealed: selfScore != null, timeSpentSec: elapsedSec(startedAt), sessionKind, level, selfScore })
      if (ev.needsSelfScore) { setResult({ ev, saved: null }); return }
      const { attempt } = await recordAttempt(ev.attempt)
      setResult({ ev, saved: attempt }); onSubmitted?.(attempt)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const submitted = !!result?.saved

  return (
    <div className="space-y-4">
      <article className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><QuestionBadges q={q} />{!submitted && <Timer minutes={minutes} startedAt={startedAt} />}</div>
        <h2 className="text-lg font-semibold">{q.title}</h2>
        <Markdown>{q.body}</Markdown>
        {q.payload.kind === 'SYSTEM_DESIGN' && (
          <>
            <ul className="list-disc space-y-0.5 pl-5 text-sm">{q.payload.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
            {q.payload.scale && <p className="text-sm"><strong>Scale:</strong> {q.payload.scale}</p>}
          </>
        )}
      </article>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card min-w-0 space-y-2">
          <div className="flex items-center justify-between"><label htmlFor="design-text" className="label mb-0">Your design (Markdown)</label>{!submitted && <SpeechButton onText={(t) => setDesign((d) => d + t)} />}</div>
          <textarea id="design-text" className="input min-h-96 font-mono text-xs" value={design} onChange={(e) => setDesign(e.target.value)} readOnly={submitted} />
        </div>
        <div className="card min-w-0 space-y-2">
          <label htmlFor="design-diagram" className="label mb-0">Diagram (Mermaid)</label>
          <textarea id="design-diagram" className="input min-h-40 font-mono text-xs" value={diagram} onChange={(e) => setDiagram(e.target.value)} readOnly={submitted} />
          <div className="rounded-lg border border-zinc-200 p-2 dark:border-zinc-800"><MermaidPreview code={diagram} dark={resolved === 'dark'} /></div>
        </div>
      </div>
      {followUps && (
        <section aria-label="Interviewer follow-ups" className="card space-y-3">
          <h3 className="font-semibold">Interviewer follow-ups</h3>
          {followUps.map((f, i) => (
            <div key={i}>
              <label htmlFor={`fu-${i}`} className="label">{f.q}</label>
              <textarea id={`fu-${i}`} className="input min-h-24" value={f.a} readOnly={submitted} onChange={(e) => setFollowUps((x) => x!.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)))} />
            </div>
          ))}
        </section>
      )}
      {error && <ErrorState message={error} />}
      {!submitted && !result?.ev.needsSelfScore && (
        <div className="flex flex-wrap gap-2">
          {!followUps && aiStatus.connected && <button type="button" className="btn-primary" disabled={busy} onClick={() => void askFollowUps()}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}Submit design → follow-ups</button>}
          {(followUps || !aiStatus.connected) && <button type="button" className="btn-primary" disabled={busy} onClick={() => void finish()}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}Finish &amp; score</button>}
        </div>
      )}
      {result?.ev.needsSelfScore && (
        <div className="card space-y-2">
          <Notice tone="warn">{result.ev.notes.join(' ')}</Notice>
          {q.idealAnswer && <Markdown>{q.idealAnswer}</Markdown>}
          <div className="flex flex-wrap gap-2">{[0, 3, 5, 7, 10].map((s) => <button key={s} type="button" className="btn-secondary" onClick={() => void finish(s)}>{s}/10</button>)}</div>
        </div>
      )}
      {result?.saved && <FeedbackPanel attempt={result.saved} notes={result.ev.notes} />}
    </div>
  )
}

export function SystemDesignPage() {
  const [params, setParams] = useSearchParams()
  const learner = useLearner()
  const [q, setQ] = useState<Question | null>(null)
  useEffect(() => { const id = params.get('q'); if (id) void getQuestion(id).then((x) => setQ(x ?? null)) }, [params])
  return (
    <>
      <PageHeader title="System Design" description="Write your HLD with a Mermaid diagram, answer the interviewer's follow-ups, then get scored on requirements, scale, data model, trade-offs and failure handling."
        actions={q ? <button type="button" className="btn-secondary" onClick={() => { setQ(null); setParams({}) }}>All prompts</button> : undefined} />
      {q ? <DesignRunner key={q.id} question={q} level={learner.level} sessionKind="LAB" /> : <LabList type="SYSTEM_DESIGN" topicFilter={(c) => c.startsWith('SYSTEM_DESIGN.') || c.startsWith('MICROSERVICES.') || c.startsWith('KAFKA_MESSAGING.')} generateLabel="Generate a new design prompt on" onSelect={(x) => { setQ(x); setParams({ q: x.id }) }} />}
    </>
  )
}
