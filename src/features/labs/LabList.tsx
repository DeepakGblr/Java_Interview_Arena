import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sparkles } from 'lucide-react'
import { db } from '../../db/db'
import type { Question, QuestionType } from '../../domain/types'
import { TOPICS, topicByCode } from '../../data/syllabus'
import { useAiStatus } from '../../hooks/useData'
import { useLearner } from '../../hooks/useLearner'
import { generateQuestion } from '../../services/generation'
import { AiRequired, Notice, QuestionBadges } from '../../components/ui'

/** Shared list + "generate new" panel for the lab pages. */
export function LabList({ type, topicFilter, onSelect, generateLabel }: { type: QuestionType; topicFilter?: (code: string) => boolean; onSelect: (q: Question) => void; generateLabel: string }) {
  const ai = useAiStatus()
  const learner = useLearner()
  const items = useLiveQuery(() => db.questions.where('type').equals(type).toArray(), [type])
  const done = useLiveQuery(async () => new Set((await db.attempts.where('type').equals(type).toArray()).map((a) => a.questionId)), [type])
  const topics = TOPICS.filter((t) => !topicFilter || topicFilter(t.code))
  const [topic, setTopic] = useState(topics[0]?.code ?? '')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const generate = async () => {
    setBusy(true); setNotice('')
    const r = await generateQuestion({ type, topicCode: topic, level: learner.level, track: learner.track, difficulty: 3 })
    setBusy(false)
    if (r.ok) onSelect(r.question)
    else setNotice(r.reason)
  }
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <label className="label" htmlFor={`gen-${type}`}>{generateLabel}</label>
          <select id={`gen-${type}`} className="input" value={topic} onChange={(e) => setTopic(e.target.value)}>{topics.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select>
        </div>
        <button type="button" className="btn-primary" disabled={!ai.connected || busy} onClick={() => void generate()}><Sparkles className="size-4" aria-hidden="true" />{busy ? 'Generating…' : 'Generate'}</button>
      </div>
      {!ai.loading && !ai.connected && <AiRequired what="Grading these labs and generating new ones" />}
      {notice && <Notice tone="warn">{notice}</Notice>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {(items ?? []).sort((a, b) => a.difficulty - b.difficulty).map((q) => (
          <li key={q.id}>
            <button type="button" onClick={() => onSelect(q)} className="card w-full space-y-2 text-left hover:border-accent-500/50">
              <span className="flex items-center justify-between gap-2"><span className="font-medium">{q.title}</span>{done?.has(q.id) && <span className="badge bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">Attempted</span>}</span>
              <span className="block text-xs muted">{topicByCode(q.topicCode)?.name}</span>
              <QuestionBadges q={q} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
