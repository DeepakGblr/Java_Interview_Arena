import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { Question } from '../../domain/types'
import { getQuestion } from '../../services/bank'
import { useAiStatus } from '../../hooks/useData'
import { useLearner } from '../../hooks/useLearner'
import { PageHeader } from '../../components/PageHeader'
import { QuestionRunner } from '../practice/QuestionRunner'
import { LabList } from './LabList'

export function DebuggingLabPage() {
  const [params, setParams] = useSearchParams()
  const learner = useLearner()
  const ai = useAiStatus()
  const [q, setQ] = useState<Question | null>(null)
  useEffect(() => { const id = params.get('q'); if (id) void getQuestion(id).then((x) => setQ(x ?? null)) }, [params])
  return (
    <>
      <PageHeader title="Scenario & Debugging Lab" description="Production incidents with logs, metrics and thread dumps. Diagnose the root cause and propose fixes, like an on-call engineer."
        actions={q ? <button type="button" className="btn-secondary" onClick={() => { setQ(null); setParams({}) }}>All incidents</button> : undefined} />
      {q ? <QuestionRunner key={q.id} question={q} level={learner.level} sessionKind="LAB" aiConnected={ai.connected} /> : <LabList type="SCENARIO" generateLabel="Generate a new incident on" onSelect={(x) => { setQ(x); setParams({ q: x.id }) }} />}
    </>
  )
}
