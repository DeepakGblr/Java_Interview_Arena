import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { db } from '../../db/db'
import type { LevelCode, Question, QuestionType } from '../../domain/types'
import { levelNo } from '../../domain/types'
import { SUBJECTS, subjectOfTopic, topicByCode, TOPICS } from '../../data/syllabus'
import { useAiStatus } from '../../hooks/useData'
import { useLearner } from '../../hooks/useLearner'
import { getQuestion, pickQuestion } from '../../services/bank'
import { easierLevel, generateQuestion, harderLevel } from '../../services/generation'
import { PageHeader } from '../../components/PageHeader'
import { TeachingPanel } from '../../components/TeachingPanel'
import { AiRequired, EmptyState, LoadingBlock, Notice } from '../../components/ui'
import { QuestionRunner, type NavAction } from './QuestionRunner'

const PRACTICE_TYPES: { id: QuestionType | 'ANY'; label: string }[] = [
  { id: 'ANY', label: 'Any type' }, { id: 'MCQ', label: 'MCQ' }, { id: 'OUTPUT_PREDICTION', label: 'Output prediction' },
  { id: 'CONCEPTUAL', label: 'Conceptual' }, { id: 'SCENARIO', label: 'Scenario / debugging' }, { id: 'BEHAVIOURAL', label: 'Behavioural' },
]
const TEXT_TYPES: QuestionType[] = ['MCQ', 'OUTPUT_PREDICTION', 'CONCEPTUAL', 'SCENARIO', 'BEHAVIOURAL']

/** Picks a sensible type to generate for a topic when "Any" is selected. */
function typeForGeneration(topicCode: string, n: number): QuestionType {
  const subject = subjectOfTopic(topicCode)
  if (subject === 'BEHAVIOURAL') return 'BEHAVIOURAL'
  const rotation: QuestionType[] = subject === 'CORE_JAVA' || subject === 'ADVANCED_JAVA'
    ? ['MCQ', 'OUTPUT_PREDICTION', 'CONCEPTUAL', 'MCQ']
    : subject === 'DSA' ? ['MCQ', 'CONCEPTUAL'] : ['MCQ', 'CONCEPTUAL', 'SCENARIO']
  return rotation[n % rotation.length]!
}

type Criteria = { subject: string; topic: string; type: QuestionType | 'ANY'; source: 'BANK' | 'AI'; topics?: string[]; review?: boolean }

/** Remount on every distinct deep link (e.g. "Revise" links inside feedback point back to /practice). */
export function PracticePage() {
  const { search } = useLocation()
  return <PracticeSession key={search} />
}

