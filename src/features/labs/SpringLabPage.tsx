import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { Question } from '../../domain/types'
import { getQuestion } from '../../services/bank'
import { useLearner } from '../../hooks/useLearner'
import { PageHeader } from '../../components/PageHeader'
import { LabList } from './LabList'
import { ProjectRunner } from './ProjectRunner'

const SPRING_SUBJECTS = ['SPRING_FRAMEWORK', 'SPRING_BOOT', 'SPRING_SECURITY', 'JPA_HIBERNATE']

export function SpringLabPage() {
  const [params, setParams] = useSearchParams()
  const learner = useLearner()
  const [q, setQ] = useState<Question | null>(null)
  useEffect(() => { const id = params.get('q'); if (id) void getQuestion(id).then((x) => setQ(x ?? null)) }, [params])
  return (
    <>
      <PageHeader title="Spring Boot Lab" description="Fix or finish realistic Spring Boot 4 code: transactions, validation, security, JPA. Graded by AI review against the failing tests (Spring can't run in a browser)."
        actions={q ? <button type="button" className="btn-secondary" onClick={() => { setQ(null); setParams({}) }}>All labs</button> : undefined} />
      {q ? <ProjectRunner key={q.id} question={q} level={learner.level} sessionKind="LAB" timed={false} /> : <LabList type="SPRING_LAB" topicFilter={(c) => SPRING_SUBJECTS.includes(c.split('.')[0]!)} generateLabel="Generate a new Spring lab on" onSelect={(x) => { setQ(x); setParams({ q: x.id }) }} />}
    </>
  )
}
