import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { db, newId } from '../../db/db'
import type { LevelCode, Profile, Question, TrackCode } from '../../domain/types'
import { LEVELS, levelNo } from '../../domain/types'
import { LEVEL_INFO, levelForYoe } from '../../data/levels'
import { TRACK_INFO, ROUND_EVIDENCE, roundsFor } from '../../data/tracks'
import { useProfile } from '../../hooks/useData'
import { assignLevel, DIAGNOSTIC, nextDiagnosticLevel, perLevelSummary, type DiagAnswer } from '../../engine/diagnostic'
import { evaluate } from '../../services/evaluation'
import { recordAttempt } from '../../services/progress'
import { regenerateRoadmap } from '../../services/roadmapService'
import { PageHeader } from '../../components/PageHeader'
import { Markdown } from '../../components/Markdown'
import { Timer, elapsedSec } from '../../components/Timer'
import { Notice, QuestionBadges } from '../../components/ui'
import { McqOptions, OutputInput } from '../practice/inputs'

type Step = 'profile' | 'diagnostic' | 'result'

export function OnboardingPage() {
  const existing = useProfile()
  const [step, setStep] = useState<Step>('profile')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [result, setResult] = useState<{ level: LevelCode; answers: DiagAnswer[] } | null>(null)

  if (existing === undefined) return null
  return (
    <>
      <PageHeader title="Onboarding" description="Tell us your goal, then take a 20–25 minute adaptive diagnostic. You can retake it any time." />
      <ol className="mb-6 flex gap-2 text-xs" aria-label="Progress">
        {(['profile', 'diagnostic', 'result'] as Step[]).map((s, i) => (
          <li key={s} aria-current={step === s ? 'step' : undefined} className={`flex-1 rounded-full px-3 py-1.5 text-center font-medium ${step === s ? 'bg-accent-700 text-white' : 'bg-zinc-100 dark:bg-zinc-800'}`}>{i + 1}. {s === 'profile' ? 'Your goal' : s === 'diagnostic' ? 'Diagnostic' : 'Your level'}</li>
        ))}
      </ol>
      {step === 'profile' && <ProfileForm initial={existing ?? null} onDone={(p, skip) => { setProfile(p); if (skip) { void finish(p, levelForYoe(p.yearsOfExperience), [], true).then(() => { setResult({ level: levelForYoe(p.yearsOfExperience), answers: [] }); setStep('result') }) } else setStep('diagnostic') }} />}
      {step === 'diagnostic' && profile && <Diagnostic profile={profile} onDone={async (level, answers) => { await finish(profile, level, answers, false); setResult({ level, answers }); setStep('result') }} />}
      {step === 'result' && result && <Result level={result.level} answers={result.answers} />}
    </>
  )
}

async function finish(p: Profile, level: LevelCode, answers: DiagAnswer[], skipped: boolean) {
  const updated: Profile = { ...p, currentLevel: level, onboardingCompleted: true }
  await db.profile.put(updated)
  const correct = answers.filter((a) => a.correct).length
  await db.assessments.put({
    id: newId(), kind: 'DIAGNOSTIC', level, scorePct: answers.length ? Math.round((correct / answers.length) * 100) : undefined, passed: true,
    result: { assignedLevel: level, perLevel: perLevelSummary(answers), notes: skipped ? 'Skipped; level from years of experience' : undefined },
    startedAt: Date.now(), completedAt: Date.now(),
  })
  await regenerateRoadmap(updated)
}

