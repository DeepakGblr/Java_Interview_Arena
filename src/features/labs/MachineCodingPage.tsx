import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { Question } from '../../domain/types'
import { getQuestion } from '../../services/bank'
import { useLearner } from '../../hooks/useLearner'
import { PageHeader } from '../../components/PageHeader'
import { LabList } from './LabList'
import { ProjectRunner } from './ProjectRunner'

export function MachineCodingPage() {
  const [params, setParams] = useSearchParams()
  const learner = useLearner()
  const [q, setQ] = useState<Question | null>(null)
  useEffect(() => { const id = params.get('q'); if (id) void getQuestion(id).then((x) => setQ(x ?? null)) }, [params])
  return (
    <>
      <PageHeader title="Machine Coding Lab" description="60–120 minute LLD problems in a multi-file Java project. Compile and run your demo in the browser; AI reviews design, extensibility, SOLID and tests."
        actions={q ? <button type="button" className="btn-secondary" onClick={() => { setQ(null); setParams({}) }}>All problems</button> : undefined} />
      {q ? <ProjectRunner key={q.id} question={q} level={learner.level} sessionKind="LAB" /> : <LabList type="MACHINE_CODING" topicFilter={(c) => c === 'SYSTEM_DESIGN.LLD' || c === 'SYSTEM_DESIGN.SOLID_PATTERNS'} generateLabel="Generate a new machine-coding problem on" onSelect={(x) => { setQ(x); setParams({ q: x.id }) }} />}
    </>
  )
}
