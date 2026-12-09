import { useState } from 'react'
import type { LevelCode, Question, SessionKind } from '../../domain/types'
import { evaluate } from '../../services/evaluation'
import { recordAttempt } from '../../services/progress'
import { Markdown } from '../../components/Markdown'
import { Timer, elapsedSec } from '../../components/Timer'
import { QuestionBadges } from '../../components/ui'
import { McqOptions, OutputInput } from '../practice/inputs'

/** A short timed objective test (test-out or level assessment). Deterministically graded, works offline. */
export function QuickTest({ title, questions, minutes, level, kind, onComplete, onCancel }: {
  title: string; questions: Question[]; minutes: number; level: LevelCode; kind: SessionKind
  onComplete: (scorePct: number, correct: number, total: number) => void; onCancel: () => void
}) {
  const [startedAt] = useState(() => Date.now())
  const [i, setI] = useState(0)
  const [selected, setSelected] = useState<number[]>([])
  const [output, setOutput] = useState('')
  const [correct, setCorrect] = useState(0)
  const [busy, setBusy] = useState(false)
  const [qStart, setQStart] = useState(() => Date.now())
  const q = questions[i]

  const finish = (c: number) => onComplete(Math.round((c / questions.length) * 100), c, questions.length)
  const submit = async () => {
    if (!q) return
    setBusy(true)
    const ev = await evaluate(q, { selected, answer: output, hintsUsed: 0, revealed: false, timeSpentSec: elapsedSec(qStart), sessionKind: kind, level })
    await recordAttempt(ev.attempt)
    const c = correct + (ev.attempt.score >= 10 ? 1 : 0)
    setCorrect(c); setSelected([]); setOutput(''); setQStart(Date.now()); setBusy(false)
    if (i + 1 >= questions.length) finish(c)
    else setI(i + 1)
  }
  if (!q) return null
  return (
    <section aria-label={title} className="card space-y-3 border-accent-500/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{title} — {i + 1}/{questions.length}</h3>
        <div className="flex items-center gap-2"><Timer minutes={minutes} startedAt={startedAt} onExpire={() => finish(correct)} /><button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button></div>
      </div>
      <QuestionBadges q={q} />
      <h4 className="font-medium">{q.title}</h4>
      {q.payload.kind === 'MCQ' && <><Markdown>{q.body}</Markdown><McqOptions name={`qt-${q.id}`} payload={q.payload} selected={selected} onChange={setSelected} /></>}
      {q.payload.kind === 'OUTPUT_PREDICTION' && <OutputInput payload={q.payload} value={output} onChange={setOutput} />}
      <button type="button" className="btn-primary" disabled={busy || (q.type === 'MCQ' ? !selected.length : !output.trim())} onClick={submit}>{i + 1 === questions.length ? 'Finish' : 'Next'}</button>
    </section>
  )
}