function PracticeSession() {
  const [params, setParams] = useSearchParams()
  const learner = useLearner()
  const ai = useAiStatus()
  const initialTopic = params.get('topic') ?? ''
  const [criteria, setCriteria] = useState<Criteria>({
    subject: initialTopic ? subjectOfTopic(initialTopic) : '',
    topic: initialTopic,
    type: (params.get('type') as QuestionType | null) ?? 'ANY',
    source: 'BANK',
    topics: params.get('topics')?.split(',').filter((t) => topicByCode(t)),
    review: params.get('mode') === 'review',
  })
  const [question, setQuestion] = useState<Question | null>(null)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [teachOnly, setTeachOnly] = useState(params.get('teach') === '1' && !!initialTopic)
  const [difficulty, setDifficulty] = useState(3)
  const [levelOverride, setLevelOverride] = useState<LevelCode | null>(null)
  const seen = useRef(new Set<string>())
  const counter = useRef(0)
  const started = useRef(false)

  const gradeLevel = learner.level
  const selectLevel = (topicCode: string | undefined): LevelCode => {
    const t = topicCode ? topicByCode(topicCode) : undefined
    const base = levelOverride ?? gradeLevel
    return t && levelNo(t.minLevel) > levelNo(base) ? t.minLevel : base
  }

  const load = useCallback(async (action: NavAction | 'start', ctx?: { question: Question; answer: string }) => {
    setLoading(true); setNotice(null)
    try {
      let topic = criteria.topic || undefined
      if (criteria.review) {
        const due = (await db.reviews.where('dueAt').belowOrEqual(Date.now()).sortBy('dueAt'))
        topic = due[counter.current % Math.max(1, due.length)]?.topicCode
        if (!topic) { setNotice('No topics are due for review. Showing regular practice.'); setCriteria((c) => ({ ...c, review: false })) }
      } else if (criteria.topics?.length) {
        topic = criteria.topics[counter.current % criteria.topics.length]
      }
      counter.current++
      let d = difficulty
      let lvl = selectLevel(topic)
      if (action === 'harder' || action === 'easier') {
        const nxt = action === 'harder' ? harderLevel(lvl, d) : easierLevel(lvl, d)
        d = nxt.difficulty; lvl = nxt.level
        setDifficulty(d); setLevelOverride(nxt.level)
      }
      const types: QuestionType[] = criteria.type === 'ANY' ? TEXT_TYPES : [criteria.type]
      const wantsAi = action === 'variation' || action === 'followup' || (criteria.source === 'AI' && ai.connected)

      if (!wantsAi) {
        // closest level first; widen to any level of this topic before giving up (fundamentals for seniors)
        const crit = { topicCode: topic, subjectCode: !topic && criteria.subject ? criteria.subject : undefined, types, level: lvl, difficulty: d, excludeIds: seen.current }
        const q = (await pickQuestion({ ...crit, levelWindow: 2 })) ?? (await pickQuestion({ ...crit, levelWindow: 6 }))
        if (q) { seen.current.add(q.id); setQuestion(q); return }
        if (!ai.connected) { setNotice('No more unseen curated questions match. Connect an AI provider for unlimited AI-generated questions, or widen the filters.'); return }
      }
      if (!ai.connected) { setNotice('This needs AI. Connect an AI provider in Settings.'); return }
      const topicCode = topic ?? (criteria.subject ? SUBJECTS.find((s) => s.code === criteria.subject)!.topics[counter.current % SUBJECTS.find((s) => s.code === criteria.subject)!.topics.length]!.code : TOPICS.filter((t) => levelNo(t.minLevel) <= levelNo(gradeLevel))[Math.floor(Math.random() * 40)]!.code)
      const type = action === 'variation' || action === 'followup' ? (ctx!.question.type) : criteria.type === 'ANY' ? typeForGeneration(topicCode, counter.current) : criteria.type
      const res = await generateQuestion({
        type, topicCode, level: lvl, track: learner.track, difficulty: d,
        variationOf: action === 'variation' ? ctx?.question : undefined,
        followUpOf: action === 'followup' && ctx ? { question: ctx.question, answer: ctx.answer } : undefined,
      })
      if (res.ok) {
        seen.current.add(res.question.id); setQuestion(res.question)
        if (res.notes.length) setNotice(res.notes.join(' '))
        return
      }
      // graceful fallback to the seed bank (§13.3)
      const fb = await pickQuestion({ topicCode, types, level: lvl, excludeIds: seen.current, levelWindow: 3 })
      setNotice(`AI question unavailable: ${res.reason}${fb ? ' Showing a curated question instead.' : ''}`)
      if (fb) { seen.current.add(fb.id); setQuestion(fb) }
    } finally {
      setLoading(false)
    }
  }, [criteria, difficulty, ai.connected, learner.track, gradeLevel]) // eslint-disable-line react-hooks/exhaustive-deps

  // deep links: ?q=<id> re-attempt, ?topic=…, ?mode=review, ?topics=a,b
  useEffect(() => {
    if (learner.loading || ai.loading || started.current) return
    const qid = params.get('q')
    if (qid) { started.current = true; void getQuestion(qid).then((q) => { if (q) setQuestion(q) }); return }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time fetch for deep links on mount
    if ((initialTopic && !teachOnly) || criteria.review || criteria.topics?.length || params.get('mode') === 'reassess') { started.current = true; void load('start') }
  }, [learner.loading, ai.loading]) // eslint-disable-line react-hooks/exhaustive-deps

  const subject = SUBJECTS.find((s) => s.code === criteria.subject)

  return (
    <>
      <PageHeader title="Practice" description={`MCQs, output prediction, conceptual, scenario and behavioural questions — graded relative to ${gradeLevel}.`} />
      <form className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(e) => { e.preventDefault(); seen.current.clear(); setParams({}); setTeachOnly(false); void load('start') }}>
        <div>
          <label className="label" htmlFor="p-subject">Subject</label>
          <select id="p-subject" className="input" value={criteria.subject} onChange={(e) => setCriteria((c) => ({ ...c, subject: e.target.value, topic: '', topics: undefined, review: false }))}>
            <option value="">All subjects</option>
            {SUBJECTS.map((s) => <option key={s.code} value={s.code}>{s.letter}. {s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="p-topic">Topic</label>
          <select id="p-topic" className="input" value={criteria.topic} disabled={!subject} onChange={(e) => setCriteria((c) => ({ ...c, topic: e.target.value, topics: undefined, review: false }))}>
            <option value="">Any topic</option>
            {subject?.topics.map((t) => <option key={t.code} value={t.code}>{t.name} ({t.minLevel}+)</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="p-type">Type</label>
          <select id="p-type" className="input" value={criteria.type} onChange={(e) => setCriteria((c) => ({ ...c, type: e.target.value as Criteria['type'] }))}>
            {PRACTICE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="p-source">Questions from</label>
          <select id="p-source" className="input" value={criteria.source} onChange={(e) => setCriteria((c) => ({ ...c, source: e.target.value as Criteria['source'] }))}>
            <option value="BANK">Bank first, then AI</option>
            <option value="AI" disabled={!ai.connected}>Fresh AI question{ai.connected ? '' : ' (sign in)'}</option>
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="btn-primary w-full" disabled={loading}>{question ? 'New set' : 'Start'}</button>
        </div>
      </form>

      {criteria.review && <div className="mb-4"><Notice>Spaced review mode: questions from topics that are due.</Notice></div>}
      {criteria.topics?.length ? <div className="mb-4"><Notice>Targeted set from your job description: {criteria.topics.map((t) => topicByCode(t)?.name).join(', ')}.</Notice></div> : null}
      {!ai.loading && !ai.connected && <div className="mb-4"><AiRequired what="Unlimited questions and graded free-text feedback" /></div>}
      {notice && <div className="mb-4"><Notice tone="warn">{notice}</Notice></div>}

      {teachOnly && initialTopic && <TeachingPanel topicCode={initialTopic} level={gradeLevel} question={null} onClose={() => { setTeachOnly(false); void load('start') }} />}
      {!teachOnly && loading && !question && <LoadingBlock label={criteria.source === 'AI' ? 'Generating a question' : 'Loading a question'} lines={5} />}
      {!teachOnly && question && <QuestionRunner key={question.id} question={question} level={gradeLevel} sessionKind={criteria.review ? 'REVIEW' : params.get('mode') === 'reassess' ? 'ASSESSMENT' : 'PRACTICE'} aiConnected={ai.connected} onNavigate={(a, ctx) => void load(a, ctx)} navBusy={loading} />}
      {!teachOnly && !question && !loading && <EmptyState title="Pick a subject and press Start">Questions come from the curated bank first (works offline) and from AI when you are signed in.</EmptyState>}
    </>
  )
}
