import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Loader2, Send } from 'lucide-react'
import { db, type MockRound, type MockRow } from '../../db/db'
import type { Attempt, LevelCode, Question, RoundType, TrackCode } from '../../domain/types'
import { LEVELS, levelNo } from '../../domain/types'
import { ROUND_EVIDENCE, ROUND_LABEL, TRACK_INFO } from '../../data/tracks'
import { useAiStatus } from '../../hooks/useData'
import { useLearner } from '../../hooks/useLearner'
import { pickQuestion } from '../../services/bank'
import { buildReport, CONVERSATIONAL, createMock, maxTurns, nextTurn, saveMock, scoreConversationalRound, shareLink, SINGLE_ROUNDS, type SharedReport } from '../../services/mock'
import { verdictFor } from '../../engine/scoring'
import { PageHeader } from '../../components/PageHeader'
import { SpeechButton } from '../../components/SpeechButton'
import { Timer } from '../../components/Timer'
import { AiRequired, EmptyState, ErrorState, LoadingBlock, Notice, Tabs, VerdictBadge } from '../../components/ui'
import { CodingRunner } from '../coding/CodingRunner'
import { ProjectRunner } from '../labs/ProjectRunner'
import { QuickTest } from '../roadmap/QuickTest'
import { ReportView } from './ReportView'

const appUrl = () => `${location.origin}${location.pathname}`

function toShared(m: MockRow): SharedReport {
  return {
    v: 1, track: m.track ? TRACK_INFO.find((t) => t.code === m.track)!.name : null, level: m.level,
    date: new Date(m.completedAt ?? Date.now()).toISOString().slice(0, 10), report: m.report!,
    rounds: m.rounds.map((r) => ({ label: ROUND_LABEL[r.roundType], score: r.score ?? null, verdict: r.verdict ?? null })),
  }
}

