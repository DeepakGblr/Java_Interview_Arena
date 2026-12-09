import { useEffect, useState } from 'react'
import { GraduationCap } from 'lucide-react'
import type { LevelCode, Question } from '../domain/types'
import { loadTeaching, type TeachingContent } from '../services/teaching'
import { recordTeaching } from '../services/progress'
import { topicByCode } from '../data/syllabus'
import { Markdown, CodeBlock } from './Markdown'
import { AiBadge, LoadingBlock, Notice } from './ui'

const MAX_LOOPS = 2

/** Adaptive Teaching Mode (§7): explain → check → re-explain more simply (≤2 loops) → schedule review. */
export function TeachingPanel({ topicCode, level, question, onClose }: { topicCode: string; level: LevelCode; question: Question | null; onClose: () => void }) {
  const [loop, setLoop] = useState(0)
  const [content, setContent] = useState<TeachingContent | null>(null)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [checked, setChecked] = useState(false)
  const [finished, setFinished] = useState<null | 'passed' | 'scheduled'>(null)

  useEffect(() => {
    let cancelled = false
    loadTeaching(topicCode, level, question, loop).then((c) => { if (!cancelled) setContent(c) })
    return () => { cancelled = true }
  }, [topicCode, level, question, loop])
  const simpler = () => { setContent(null); setAnswers({}); setChecked(false); setLoop((l) => l + 1) }

  const qs = content?.checkQuestions ?? []
  const correct = qs.filter((q, i) => answers[i] === q.correct).length
  const passed = qs.length === 0 || correct >= Math.ceil(qs.length * 2 / 3)

  const check = async () => {
    setChecked(true)
    if (passed) { await recordTeaching(topicCode, question?.id, loop + 1, true); setFinished('passed') }
    else if (loop + 1 >= MAX_LOOPS) { await recordTeaching(topicCode, question?.id, loop + 1, false); setFinished('scheduled') }
  }

  const section = (title: string, body?: string) => body?.trim() ? <div><h4 className="mb-1 text-sm font-semibold">{title}</h4><Markdown>{body}</Markdown></div> : null

  return (
    <section aria-label="Teaching mode" className="card space-y-4 border-accent-500/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold"><GraduationCap className="size-5 text-accent-500" aria-hidden="true" />Teaching mode: {topicByCode(topicCode)?.name ?? topicCode}{loop > 0 && <span className="badge bg-zinc-100 dark:bg-zinc-800">simpler, take {loop + 1}</span>}</h3>
        <div className="flex items-center gap-2"><AiBadge model={content?.model} /><button type="button" className="btn-ghost" onClick={onClose}>Move on</button></div>
      </div>
      {!content && <LoadingBlock label="Preparing explanation" lines={6} />}
      {content && (
        <>
          {content.notice && <Notice tone="warn">{content.notice}</Notice>}
          {section('In plain words', content.plainExplanation)}
          {section('Analogy', content.analogy)}
          {section('Under the hood', content.internals)}
          {content.executionFlow.length > 0 && <div><h4 className="mb-1 text-sm font-semibold">Execution flow</h4><ol className="list-decimal space-y-0.5 pl-5 text-sm">{content.executionFlow.map((s) => <li key={s}>{s}</li>)}</ol></div>}
          {content.javaCode.trim() && <div><h4 className="mb-1 text-sm font-semibold">Minimal Java</h4><CodeBlock code={content.javaCode} /></div>}
          {section('In Spring Boot', content.springUsage)}
          {section('In production (and pitfalls)', content.productionUseCase)}
          {section(`What interviewers expect at ${level}`, content.interviewerExpectations)}
          {content.misconceptions.length > 0 && <div><h4 className="mb-1 text-sm font-semibold">Common misconceptions</h4><ul className="list-disc space-y-0.5 pl-5 text-sm">{content.misconceptions.map((m) => <li key={m}>{m}</li>)}</ul></div>}

          {qs.length > 0 && !finished && (
            <div className="space-y-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <h4 className="text-sm font-semibold">Quick check</h4>
              {qs.map((q, i) => (
                <fieldset key={i} className="space-y-1">
                  <legend className="text-sm"><Markdown>{q.question}</Markdown></legend>
                  {q.options.map((o, j) => (
                    <label key={j} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-sm ${checked && j === q.correct ? 'border-emerald-500' : checked && answers[i] === j ? 'border-red-500' : 'border-zinc-200 dark:border-zinc-800'}`}>
                      <input type="radio" name={`check-${loop}-${i}`} checked={answers[i] === j} disabled={checked} onChange={() => setAnswers((a) => ({ ...a, [i]: j }))} className="mt-1" />
                      <span>{o}</span>
                    </label>
                  ))}
                  {checked && <p className="text-xs muted">{q.explanation}</p>}
                </fieldset>
              ))}
              {!checked && <button type="button" className="btn-primary" disabled={Object.keys(answers).length < qs.length} onClick={check}>Check my understanding</button>}
              {checked && !passed && loop + 1 < MAX_LOOPS && (
                <Notice tone="warn"><p>{correct}/{qs.length} correct. Let's try a simpler explanation.</p><button type="button" className="btn-secondary mt-2" onClick={simpler}>Explain it more simply</button></Notice>
              )}
            </div>
          )}
          {qs.length === 0 && !finished && <button type="button" className="btn-primary" onClick={check}>Got it</button>}
          {finished === 'passed' && <Notice tone="success">Nice — {correct}/{qs.length} correct. Fundamentals for this topic are marked done on your roadmap.</Notice>}
          {finished === 'scheduled' && <Notice tone="warn">Still tricky — that's normal. This topic is scheduled for a spaced review tomorrow; you can move on now.</Notice>}
        </>
      )}
    </section>
  )
}
