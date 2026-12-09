import { useLiveQuery } from 'dexie-react-hooks'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { db } from '../../db/db'
import { SUBJECTS } from '../../data/syllabus'
import { TRACK_INFO } from '../../data/tracks'
import { readinessFor } from '../../engine/readiness'
import { useLearner } from '../../hooks/useLearner'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, LoadingBlock, typeLabel } from '../../components/ui'
import { Section } from '../dashboard/DashboardPage'
import { TopicHeatmap } from './TopicHeatmap'
import { Activity, BarChart3, Grid3x3, TrendingUp } from 'lucide-react'

const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10)
const axis = { stroke: 'currentColor', fontSize: 11, tickLine: false }

export function AnalyticsPage() {
  const learner = useLearner()
  const data = useLiveQuery(async () => ({ attempts: await db.attempts.orderBy('createdAt').toArray(), mastery: await db.mastery.toArray(), mocks: await db.mocks.toArray() }), [])
  if (!data) return <><PageHeader title="Progress Analytics" /><LoadingBlock label="Loading analytics" /></>
  if (!data.attempts.length) return <><PageHeader title="Progress Analytics" /><EmptyState title="No data yet">Charts appear once you have answered some questions.</EmptyState></>

  const mMap = new Map(data.mastery.map((m) => [m.topicCode, m]))
  const days = new Map<string, { day: string; attempts: number; sum: number }>()
  for (const a of data.attempts) {
    const k = dayKey(a.createdAt)
    const e = days.get(k) ?? { day: k.slice(5), attempts: 0, sum: 0 }
    e.attempts++; e.sum += a.score
    days.set(k, e)
  }
  const daily = [...days.values()].slice(-30).map((d) => ({ ...d, avg: Math.round((d.sum / d.attempts) * 10) / 10 }))
  const bySubject = SUBJECTS.map((s) => {
    const rows = s.topics.map((t) => mMap.get(t.code)).filter((m) => m && m.attempts > 0)
    return { name: s.letter, full: s.name, mastery: rows.length ? Math.round(rows.reduce((n, m) => n + m!.mastery, 0) / s.topics.length) : 0 }
  })
  const types = new Map<string, { type: string; attempts: number; sum: number }>()
  for (const a of data.attempts) { const e = types.get(a.type) ?? { type: typeLabel(a.type), attempts: 0, sum: 0 }; e.attempts++; e.sum += a.score; types.set(a.type, e) }
  const byType = [...types.values()].map((t) => ({ ...t, avg: Math.round((t.sum / t.attempts) * 10) / 10 }))
  const readiness = TRACK_INFO.map((t) => readinessFor(t.code, learner.level, mMap, data.mocks))

  return (
    <>
      <PageHeader title="Progress Analytics" description="Everything here is computed from your attempts on this device." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Daily activity & average score" icon={<Activity className="size-4" />}>
          <div className="h-56 text-zinc-500" role="img" aria-label="Line chart of attempts and average score per day">
            <ResponsiveContainer><LineChart data={daily}><CartesianGrid strokeOpacity={0.15} /><XAxis dataKey="day" {...axis} /><YAxis yAxisId="l" {...axis} allowDecimals={false} /><YAxis yAxisId="r" orientation="right" domain={[0, 10]} {...axis} /><Tooltip contentStyle={{ fontSize: 12 }} /><Line yAxisId="l" type="monotone" dataKey="attempts" stroke="var(--color-accent-500)" strokeWidth={2} dot={false} name="Attempts" /><Line yAxisId="r" type="monotone" dataKey="avg" stroke="#10b981" strokeWidth={2} dot={false} name="Avg score" /></LineChart></ResponsiveContainer>
          </div>
        </Section>
        <Section title="Mastery by subject" icon={<BarChart3 className="size-4" />}>
          <div className="h-56 text-zinc-500" role="img" aria-label={`Bar chart of mastery by subject: ${bySubject.map((b) => `${b.full} ${b.mastery}%`).join(', ')}`}>
            <ResponsiveContainer><BarChart data={bySubject}><CartesianGrid strokeOpacity={0.15} vertical={false} /><XAxis dataKey="name" {...axis} /><YAxis domain={[0, 100]} {...axis} /><Tooltip contentStyle={{ fontSize: 12 }} labelFormatter={(l) => bySubject.find((b) => b.name === l)?.full ?? l} /><Bar dataKey="mastery" fill="var(--color-accent-500)" radius={[4, 4, 0, 0]} name="Mastery %" /></BarChart></ResponsiveContainer>
          </div>
        </Section>
        <Section title="By question type" icon={<BarChart3 className="size-4" />}>
          <table className="w-full text-sm"><thead><tr className="text-left text-xs muted"><th className="py-1 font-medium">Type</th><th className="py-1 font-medium">Attempts</th><th className="py-1 font-medium">Avg score</th></tr></thead>
            <tbody>{byType.map((t) => <tr key={t.type} className="border-t border-zinc-200 dark:border-zinc-800"><td className="py-1.5">{t.type}</td><td className="py-1.5 tabular-nums">{t.attempts}</td><td className="py-1.5 tabular-nums">{t.avg}</td></tr>)}</tbody></table>
        </Section>
        <Section title={`Readiness at ${learner.level}`} icon={<TrendingUp className="size-4" />}>
          <ul className="space-y-3">{readiness.map((r) => (
            <li key={r.track}>
              <p className="flex justify-between text-sm"><span>{TRACK_INFO.find((t) => t.code === r.track)!.name}</span><span className="tabular-nums">{r.pct ?? '—'}{r.pct != null ? '%' : ''}</span></p>
              <ul className="mt-1 grid grid-cols-2 gap-x-3 text-xs muted">{r.components.map((c) => <li key={c.roundType} className="flex justify-between"><span className="truncate">{c.label}</span><span className="tabular-nums">{c.score}%{c.mockScore != null ? ' · mock' : ''}</span></li>)}</ul>
            </li>
          ))}</ul>
        </Section>
      </div>
      <div className="mt-4"><Section title="Topic heatmap" icon={<Grid3x3 className="size-4" />}><TopicHeatmap mastery={mMap} /></Section></div>
    </>
  )
}
