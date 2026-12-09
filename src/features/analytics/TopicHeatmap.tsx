import { Link } from 'react-router'
import type { MasteryRow } from '../../db/db'
import { SUBJECTS } from '../../data/syllabus'

const cell = (m?: MasteryRow) => {
  if (!m || m.attempts === 0) return 'bg-zinc-100 dark:bg-zinc-800'
  if (m.mastery >= 80) return 'bg-emerald-500'
  if (m.mastery >= 70) return 'bg-emerald-400'
  if (m.mastery >= 50) return 'bg-amber-400'
  if (m.mastery >= 30) return 'bg-orange-500'
  return 'bg-red-500'
}

/** Subject rows × topic cells, coloured by mastery. Each cell links to practice for that topic. */
export function TopicHeatmap({ mastery, compact = false }: { mastery: Map<string, MasteryRow>; compact?: boolean }) {
  return (
    <div>
      <div className="space-y-1.5">
        {SUBJECTS.map((s) => (
          <div key={s.code} className="flex items-center gap-2">
            <span className="w-6 shrink-0 font-mono text-xs muted" title={s.name}>{s.letter}</span>
            {!compact && <span className="hidden w-40 shrink-0 truncate text-xs sm:block">{s.name}</span>}
            <div className="flex min-w-0 flex-wrap gap-1">
              {s.topics.map((t) => {
                const m = mastery.get(t.code)
                return (
                  <Link key={t.code} to={`/practice?topic=${encodeURIComponent(t.code)}`} className={`block size-4 rounded-sm ${cell(m)} hover:ring-2 hover:ring-accent-500`}
                    title={`${t.name}: ${m?.attempts ? `${Math.round(m.mastery)}% (${m.attempts} attempts)` : 'not practised'}`}
                    aria-label={`${t.name}: ${m?.attempts ? `${Math.round(m.mastery)} percent mastery` : 'not practised'}`} />
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-3 text-xs muted">
        <span className="flex items-center gap-1"><span className="size-3 rounded-sm bg-zinc-200 dark:bg-zinc-700" />none</span>
        <span className="flex items-center gap-1"><span className="size-3 rounded-sm bg-red-500" />&lt;30%</span>
        <span className="flex items-center gap-1"><span className="size-3 rounded-sm bg-amber-400" />50%+</span>
        <span className="flex items-center gap-1"><span className="size-3 rounded-sm bg-emerald-500" />80%+</span>
      </p>
    </div>
  )
}
