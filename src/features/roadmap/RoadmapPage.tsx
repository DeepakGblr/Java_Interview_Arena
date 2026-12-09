import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { CheckCircle2, ChevronDown, Circle, MinusCircle, RefreshCw } from 'lucide-react'
import { db, newId, type RoadmapRow, type RoadmapStage } from '../../db/db'
import type { Question } from '../../domain/types'
import { levelNo, LEVELS } from '../../domain/types'
import { SUBJECTS, topicByCode, type Subject, type Topic } from '../../data/syllabus'
import { LEVEL_INFO } from '../../data/levels'
import { promotionStatus, PROMOTION_RULE } from '../../engine/promotion'
import { useProfile } from '../../hooks/useData'
import { applyTestOut, masteryMap } from '../../services/progress'
import { regenerateRoadmap } from '../../services/roadmapService'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, Notice, Tabs } from '../../components/ui'
import { QuickTest } from './QuickTest'

const STAGE_LABEL: Record<RoadmapStage, string> = { FUNDAMENTALS: 'Learn fundamentals', MCQ: 'MCQs', OUTPUT: 'Output prediction', CODING: 'Coding', SCENARIO: 'Scenario / advanced', REASSESS: 'Reassessment' }

function stageLink(r: RoadmapRow): string {
  const t = encodeURIComponent(r.topicCode)
  switch (r.stage) {
    case 'FUNDAMENTALS': return `/practice?topic=${t}&teach=1`
    case 'MCQ': return `/practice?topic=${t}&type=MCQ`
    case 'OUTPUT': return `/practice?topic=${t}&type=OUTPUT_PREDICTION`
    case 'CODING': return r.topicCode.startsWith('DSA.') ? `/coding?topic=${t}` : `/machine-coding`
    case 'SCENARIO': return `/practice?topic=${t}&type=SCENARIO`
    case 'REASSESS': return `/practice?topic=${t}&mode=reassess`
  }
}

type Test = { kind: 'TEST_OUT'; topicCode: string; questions: Question[] } | { kind: 'ASSESSMENT'; questions: Question[] }