function ProfileForm({ initial, onDone }: { initial: Profile | null; onDone: (p: Profile, skipDiagnostic: boolean) => void }) {
  const [name, setName] = useState(initial?.displayName ?? '')
  const [yoe, setYoe] = useState(initial?.yearsOfExperience ?? 3)
  const [role, setRole] = useState(initial?.targetRole ?? 'Java Backend Engineer')
  const [track, setTrack] = useState<TrackCode>(initial?.targetTrack ?? 'PRODUCT')
  const [target, setTarget] = useState<LevelCode>(initial?.targetLevel ?? levelForYoe(Math.min(7, (initial?.yearsOfExperience ?? 3) + 1)))
  const [date, setDate] = useState(initial?.interviewDate ?? '')
  const [error, setError] = useState('')
  const submit = async (skip: boolean) => {
    if (!name.trim()) { setError('Please enter your name.'); return }
    if (date && new Date(date) < new Date(new Date().toDateString())) { setError('Interview date must be today or later.'); return }
    const p: Profile = { id: 'me', displayName: name.trim(), yearsOfExperience: yoe, targetRole: role.trim() || 'Java Backend Engineer', targetTrack: track, targetLevel: target, interviewDate: date || undefined, currentLevel: initial?.currentLevel, onboardingCompleted: initial?.onboardingCompleted ?? false, createdAt: initial?.createdAt ?? Date.now() }
    await db.profile.put(p)
    onDone(p, skip)
  }
  return (
    <form className="card max-w-2xl space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(false) }} noValidate>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="ob-name">Name</label><input id="ob-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" required /></div>
        <div><label className="label" htmlFor="ob-yoe">Years of experience</label><input id="ob-yoe" type="number" min={0} max={30} className="input" value={yoe} onChange={(e) => setYoe(Math.max(0, Math.min(30, Number(e.target.value))))} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="ob-role">Target role</label><input id="ob-role" className="input" value={role} onChange={(e) => setRole(e.target.value)} /></div>
        <div>
          <label className="label" htmlFor="ob-track">Target company type</label>
          <select id="ob-track" className="input" value={track} onChange={(e) => setTrack(e.target.value as TrackCode)}>
            {TRACK_INFO.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ob-target">Target level</label>
          <select id="ob-target" className="input" value={target} onChange={(e) => setTarget(e.target.value as LevelCode)}>
            {LEVEL_INFO.map((l) => <option key={l.code} value={l.code}>{l.code} — {l.title} ({l.yoe} YOE)</option>)}
          </select>
        </div>
        <div><label className="label" htmlFor="ob-date">Interview date (optional)</label><input id="ob-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      </div>
      <p className="text-xs muted">{TRACK_INFO.find((t) => t.code === track)!.description}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary">Start the diagnostic</button>
        <button type="button" className="btn-ghost" onClick={() => void submit(true)}>Skip — use my YOE level ({levelForYoe(yoe)})</button>
      </div>
    </form>
  )
}

function Diagnostic({ profile, onDone }: { profile: Profile; onDone: (level: LevelCode, answers: DiagAnswer[]) => Promise<void> }) {
  const start = useMemo(() => levelForYoe(profile.yearsOfExperience), [profile])
  const [startedAt] = useState(() => Date.now())
  const [level, setLevel] = useState<LevelCode>(start)
  const [answers, setAnswers] = useState<DiagAnswer[]>([])
  const [q, setQ] = useState<Question | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [output, setOutput] = useState('')
  const [qStarted, setQStarted] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [noMore, setNoMore] = useState(false)

  const subjects = useMemo(() => [...new Set(roundsFor(profile.targetTrack, profile.targetLevel).flatMap((r) => ROUND_EVIDENCE[r.roundType]).map((e) => e.split('.')[0]!))], [profile])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const asked = new Set(answers.map((a) => a.questionId))
      const all = (await db.questions.where('source').equals('SEED').toArray()).filter((x) => (x.type === 'MCQ' || x.type === 'OUTPUT_PREDICTION') && !asked.has(x.id))
      const subject = subjects[answers.length % Math.max(1, subjects.length)]
      const byDistance = (x: Question) => Math.abs(levelNo(x.level) - levelNo(level)) * 10 + (x.subjectCode === subject ? 0 : 3) + Math.random()
      const next = [...all].sort((a, b) => byDistance(a) - byDistance(b))[0] ?? null
      if (!cancelled) { setQ(next); setSelected([]); setOutput(''); setQStarted(Date.now()); if (!next) setNoMore(true) }
    })()
    return () => { cancelled = true }
  }, [answers, level, subjects])

  const done = answers.length >= DIAGNOSTIC.questions || noMore
  useEffect(() => { if (done) void onDone(assignLevel(answers, start), answers) }, [done]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!q) return
    setBusy(true)
    const ev = await evaluate(q, { selected, answer: output, hintsUsed: 0, revealed: false, timeSpentSec: elapsedSec(qStarted), sessionKind: 'DIAGNOSTIC', level: q.level })
    await recordAttempt(ev.attempt)
    const correct = ev.attempt.score >= 10
    setQ(null)
    setAnswers((a) => [...a, { questionId: q.id, level: q.level, correct, subjectCode: q.subjectCode }])
    setLevel((l) => nextDiagnosticLevel(l, correct))
    setBusy(false)
  }

  if (done) return <Notice>Calculating your level…</Notice>
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">Question <strong>{answers.length + 1}</strong> of {DIAGNOSTIC.questions} · adapting around <strong>{level}</strong></p>
        <Timer minutes={DIAGNOSTIC.minutes} startedAt={startedAt} onExpire={() => void onDone(assignLevel(answers, start), answers)} />
      </div>
      <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800"><div className="h-1.5 rounded-full bg-accent-500 transition-all" style={{ width: `${(answers.length / DIAGNOSTIC.questions) * 100}%` }} /></div>
      {q && (
        <div className="card space-y-3">
          <QuestionBadges q={q} />
          <h2 className="font-semibold">{q.title}</h2>
          {q.type === 'MCQ' && <Markdown>{q.body}</Markdown>}
          {q.payload.kind === 'MCQ' && <McqOptions name={`diag-${q.id}`} payload={q.payload} selected={selected} onChange={setSelected} />}
          {q.payload.kind === 'OUTPUT_PREDICTION' && <><p className="text-sm">{q.body}</p><OutputInput payload={q.payload} value={output} onChange={setOutput} /></>}
          <div className="flex gap-2">
            <button type="button" className="btn-primary" disabled={busy || (q.type === 'MCQ' ? selected.length === 0 : !output.trim())} onClick={submit}>Submit &amp; next</button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => { setSelected([]); setOutput(''); void (async () => { setBusy(true); const ev = await evaluate(q, { dontKnow: true, hintsUsed: 0, revealed: false, timeSpentSec: elapsedSec(qStarted), sessionKind: 'DIAGNOSTIC', level: q.level }); await recordAttempt(ev.attempt); setAnswers((a) => [...a, { questionId: q.id, level: q.level, correct: false, subjectCode: q.subjectCode }]); setLevel((l) => nextDiagnosticLevel(l, false)); setBusy(false) })() }}>I don't know</button>
          </div>
          <p className="text-xs muted">No feedback during the diagnostic — like a real screening test. You'll see everything in your history afterwards.</p>
        </div>
      )}
    </div>
  )
}

function Result({ level, answers }: { level: LevelCode; answers: DiagAnswer[] }) {
  const navigate = useNavigate()
  const info = LEVEL_INFO.find((l) => l.code === level)!
  const per = perLevelSummary(answers)
  return (
    <div className="max-w-2xl space-y-4">
      <div className="card space-y-2">
        <p className="text-sm muted">Your starting level</p>
        <p className="text-3xl font-semibold">{level} · {info.title}</p>
        <p className="text-sm">{info.mustDemonstrate}</p>
        {answers.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2 text-xs">
            {LEVELS.filter((l) => per[l]).map((l) => <li key={l} className="badge bg-zinc-100 dark:bg-zinc-800">{l}: {per[l]!.correct}/{per[l]!.total}</li>)}
          </ul>
        )}
      </div>
      <Notice tone="success">Your personalised roadmap is ready. Topics you already know can be skipped with a short test-out.</Notice>
      <div className="flex gap-2"><button type="button" className="btn-primary" onClick={() => navigate('/roadmap')}>View my roadmap</button><Link to="/" className="btn-secondary">Dashboard</Link></div>
    </div>
  )
}
