import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Activity, CalendarClock, Flame, Gauge, Grid3x3, Lightbulb, MessagesSquare, Target, TrendingUp, Trophy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { db } from '../../db/db'
import { useAiStatus, useProfile } from '../../hooks/useData'
import { useLearner } from '../../hooks/useLearner'
import { dashboardStats, recommendations } from '../../engine/stats'
import { readinessFor } from '../../engine/readiness'
import { promotionStatus } from '../../engine/promotion'
import { TRACK_INFO } from '../../data/tracks'
import { SUBJECTS } from '../../data/syllabus'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, LoadingBlock, Notice, typeLabel, VerdictBadge } from '../../components/ui'
import { TopicHeatmap } from '../analytics/TopicHeatmap'

function Stat({ label, value, hint, icon }: { label: string; value: string; hint: string; icon: ReactNode }) {
  return (
    <div className="card min-w-0">
      <div className="flex items-center justify-between gap-2 muted"><span className="truncate text-xs font-medium uppercase tracking-wide">{label}</span><span aria-hidden="true">{icon}</span></div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 truncate text-xs muted">{hint}</p>
    </div>
  )
}

export function Section({ title, icon, children, className = '', action }: { title: string; icon: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) {
  const id = `s-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`
  return (
    <section aria-labelledby={id} className={`card min-w-0 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={id} className="flex items-center gap-2 text-sm font-semibold"><span className="text-accent-500" aria-hidden="true">{icon}</span>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function DashboardPage() {
  const [now] = useState(() => Date.now())
  const learner = useLearner()
  const profile = useProfile()
  const ai = useAiStatus()
  const data = useLiveQuery(async () => {
    const [attempts, mastery, reviews, mocks, assessments] = await Promise.all([db.attempts.toArray(), db.mastery.toArray(), db.reviews.toArray(), db.mocks.toArray(), db.assessments.toArray()])
    return { attempts, mastery, reviews, mocks, assessments }
  }, [])

  if (!data || learner.loading) return <><PageHeader title="Dashboard" /><LoadingBlock label="Loading dashboard" lines={6} /></>

  const s = dashboardStats(data.attempts, data.mastery, data.reviews, data.mocks, now)
  const mMap = new Map(data.mastery.map((m) => [m.topicCode, m]))
  const readiness = TRACK_INFO.map((t) => readinessFor(t.code, learner.level, mMap, data.mocks, now))
  const target = readiness.find((r) => r.track === learner.track)
  const promo = promotionStatus(learner.level, data.attempts, mMap, data.assessments)
  const daysToInterview = profile?.interviewDate ? Math.ceil((new Date(`${profile.interviewDate}T00:00:00`).getTime() - now) / 86_400_000) : null
  const recs = recommendations(s, { onboarded: learner.onboarded, aiConnected: ai.connected, readinessWeakest: target?.weakest ?? [], daysToInterview })
  const coding = s.byType.find((b) => b.type === 'CODING')
  const mcq = s.byType.find((b) => b.type === 'MCQ')

  return (
    <>
      <PageHeader
        title={learner.name ? `Hi, ${learner.name.split(' ')[0]}` : 'Dashboard'}
        description="Your interview readiness, computed from your real attempts. Everything stays on this device."
        actions={<Link to="/practice" className="btn-primary">Practise now</Link>}
      />
      <div className="space-y-4">
        {!learner.onboarded && (
          <Notice tone="warn"><p><strong>Start with onboarding.</strong> A 20–25 minute adaptive diagnostic sets your level and builds your roadmap. <Link to="/onboarding" className="underline">Begin onboarding →</Link></p></Notice>
        )}
        {daysToInterview != null && daysToInterview >= 0 && <Notice><p><CalendarClock className="mr-1 inline size-4" aria-hidden="true" />Interview in <strong>{daysToInterview} day{daysToInterview === 1 ? '' : 's'}</strong>. Your roadmap is compressed to fit.</p></Notice>}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Attempts" value={String(s.attempts)} hint={s.attempts ? `${s.topicsPractised}/${s.topicsTotal} topics practised` : 'No attempts yet'} icon={<Activity className="size-4" />} />
          <Stat label="Accuracy" value={s.accuracyPct == null ? '—' : `${s.accuracyPct}%`} hint={s.accuracyPct == null ? 'No MCQ/output/coding yet' : 'MCQ, output & coding'} icon={<Target className="size-4" />} />
          <Stat label="Avg score" value={s.averageScore == null ? '—' : `${s.averageScore}/10`} hint={s.averageScore == null ? 'No graded answers yet' : 'Graded free-text & labs'} icon={<Gauge className="size-4" />} />
          <Stat label="Streak" value={`${s.streak}d`} hint={s.streak ? 'Consecutive days' : 'Practise today to start'} icon={<Flame className="size-4" />} />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Section title="Readiness by company track" icon={<TrendingUp className="size-4" />} className="lg:col-span-2">
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {readiness.map((r) => {
                const info = TRACK_INFO.find((t) => t.code === r.track)!
                return (
                  <li key={r.track} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{info.name} {r.track === learner.track && <span className="badge ml-1 bg-accent-500/15 text-accent-700 dark:text-accent-400">target</span>}</p>
                        <p className="text-xs muted">{r.pct == null ? 'Not enough data yet' : `${learner.level} · weakest: ${r.weakest.join(', ')}`}</p>
                      </div>
                      <span className="shrink-0 text-lg font-semibold tabular-nums">{r.pct == null ? '—' : `${r.pct}%`}</span>
                    </div>
                    {r.pct != null && <div className="mt-2 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800"><div className="h-1.5 rounded-full bg-accent-500" style={{ width: `${r.pct}%` }} /></div>}
                  </li>
                )
              })}
            </ul>
          </Section>
          <Section title={`Level ${learner.level} → promotion`} icon={<Trophy className="size-4" />}>
            {!learner.onboarded ? (
              <EmptyState title="No level assigned yet" action={<Link to="/onboarding" className="btn-secondary">Take the diagnostic</Link>}>The diagnostic assigns your starting level and unlocks the promotion checklist.</EmptyState>
            ) : promo.nextLevel ? (
              <ul className="space-y-2">
                {promo.criteria.map((c) => (
                  <li key={c.id} className="flex gap-2 text-sm">
                    <span aria-hidden="true" className={c.met ? 'text-emerald-500' : 'text-zinc-400'}>{c.met ? '✔' : '○'}</span>
                    <span><span className="sr-only">{c.met ? 'Met: ' : 'Not met: '}</span>{c.label}<span className="block text-xs muted">{c.detail}</span></span>
                  </li>
                ))}
                {promo.eligible && <li><Notice tone="success">All criteria met — you can be promoted to {promo.nextLevel} from the roadmap.</Notice></li>}
              </ul>
            ) : <p className="text-sm">You are at the top level (L7).</p>}
          </Section>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Topic heatmap" icon={<Grid3x3 className="size-4" />} action={<Link to="/analytics" className="text-xs underline">Analytics</Link>}>
            {s.topicsPractised === 0 ? <EmptyState title="No topic data yet">Mastery per topic appears after your first evaluated answers.</EmptyState> : <TopicHeatmap mastery={mMap} compact />}
          </Section>
          <Section title="Recommendations" icon={<Lightbulb className="size-4" />}>
            {recs.length === 0 ? <EmptyState title="You're on track">Keep following your roadmap.</EmptyState> : (
              <ul className="space-y-2">{recs.map((r) => <li key={r.text}><Link to={r.to} className="block rounded-lg border border-zinc-200 p-2.5 text-sm hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50">{r.text}</Link></li>)}</ul>
            )}
          </Section>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Section title="Weakest topics" icon={<Target className="size-4" />}>
            {s.weakest.length ? <ul className="space-y-1.5 text-sm">{s.weakest.map((w) => <li key={w.code} className="flex justify-between gap-2"><Link to={`/practice?topic=${encodeURIComponent(w.code)}`} className="truncate hover:underline">{w.name}</Link><span className="tabular-nums muted">{Math.round(w.mastery)}%</span></li>)}</ul> : <p className="text-sm muted">No data yet.</p>}
          </Section>
          <Section title="Strongest topics" icon={<Trophy className="size-4" />}>
            {s.strongest.length ? <ul className="space-y-1.5 text-sm">{s.strongest.map((w) => <li key={w.code} className="flex justify-between gap-2"><span className="truncate">{w.name}</span><span className="tabular-nums muted">{Math.round(w.mastery)}%</span></li>)}</ul> : <p className="text-sm muted">No data yet.</p>}
          </Section>
          <Section title="Coding, MCQ & mocks" icon={<MessagesSquare className="size-4" />}>
            <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
              <dt className="muted">Coding attempts</dt><dd className="text-right tabular-nums">{coding ? `${coding.attempts} · ${coding.correctPct}% solved` : '—'}</dd>
              <dt className="muted">MCQs</dt><dd className="text-right tabular-nums">{mcq ? `${mcq.attempts} · ${mcq.correctPct}% right` : '—'}</dd>
              <dt className="muted">Due reviews</dt><dd className="text-right tabular-nums">{s.dueReviews}</dd>
              <dt className="muted">Mocks done</dt><dd className="text-right tabular-nums">{s.mocksCompleted}</dd>
            </dl>
            {s.lastMock?.report && <p className="mt-2 flex items-center gap-2 text-xs">Last mock: {s.lastMock.report.overallScore}/10 <VerdictBadge v={s.lastMock.report.overallVerdict} /></p>}
          </Section>
        </div>

        <Section title="This week" icon={<Activity className="size-4" />}>
          <div className="flex items-end gap-2" role="img" aria-label={`Attempts per day this week: ${s.weekly.map((w) => `${w.label} ${w.attempts}`).join(', ')}`}>
            {s.weekly.map((w) => {
              const max = Math.max(1, ...s.weekly.map((x) => x.attempts))
              return (
                <div key={w.day} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-xs tabular-nums muted">{w.attempts || ''}</span>
                  <div className="w-full rounded-t bg-accent-500/80" style={{ height: `${Math.max(4, (w.attempts / max) * 80)}px`, opacity: w.attempts ? 1 : 0.25 }} />
                  <span className="text-xs muted">{w.label}</span>
                </div>
              )
            })}
          </div>
          {s.byType.length > 0 && <p className="mt-3 text-xs muted">By type: {s.byType.map((b) => `${typeLabel(b.type)} ${b.attempts}`).join(' · ')}</p>}
        </Section>

        <p className="text-center text-xs muted">{SUBJECTS.length} subjects · {SUBJECTS.reduce((n, x) => n + x.topics.length, 0)} topics in the syllabus</p>
      </div>
    </>
  )
}
