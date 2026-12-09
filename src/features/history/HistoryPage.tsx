import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Attempt, QuestionType, Verdict } from '../../domain/types'
import { QUESTION_TYPES, VERDICTS } from '../../domain/types'
import { SUBJECTS, topicByCode } from '../../data/syllabus'
import { VERDICT_LABEL } from '../../engine/scoring'
import { PageHeader } from '../../components/PageHeader'
import { FeedbackPanel } from '../../components/FeedbackPanel'
import { EmptyState, LoadingBlock, typeLabel, VerdictBadge } from '../../components/ui'

const PAGE = 20
const REATTEMPT: Partial<Record<QuestionType, string>> = { CODING: '/coding', MACHINE_CODING: '/machine-coding', SPRING_LAB: '/spring-lab', SYSTEM_DESIGN: '/system-design', SCENARIO: '/debugging-lab' }

export function HistoryPage() {
  const attempts = useLiveQuery(() => db.attempts.orderBy('createdAt').reverse().toArray(), [])
  const titles = useLiveQuery(async () => new Map((await db.questions.toArray()).map((q) => [q.id, q.title])), [])
  const [type, setType] = useState<QuestionType | ''>('')
  const [subject, setSubject] = useState('')
  const [verdict, setVerdict] = useState<Verdict | ''>('')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState<string | null>(null)

  const filtered = useMemo(() => (attempts ?? []).filter((a) => (!type || a.type === type) && (!subject || a.subjectCode === subject) && (!verdict || a.verdict === verdict)), [attempts, type, subject, verdict])
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE))
  const rows = filtered.slice(page * PAGE, page * PAGE + PAGE)
  const link = (a: Attempt) => `${REATTEMPT[a.type] ?? '/practice'}?q=${encodeURIComponent(a.questionId)}`

  if (!attempts) return <><PageHeader title="Question History" /><LoadingBlock label="Loading history" /></>
  return (
    <>
      <PageHeader title="Question History" description={`${attempts.length} attempts. Filter, review feedback and re-attempt.`} />
      <div className="card mb-4 grid gap-3 sm:grid-cols-3">
        <div><label className="label" htmlFor="h-type">Type</label><select id="h-type" className="input" value={type} onChange={(e) => { setType(e.target.value as QuestionType | ''); setPage(0) }}><option value="">All types</option>{QUESTION_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}</select></div>
        <div><label className="label" htmlFor="h-subject">Subject</label><select id="h-subject" className="input" value={subject} onChange={(e) => { setSubject(e.target.value); setPage(0) }}><option value="">All subjects</option>{SUBJECTS.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></div>
        <div><label className="label" htmlFor="h-verdict">Verdict</label><select id="h-verdict" className="input" value={verdict} onChange={(e) => { setVerdict(e.target.value as Verdict | ''); setPage(0) }}><option value="">All verdicts</option>{VERDICTS.map((v) => <option key={v} value={v}>{VERDICT_LABEL[v]}</option>)}</select></div>
      </div>
      {rows.length === 0 ? <EmptyState title="No attempts match" /> : (
        <ul className="space-y-2">
          {rows.map((a) => (
            <li key={a.id} className="card space-y-2 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 text-sm"><span className="font-medium">{titles?.get(a.questionId) ?? a.questionId}</span><span className="block text-xs muted">{typeLabel(a.type)} · {topicByCode(a.topicCode)?.name} · {new Date(a.createdAt).toLocaleString()}{a.sessionKind !== 'PRACTICE' ? ` · ${a.sessionKind.toLowerCase()}` : ''}</span></span>
                <span className="tabular-nums text-sm font-semibold">{a.score}</span>
                <VerdictBadge v={a.verdict} />
                <button type="button" className="btn-ghost min-h-8 px-2 text-xs" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? 'Hide' : 'Feedback'}</button>
                <Link to={link(a)} className="btn-secondary min-h-8 px-2.5 text-xs">Re-attempt</Link>
              </div>
              {open === a.id && <FeedbackPanel attempt={a} notes={[]} />}
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-center gap-2">
          <button type="button" className="btn-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="text-sm muted">Page {page + 1} of {pages}</span>
          <button type="button" className="btn-secondary" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </>
  )
}
