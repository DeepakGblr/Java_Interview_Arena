import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sparkles } from 'lucide-react'
import { db } from '../../db/db'
import type { Question } from '../../domain/types'
import { SUBJECTS } from '../../data/syllabus'
import { useAiStatus } from '../../hooks/useData'
import { useLearner } from '../../hooks/useLearner'
import { generateQuestion } from '../../services/generation'
import { PageHeader } from '../../components/PageHeader'
import { AiRequired, Notice, QuestionBadges } from '../../components/ui'
import { CodingRunner } from './CodingRunner'

export function CodingPage() {
  const [params, setParams] = useSearchParams()
  const learner = useLearner()
  const ai = useAiStatus()
  const problems = useLiveQuery(() => db.questions.where('type').equals('CODING').toArray(), [])
  const solved = useLiveQuery(async () => new Set((await db.attempts.where('type').equals('CODING').toArray()).filter((a) => a.run && a.run.passed === a.run.total).map((a) => a.questionId)), [])
  const [genTopic, setGenTopic] = useState(params.get('topic') ?? 'DSA.ARRAYS_STRINGS')
  const [genDiff, setGenDiff] = useState(3)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const selectedId = params.get('q')
  const selected = selectedId ? (problems?.find((p) => p.id === selectedId) ?? null) : null
  const setSelected = (q: Question | null) => setParams(q ? { q: q.id } : {})

  const generate = async () => {
    setBusy(true); setNotice('')
    const r = await generateQuestion({ type: 'CODING', topicCode: genTopic, level: learner.level, track: learner.track, difficulty: genDiff })
    setBusy(false)
    if (r.ok) { setSelected(r.question); if (r.notes.length) setNotice(r.notes.join(' ')) } else setNotice(r.reason)
  }
  const dsa = SUBJECTS.find((s) => s.code === 'DSA')!
  const topicFilter = params.get('topic')
  const list = (problems ?? []).filter((p) => !topicFilter || p.topicCode === topicFilter).sort((a, b) => a.difficulty - b.difficulty || a.title.localeCompare(b.title))

  if (selected) {
    return (
      <>
        <PageHeader title="Coding Playground" actions={<button type="button" className="btn-secondary" onClick={() => setSelected(null)}>All problems</button>} />
        {notice && <div className="mb-4"><Notice tone="warn">{notice}</Notice></div>}
        <CodingRunner key={selected.id} question={selected} level={learner.level} sessionKind="PRACTICE" />
      </>
    )
  }
  return (
    <>
      <PageHeader title="Coding Playground" description="DSA problems with hidden tests. Your code compiles and runs on a real Java 21 JVM inside your browser; tests decide pass/fail, AI reviews quality and complexity." />
      <div className="card mb-4 grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="c-topic">Generate a new problem on</label>
          <select id="c-topic" className="input" value={genTopic} onChange={(e) => setGenTopic(e.target.value)}>{dsa.topics.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select>
        </div>
        <div>
          <label className="label" htmlFor="c-diff">Difficulty</label>
          <select id="c-diff" className="input" value={genDiff} onChange={(e) => setGenDiff(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{['Easy', 'Easy–medium', 'Medium', 'Medium–hard', 'Hard'][d - 1]}</option>)}</select>
        </div>
        <div className="flex items-end"><button type="button" className="btn-primary w-full" disabled={!ai.connected || busy} onClick={() => void generate()}><Sparkles className="size-4" aria-hidden="true" />{busy ? 'Generating & verifying…' : 'Generate'}</button></div>
      </div>
      {!ai.loading && !ai.connected && <div className="mb-4"><AiRequired what="Generating new problems and AI code review" /></div>}
      {notice && <div className="mb-4"><Notice tone="warn">{notice}</Notice></div>}
      {topicFilter && <p className="mb-2 text-sm">Filtered by topic · <button type="button" className="underline" onClick={() => setParams({})}>show all</button></p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => setSelected(p)} className="card w-full space-y-2 text-left hover:border-accent-500/50">
              <span className="flex items-center justify-between gap-2"><span className="font-medium">{p.title}</span>{solved?.has(p.id) && <span className="badge bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">Solved</span>}</span>
              <QuestionBadges q={p} />
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