export function MockPage() {
  const ai = useAiStatus()
  const learner = useLearner()
  const mocks = useLiveQuery(() => db.mocks.orderBy('startedAt').reverse().toArray(), [])
  const [viewing, setViewing] = useState<string | null>(null)
  const active = mocks?.find((m) => m.status === 'IN_PROGRESS')
  const viewed = mocks?.find((m) => m.id === viewing)

  if (!mocks || learner.loading) return <><PageHeader title="Mock Interviews" /><LoadingBlock label="Loading" /></>
  if (active) return <><PageHeader title="Mock interview in progress" actions={<button type="button" className="btn-ghost" onClick={() => void saveMock({ ...active, status: 'ABANDONED', completedAt: Date.now() })}>Abandon</button>} /><MockRunner mock={active} onFinished={setViewing} /></>
  if (viewed?.report) return <><PageHeader title="Mock interview report" actions={<button type="button" className="btn-secondary" onClick={() => setViewing(null)}>Back</button>} /><ReportView data={toShared(viewed)} shareUrl={shareLink(viewed, appUrl())} /></>

  return (
    <>
      <PageHeader title="Mock Interviews" description="Full company loops or single rounds. One question at a time, interviewer follow-ups that probe depth, no feedback until the round ends — like the real thing." />
      {!ai.loading && !ai.connected && <div className="mb-4"><AiRequired what="The AI interviewer and round scorecards" /></div>}
      <StartForm defaultLevel={learner.level} defaultTrack={learner.track} disabled={!ai.connected} />
      <h2 className="mb-2 mt-8 text-sm font-semibold">Past mock interviews</h2>
      {mocks.filter((m) => m.status !== 'IN_PROGRESS').length === 0 ? <EmptyState title="No mock interviews yet" /> : (
        <ul className="space-y-2">
          {mocks.filter((m) => m.status !== 'IN_PROGRESS').map((m) => (
            <li key={m.id} className="card flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm"><strong>{m.track ? TRACK_INFO.find((t) => t.code === m.track)!.name : ROUND_LABEL[m.rounds[0]!.roundType]}</strong> · {m.level} · {new Date(m.startedAt).toLocaleDateString()}</span>
              <span className="flex items-center gap-2">
                {m.status === 'ABANDONED' ? <span className="badge bg-zinc-100 dark:bg-zinc-800">Abandoned</span> : m.report ? <><span className="tabular-nums">{m.report.overallScore}/10</span><VerdictBadge v={m.report.overallVerdict} /></> : null}
                {m.report && <button type="button" className="btn-secondary min-h-8 px-2.5 text-xs" onClick={() => setViewing(m.id)}>View report</button>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function StartForm({ defaultLevel, defaultTrack, disabled }: { defaultLevel: LevelCode; defaultTrack: TrackCode; disabled: boolean }) {
  const [mode, setMode] = useState<'loop' | 'single'>('loop')
  const [track, setTrack] = useState<TrackCode>(defaultTrack)
  const [round, setRound] = useState<RoundType>('CORE_JAVA')
  const [level, setLevel] = useState<LevelCode>(defaultLevel)
  const [project, setProject] = useState('')
  const needsProject = mode === 'single' ? round === 'PROJECT_DEEP_DIVE' : TRACK_INFO.find((t) => t.code === track)!.rounds.some((r) => r.roundType === 'PROJECT_DEEP_DIVE')
  return (
    <form className="card space-y-4" onSubmit={(e) => { e.preventDefault(); void createMock(mode === 'loop' ? { track, level, projectSummary: project || undefined } : { round, level, projectSummary: project || undefined }) }}>
      <Tabs label="Mock type" value={mode} onChange={setMode} items={[{ id: 'loop', label: 'Full company loop' }, { id: 'single', label: 'Single round' }]} />
      <div className="grid gap-3 sm:grid-cols-2">
        {mode === 'loop' ? (
          <div>
            <label className="label" htmlFor="m-track">Company track</label>
            <select id="m-track" className="input" value={track} onChange={(e) => setTrack(e.target.value as TrackCode)}>{TRACK_INFO.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select>
            <p className="mt-1 text-xs muted">{TRACK_INFO.find((t) => t.code === track)!.rounds.filter((r) => !r.minLevel || levelNo(r.minLevel) <= levelNo(level)).map((r) => `${ROUND_LABEL[r.roundType]} (${r.durationMinutes}m)`).join(' → ')}</p>
          </div>
        ) : (
          <div>
            <label className="label" htmlFor="m-round">Round</label>
            <select id="m-round" className="input" value={round} onChange={(e) => setRound(e.target.value as RoundType)}>{SINGLE_ROUNDS.map((r) => <option key={r} value={r}>{ROUND_LABEL[r]}</option>)}</select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="m-level">Interview level</label>
          <select id="m-level" className="input" value={level} onChange={(e) => setLevel(e.target.value as LevelCode)}>{LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}</select>
        </div>
      </div>
      {needsProject && (
        <div>
          <label className="label" htmlFor="m-project">Project / resume summary for the deep-dive</label>
          <textarea id="m-project" className="input min-h-28" value={project} onChange={(e) => setProject(e.target.value)} placeholder="What you built, architecture, scale numbers, your role, incidents…" />
        </div>
      )}
      <button type="submit" className="btn-primary" disabled={disabled || (needsProject && project.trim().length < 40)}>Start mock interview</button>
    </form>
  )
}

function MockRunner({ mock, onFinished }: { mock: MockRow; onFinished: (id: string) => void }) {
  const idx = mock.rounds.findIndex((r) => r.status !== 'COMPLETED' && r.status !== 'SKIPPED')
  const finishing = useRef(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (idx !== -1 || finishing.current) return
    finishing.current = true
    void buildReport(mock)
      .then(({ report }) => saveMock({ ...mock, report, status: 'COMPLETED', completedAt: Date.now() }))
      .then(() => onFinished(mock.id))
      .catch((e) => setError(String(e)))
  }, [idx, mock, onFinished])

  const updateRound = (r: MockRound) => saveMock({ ...mock, rounds: mock.rounds.map((x, i) => (i === idx ? r : x)) })

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap gap-2" aria-label="Rounds">
        {mock.rounds.map((r, i) => (
          <li key={i} aria-current={i === idx ? 'step' : undefined} className={`badge py-1 ${i === idx ? 'bg-accent-700 text-white' : r.status === 'COMPLETED' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-zinc-100 dark:bg-zinc-800'}`}>
            {i + 1}. {ROUND_LABEL[r.roundType]}{r.status === 'COMPLETED' ? ' ✓' : ''}
          </li>
        ))}
      </ol>
      {error && <ErrorState message={error} />}
      {idx === -1 ? <Notice>Writing your report…</Notice> : <RoundView key={idx} mock={mock} idx={idx} onUpdate={updateRound} />}
    </div>
  )
}

function RoundView({ mock, idx, onUpdate }: { mock: MockRow; idx: number; onUpdate: (r: MockRound) => Promise<unknown> }) {
  const round = mock.rounds[idx]!
  useEffect(() => { if (round.status === 'PENDING') void onUpdate({ ...round, status: 'IN_PROGRESS', startedAt: Date.now() }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (CONVERSATIONAL.includes(round.roundType)) return <ChatRound mock={mock} idx={idx} onUpdate={onUpdate} />
  return <CodeRound mock={mock} idx={idx} onUpdate={onUpdate} />
}

function ChatRound({ mock, idx, onUpdate }: { mock: MockRow; idx: number; onUpdate: (r: MockRound) => Promise<unknown> }) {
  const round = mock.rounds[idx]!
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const asked = useRef(false)
  const endRef = useRef<HTMLDivElement>(null)

  const end = async (r: MockRound) => {
    setBusy(true)
    try { await onUpdate(await scoreConversationalRound({ ...mock, rounds: mock.rounds.map((x, i) => (i === idx ? r : x)) }, idx)) } catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }
  const ask = async (r: MockRound) => {
    setBusy(true); setError('')
    try {
      const t = await nextTurn({ ...mock, rounds: mock.rounds.map((x, i) => (i === idx ? r : x)) }, idx)
      if (t.action === 'END_ROUND' || !t.question) { await end(r); return }
      await onUpdate({ ...r, turns: [...r.turns, { prompt: t.question, isFollowUp: t.action === 'FOLLOW_UP', askedAt: Date.now() }] })
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  useEffect(() => { if (!asked.current && round.turns.length === 0) { asked.current = true; void ask(round) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' }) }, [round.turns.length])

  const send = async () => {
    setBusy(true)
    const turns = round.turns.map((t, i) => (i === round.turns.length - 1 ? { ...t, answer: answer.trim() } : t))
    const updated = { ...round, turns }
    setAnswer('')
    await onUpdate(updated)
    await ask(updated)
  }
  const current = round.turns[round.turns.length - 1]
  const answeredCount = round.turns.filter((t) => t.answer !== undefined).length

  return (
    <section aria-label={`${ROUND_LABEL[round.roundType]} round`} className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{ROUND_LABEL[round.roundType]} <span className="text-sm font-normal muted">· question {Math.min(answeredCount + 1, maxTurns(round.durationMinutes))} of up to {maxTurns(round.durationMinutes)}</span></h2>
        <Timer minutes={round.durationMinutes} startedAt={round.startedAt ?? mock.startedAt} />
      </div>
      <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {round.turns.map((t, i) => (
          <div key={i} className="space-y-2">
            <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-zinc-100 p-3 text-sm dark:bg-zinc-800"><span className="mb-0.5 block text-xs font-semibold muted">Interviewer{t.isFollowUp ? ' · follow-up' : ''}</span>{t.prompt}</div>
            {t.answer !== undefined && <div className="ml-auto max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-accent-500/10 p-3 text-sm"><span className="mb-0.5 block text-xs font-semibold muted">You</span>{t.answer || '(no answer)'}</div>}
          </div>
        ))}
        {busy && <p className="flex items-center gap-2 text-sm muted"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Interviewer is thinking…</p>}
        <div ref={endRef} />
      </div>
      {error && <ErrorState message={error} onRetry={() => void ask(round)} />}
      {current && current.answer === undefined && !busy && (
        <div className="space-y-2">
          <label htmlFor="mock-answer" className="sr-only">Your answer</label>
          <textarea id="mock-answer" className="input min-h-32" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Answer out loud in your head, then type (or use Speak)…" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={!answer.trim()} onClick={() => void send()}><Send className="size-4" aria-hidden="true" />Send answer</button>
            <SpeechButton onText={(t) => setAnswer((a) => a + t)} />
            <button type="button" className="btn-ghost" onClick={() => void end({ ...round, turns: round.turns.map((t, i) => (i === round.turns.length - 1 ? { ...t, answer: answer.trim() || '(skipped)' } : t)) })}>End round</button>
          </div>
        </div>
      )}
    </section>
  )
}

function CodeRound({ mock, idx, onUpdate }: { mock: MockRow; idx: number; onUpdate: (r: MockRound) => Promise<unknown> }) {
  const round = mock.rounds[idx]!
  const [question, setQuestion] = useState<Question | null>(null)
  const [objectives, setObjectives] = useState<Question[] | null>(null)
  const [objectivePct, setObjectivePct] = useState<number | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    void (async () => {
      const type = round.roundType === 'MACHINE_CODING' ? 'MACHINE_CODING' : 'CODING'
      const lvl: LevelCode = round.roundType === 'ONLINE_TEST' ? 'L1' : mock.level
      const q = await pickQuestion({ types: [type], level: lvl, levelWindow: 3, difficulty: round.roundType === 'ONLINE_TEST' ? 1 : 3 })
      if (!q) { setMissing(true); return }
      setQuestion(q)
      if (round.roundType === 'ONLINE_TEST') {
        const subjects = ROUND_EVIDENCE.ONLINE_TEST
        const pool = (await db.questions.toArray()).filter((x) => (x.type === 'MCQ' || x.type === 'OUTPUT_PREDICTION') && subjects.includes(x.subjectCode) && levelNo(x.level) <= levelNo(mock.level))
        setObjectives(pool.sort(() => Math.random() - 0.5).slice(0, 8))
      }
    })()
  }, [round.roundType, mock.level])

  const complete = async (a: Attempt) => {
    const codeScore = a.score
    const score = round.roundType === 'ONLINE_TEST' && objectivePct != null ? Math.round((0.6 * (objectivePct / 10) + 0.4 * codeScore) * 10) / 10 : codeScore
    await onUpdate({
      ...round, status: 'COMPLETED', score, verdict: verdictFor(score, a.meetsLevelBar), evaluator: a.run ? (a.model ? 'RUNTIME+AI' : 'RUNTIME') : 'AI',
      strengths: a.feedback?.correctPoints.slice(0, 3) ?? [], weaknesses: [...(a.feedback?.missingConcepts ?? []), ...(a.feedback?.incorrectAssumptions ?? [])].slice(0, 3),
      summary: a.run ? `${a.run.passed}/${a.run.total} tests passed.${objectivePct != null ? ` Objective section ${objectivePct}%.` : ''}` : (a.feedback?.explanation.slice(0, 200) ?? ''),
      code: { questionId: a.questionId, files: a.files ?? [], passed: a.run?.passed, total: a.run?.total }, completedAt: Date.now(),
    })
  }

  if (missing) return <Notice tone="warn">No suitable problem in your bank for this round. Generate one in the Coding or Machine Coding lab first.</Notice>
  if (!question) return <LoadingBlock label="Preparing round" />
  if (round.roundType === 'ONLINE_TEST' && objectives && objectivePct == null) {
    return <QuickTest title="Online test — MCQ & output section" questions={objectives} minutes={Math.round(round.durationMinutes * 0.5)} level={mock.level} kind="MOCK" onComplete={(pct) => setObjectivePct(pct)} onCancel={() => setObjectivePct(0)} />
  }
  return (
    <div className="space-y-3">
      <Notice>{ROUND_LABEL[round.roundType]} round · {round.durationMinutes} minutes. Submit when you are done; feedback appears in the final report.</Notice>
      {question.type === 'CODING'
        ? <CodingRunner question={question} level={mock.level} sessionKind="MOCK" onSubmitted={(a) => void complete(a)} />
        : <ProjectRunner question={question} level={mock.level} sessionKind="MOCK" onSubmitted={(a) => void complete(a)} />}
    </div>
  )
}
