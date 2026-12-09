import type { LevelCode, RoundType, TrackCode } from '../domain/types'

export interface TrackRound { roundType: RoundType; durationMinutes: number; difficulty: number; minLevel?: LevelCode }
export interface TrackInfo {
  code: TrackCode
  name: string
  description: string
  minLevel: LevelCode
  rounds: TrackRound[]
  /** weights per round type, sum = 1 */
  readinessWeights: Partial<Record<RoundType, number>>
}

export const TRACK_INFO: TrackInfo[] = [
  {
    code: 'SERVICE', name: 'Service / IT consulting', minLevel: 'L1',
    description: 'Online test (MCQ + 1–2 easy coding problems), then a Core Java + Spring technical round, then managerial/HR.',
    rounds: [
      { roundType: 'ONLINE_TEST', durationMinutes: 60, difficulty: 2 },
      { roundType: 'CORE_JAVA', durationMinutes: 40, difficulty: 2 },
      { roundType: 'SPRING_BOOT', durationMinutes: 40, difficulty: 2 },
      { roundType: 'BEHAVIOURAL', durationMinutes: 30, difficulty: 2 },
    ],
    readinessWeights: { ONLINE_TEST: 0.25, CORE_JAVA: 0.3, SPRING_BOOT: 0.3, BEHAVIOURAL: 0.15 },
  },
  {
    code: 'PRODUCT', name: 'Product company / startup', minLevel: 'L2',
    description: 'DSA coding (LeetCode medium), machine coding / LLD (60–120 min), HLD for 4+ YOE, then hiring manager / culture.',
    rounds: [
      { roundType: 'DSA', durationMinutes: 60, difficulty: 3 },
      { roundType: 'MACHINE_CODING', durationMinutes: 90, difficulty: 3 },
      { roundType: 'SYSTEM_DESIGN', durationMinutes: 60, difficulty: 3, minLevel: 'L4' },
      { roundType: 'BEHAVIOURAL', durationMinutes: 45, difficulty: 3 },
    ],
    readinessWeights: { DSA: 0.3, MACHINE_CODING: 0.3, SYSTEM_DESIGN: 0.25, BEHAVIOURAL: 0.15 },
  },
  {
    code: 'FINTECH', name: 'Fintech / banking / GCC', minLevel: 'L3',
    description: 'Core Java + concurrency deep dive, Spring + SQL + transactions, system design with consistency/compliance, behavioural.',
    rounds: [
      { roundType: 'ADVANCED_JAVA', durationMinutes: 60, difficulty: 4 },
      { roundType: 'SQL_JPA', durationMinutes: 60, difficulty: 3 },
      { roundType: 'SYSTEM_DESIGN', durationMinutes: 60, difficulty: 4 },
      { roundType: 'BEHAVIOURAL', durationMinutes: 40, difficulty: 3 },
    ],
    readinessWeights: { ADVANCED_JAVA: 0.3, SQL_JPA: 0.3, SYSTEM_DESIGN: 0.25, BEHAVIOURAL: 0.15 },
  },
  {
    code: 'SENIOR', name: 'Senior / Lead (6–7 YOE)', minLevel: 'L6',
    description: 'Architecture deep dive on your own project, HLD, production incident walkthrough, leadership & mentoring behavioural.',
    rounds: [
      { roundType: 'PROJECT_DEEP_DIVE', durationMinutes: 60, difficulty: 5 },
      { roundType: 'SYSTEM_DESIGN', durationMinutes: 60, difficulty: 5 },
      { roundType: 'PRODUCTION_DEBUGGING', durationMinutes: 45, difficulty: 5 },
      { roundType: 'BEHAVIOURAL', durationMinutes: 45, difficulty: 5 },
    ],
    readinessWeights: { PROJECT_DEEP_DIVE: 0.25, SYSTEM_DESIGN: 0.3, PRODUCTION_DEBUGGING: 0.25, BEHAVIOURAL: 0.2 },
  },
]

export const trackInfo = (code: TrackCode) => TRACK_INFO.find((t) => t.code === code)!

/** Which syllabus subjects (or specific topics) evidence readiness for each round type. */
export const ROUND_EVIDENCE: Record<RoundType, string[]> = {
  ONLINE_TEST: ['CORE_JAVA', 'DSA', 'SQL_DATABASES'],
  CORE_JAVA: ['CORE_JAVA'],
  ADVANCED_JAVA: ['ADVANCED_JAVA'],
  SPRING_BOOT: ['SPRING_FRAMEWORK', 'SPRING_BOOT', 'SPRING_SECURITY'],
  SQL_JPA: ['SQL_DATABASES', 'JPA_HIBERNATE'],
  DSA: ['DSA'],
  MACHINE_CODING: ['SYSTEM_DESIGN.SOLID_PATTERNS', 'SYSTEM_DESIGN.LLD'],
  MICROSERVICES: ['MICROSERVICES'],
  KAFKA: ['KAFKA_MESSAGING'],
  SYSTEM_DESIGN: ['SYSTEM_DESIGN', 'MICROSERVICES', 'KAFKA_MESSAGING'],
  PRODUCTION_DEBUGGING: ['CLOUD_DEVOPS', 'ADVANCED_JAVA.PROFILING', 'ADVANCED_JAVA.GC', 'SQL_DATABASES.CONNECTION_POOL'],
  PROJECT_DEEP_DIVE: ['BEHAVIOURAL.PROJECT_DEEP_DIVE', 'MICROSERVICES', 'SYSTEM_DESIGN.CAP_CONSISTENCY'],
  BEHAVIOURAL: ['BEHAVIOURAL'],
}

export const ROUND_LABEL: Record<RoundType, string> = {
  ONLINE_TEST: 'Online test', CORE_JAVA: 'Core Java', ADVANCED_JAVA: 'Advanced Java & concurrency',
  SPRING_BOOT: 'Spring Boot', SQL_JPA: 'SQL & JPA', DSA: 'DSA coding', MACHINE_CODING: 'Machine coding / LLD',
  MICROSERVICES: 'Microservices', KAFKA: 'Kafka', SYSTEM_DESIGN: 'System design (HLD)',
  PRODUCTION_DEBUGGING: 'Production debugging', PROJECT_DEEP_DIVE: 'Project deep-dive', BEHAVIOURAL: 'Behavioural',
}

export const roundsFor = (track: TrackCode, level: LevelCode) => {
  const n = Number(level.slice(1))
  return trackInfo(track).rounds.filter((r) => !r.minLevel || Number(r.minLevel.slice(1)) <= n)
}