export function RoadmapPage() {
  const profile = useProfile()
  const [tab, setTab] = useState<'plan' | 'syllabus'>('plan')
  const rows = useLiveQuery(() => db.roadmap.orderBy('order').toArray(), [])
  const progress = useLiveQuery(async () => ({ attempts: await db.attempts.toArray(), assessments: await db.assessments.toArray(), mastery: await masteryMap() }), [])
  const [test, setTest] = useState<Test | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'warn'; text: string } | null>(null)

  const level = profile?.currentLevel ?? 'L2'
  const promo = progress ? promotionStatus(level, progress.attempts, progress.mastery, progress.assessments) : null
  const assessmentReady = promo ? promo.criteria.filter((c) => c.id !== 'assessment').every((c) => c.met) : false

  const startTestOut = async (topicCode: string) => {
    const t = topicByCode(topicCode)!
    let qs = (await db.questions.where('topicCode').equals(topicCode).toArray()).filter((q) => q.type === 'MCQ' || q.type === 'OUTPUT_PREDICTION')
    if (qs.length < 3) qs = [...qs, ...(await db.questions.where('subjectCode').equals(t.subjectCode).toArray()).filter((q) => (q.type === 'MCQ' || q.type === 'OUTPUT_PREDICTION') && !qs.includes(q) && levelNo(q.level) <= levelNo(t.minLevel) + 1)]
    setTest({ kind: 'TEST_OUT', topicCode, questions: qs.sort(() => Math.random() - 0.5).slice(0, 5) })
  }
  const startAssessment = async () => {
    const qs = (await db.questions.toArray()).filter((q) => (q.type === 'MCQ' || q.type === 'OUTPUT_PREDICTION') && q.level === level)
    setTest({ kind: 'ASSESSMENT', questions: qs.sort(() => Math.random() - 0.5).slice(0, 10) })
  }
  const onTestDone = async (pct: number, correct: number, total: number) => {
    if (!test || !profile) return
    if (test.kind === 'TEST_OUT') {
      await db.assessments.put({ id: newId(), kind: 'TEST_OUT', level, topicCode: test.topicCode, scorePct: pct, passed: pct >= 80, startedAt: Date.now(), completedAt: Date.now() })
      const skipped = await applyTestOut(test.topicCode, pct)
      setMessage(skipped ? { tone: 'success', text: `Tested out of ${topicByCode(test.topicCode)?.name} (${correct}/${total}). Its steps are skipped.` } : { tone: 'warn', text: `${correct}/${total} — you need 80% to test out. Keep the steps.` })
    } else {
      const passed = pct >= PROMOTION_RULE.assessmentPass
      await db.assessments.put({ id: newId(), kind: 'PROMOTION', level, scorePct: pct, passed, startedAt: Date.now(), completedAt: Date.now() })
      const fresh = promotionStatus(level, await db.attempts.toArray(), await masteryMap(), await db.assessments.toArray())
      if (passed && fresh.eligible && fresh.nextLevel) {
        const updated = { ...profile, currentLevel: fresh.nextLevel }
        await db.profile.put(updated)
        await regenerateRoadmap(updated)
        setMessage({ tone: 'success', text: `Promoted to ${fresh.nextLevel}! Your roadmap was rebuilt for the new level.` })
      } else setMessage({ tone: passed ? 'success' : 'warn', text: passed ? `Assessment passed (${pct}%).` : `${pct}% — the assessment needs ${PROMOTION_RULE.assessmentPass}%.` })
    }
    setTest(null)
  }

  const byDate = new Map<string, RoadmapRow[]>()
  for (const r of rows ?? []) byDate.set(r.plannedDate ?? '', [...(byDate.get(r.plannedDate ?? '') ?? []), r])
  const total = rows?.length ?? 0
  const done = rows?.filter((r) => r.status !== 'PLANNED').length ?? 0
  const today = new Date().toISOString().slice(0, 10)

  return (
    <>
      <PageHeader title="Roadmap" description="A personalised path through your weak topics: fundamentals → MCQs → output → coding → scenarios → reassessment."
        actions={profile ? <button type="button" className="btn-secondary" onClick={() => void regenerateRoadmap(profile).then(() => setMessage({ tone: 'success', text: 'Roadmap rebuilt from your current mastery.' }))}><RefreshCw className="size-4" aria-hidden="true" />Rebuild</button> : undefined} />
      <Tabs label="Roadmap views" value={tab} onChange={setTab} items={[{ id: 'plan', label: 'My plan' }, { id: 'syllabus', label: 'Full syllabus' }]} />
      {message && <div className="mb-4"><Notice tone={message.tone}>{message.text}</Notice></div>}
      {test && <div className="mb-4"><QuickTest title={test.kind === 'TEST_OUT' ? `Test out: ${topicByCode(test.topicCode)?.name}` : `${level} level assessment`} questions={test.questions} minutes={test.kind === 'TEST_OUT' ? 8 : 20} level={level} kind={test.kind === 'TEST_OUT' ? 'TEST_OUT' : 'ASSESSMENT'} onComplete={onTestDone} onCancel={() => setTest(null)} /></div>}

      {tab === 'plan' && (!profile?.onboardingCompleted ? (
        <EmptyState title="No roadmap yet" action={<Link to="/onboarding" className="btn-primary">Start onboarding</Link>}>Your roadmap is built from the diagnostic and your target level.</EmptyState>
      ) : (
        <div className="space-y-4">
          <div className="card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">{done}/{total} steps done · target {profile.targetLevel}{profile.interviewDate ? ` by ${profile.interviewDate}` : ''}</p>
              <div className="mt-2 h-1.5 w-56 max-w-full rounded-full bg-zinc-200 dark:bg-zinc-800"><div className="h-1.5 rounded-full bg-accent-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
            </div>
            {promo?.nextLevel && (assessmentReady
              ? <button type="button" className="btn-primary" onClick={() => void startAssessment()}>Take {level} level assessment</button>
              : <span className="text-xs muted">Level assessment unlocks when the other promotion criteria are met (see dashboard).</span>)}
          </div>
          {total === 0 && <Notice tone="success">No weak topics up to {profile.targetLevel} — great work. Raise your target level in Settings or practise mocks.</Notice>}
          {[...byDate.entries()].map(([date, items]) => (
            <section key={date} aria-label={date} className="card">
              <h2 className="mb-2 text-sm font-semibold">{date === today ? 'Today' : new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}{date < today && items.some((r) => r.status === 'PLANNED') ? <span className="badge ml-2 bg-amber-500/15 text-amber-700 dark:text-amber-400">overdue</span> : null}</h2>
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {items.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
                    {r.status === 'DONE' ? <CheckCircle2 className="size-4 text-emerald-500" aria-label="Done" /> : r.status === 'SKIPPED' ? <MinusCircle className="size-4 text-zinc-400" aria-label="Skipped" /> : <Circle className="size-4 text-zinc-400" aria-label="Planned" />}
                    <span className="min-w-0 flex-1 text-sm"><span className="font-medium">{topicByCode(r.topicCode)?.name}</span> <span className="muted">· {STAGE_LABEL[r.stage]}</span></span>
                    {r.status === 'PLANNED' && <Link to={stageLink(r)} className="btn-secondary min-h-8 px-2.5 text-xs">Start</Link>}
                    {r.status === 'PLANNED' && r.stage === 'FUNDAMENTALS' && <button type="button" className="btn-ghost min-h-8 px-2 text-xs" onClick={() => void startTestOut(r.topicCode)}>Test out</button>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ))}
      {tab === 'syllabus' && <SyllabusExplorer />}
    </>
  )
}

const TRACK_LABEL: Record<string, string> = { SERVICE: 'Service', PRODUCT: 'Product', FINTECH: 'Fintech', SENIOR: 'Senior' }

function TopicRow({ topic }: { topic: Topic }) {
  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Link to={`/practice?topic=${encodeURIComponent(topic.code)}`} className="mr-1 text-sm font-medium hover:underline">{topic.name}</Link>
        <span className="badge bg-zinc-100 font-mono text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{topic.minLevel}+</span>
        {topic.core && <span className="badge bg-accent-500/15 text-accent-700 dark:text-accent-400">core</span>}
        {topic.tracks.map((t) => <span key={t} className="badge border border-zinc-200 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">{TRACK_LABEL[t] ?? t}</span>)}
      </div>
      {topic.subtopics.length > 0 && <p className="mt-1 text-xs muted">{topic.subtopics.map((s) => s.name).join(' · ')}</p>}
    </li>
  )
}

function SubjectItem({ subject, defaultOpen, maxLevel }: { subject: Subject; defaultOpen: boolean; maxLevel: number }) {
  const [open, setOpen] = useState(defaultOpen)
  const panelId = useId()
  const topics = subject.topics.filter((t) => levelNo(t.minLevel) <= maxLevel)
  return (
    <li className="card p-0">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent-500/15 font-mono text-sm font-semibold text-accent-600 dark:text-accent-400" aria-hidden="true">{subject.letter}</span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{subject.name}</span><span className="block text-xs muted">{subject.topics.length} topics · {subject.topics.reduce((n, t) => n + t.subtopics.length, 0)} subtopics</span></span>
        <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="border-t border-zinc-200 px-3 pb-1 dark:border-zinc-800">
          <p className="pt-2 text-xs muted">{subject.description}</p>
          {topics.length ? <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">{topics.map((t) => <TopicRow key={t.code} topic={t} />)}</ul> : <p className="py-2 text-sm muted">No topics at or below this level.</p>}
        </div>
      )}
    </li>
  )
}

export function SyllabusExplorer() {
  const [params] = useSearchParams()
  const focus = params.get('subject')
  const [maxLevel, setMaxLevel] = useState(7)
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label htmlFor="max-level" className="text-sm font-medium">Show topics up to</label>
        <select id="max-level" value={maxLevel} onChange={(e) => setMaxLevel(Number(e.target.value))} className="input w-auto">
          {LEVEL_INFO.map((l) => <option key={l.code} value={levelNo(l.code)}>{l.code} — {l.title} ({l.yoe} YOE)</option>)}
        </select>
        <span className="sr-only">{LEVELS.length} levels</span>
      </div>
      <ul className="space-y-2">{SUBJECTS.map((s) => <SubjectItem key={s.code} subject={s} defaultOpen={s.code === focus} maxLevel={maxLevel} />)}</ul>
    </>
  )
}
