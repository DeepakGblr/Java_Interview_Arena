import { useState } from 'react'
import { Download, Link2 } from 'lucide-react'
import type { SharedReport } from '../../services/mock'
import { downloadPdf } from '../../services/mock'
import { ScoreRing, VerdictBadge } from '../../components/ui'

export function ReportView({ data, shareUrl }: { data: SharedReport; shareUrl?: string }) {
  const [copied, setCopied] = useState(false)
  const r = data.report
  return (
    <div className="space-y-4">
      <section className="card flex flex-wrap items-center gap-4">
        <ScoreRing score={r.overallScore} size={80} />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm muted">{data.track ?? 'Single round'} · {data.level} · {data.date}</p>
          <p className="text-xl font-semibold">Overall {r.overallScore}/10 <VerdictBadge v={r.overallVerdict} /></p>
          <p className="text-sm">{r.levelAssessment}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={() => void downloadPdf(data)}><Download className="size-4" aria-hidden="true" />PDF</button>
          {shareUrl && <button type="button" className="btn-secondary" onClick={() => { void navigator.clipboard?.writeText(shareUrl).then(() => setCopied(true)) }}><Link2 className="size-4" aria-hidden="true" />{copied ? 'Link copied' : 'Copy share link'}</button>}
        </div>
      </section>
      <section className="card">
        <h2 className="mb-2 text-sm font-semibold">Rounds</h2>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs muted"><th className="py-1 font-medium">Round</th><th className="py-1 font-medium">Score</th><th className="py-1 font-medium">Verdict</th></tr></thead>
          <tbody>{data.rounds.map((x) => <tr key={x.label} className="border-t border-zinc-200 dark:border-zinc-800"><td className="py-1.5">{x.label}</td><td className="py-1.5 tabular-nums">{x.score ?? '—'}</td><td className="py-1.5">{x.verdict ? <VerdictBadge v={x.verdict} /> : '—'}</td></tr>)}</tbody>
        </table>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card"><h2 className="mb-2 text-sm font-semibold">Strengths</h2><ul className="list-disc space-y-1 pl-5 text-sm">{r.strengths.map((s) => <li key={s}>{s}</li>)}</ul></section>
        <section className="card"><h2 className="mb-2 text-sm font-semibold">Weaknesses</h2><ul className="list-disc space-y-1 pl-5 text-sm">{r.weaknesses.map((s) => <li key={s}>{s}</li>)}</ul></section>
      </div>
      <section className="card"><h2 className="mb-1 text-sm font-semibold">Readiness</h2><p className="text-sm">{r.readiness}</p></section>
      <section className="card">
        <h2 className="mb-2 text-sm font-semibold">Two-week plan</h2>
        <ol className="grid gap-2 sm:grid-cols-2">{r.twoWeekPlan.map((d) => <li key={d.day} className="rounded-lg border border-zinc-200 p-2.5 text-sm dark:border-zinc-800"><strong>Day {d.day}: {d.focus}</strong><ul className="mt-1 list-disc pl-5 text-xs muted">{d.tasks.map((t) => <li key={t}>{t}</li>)}</ul></li>)}</ol>
      </section>
    </div>
  )
}
