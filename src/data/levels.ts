import type { LevelCode } from '../domain/types'

export interface LevelInfo { code: LevelCode; title: string; yoe: number; mustDemonstrate: string }

export const LEVEL_INFO: LevelInfo[] = [
  { code: 'L1', title: 'Junior Engineer', yoe: 1, mustDemonstrate: 'Core Java, OOP, collections, exceptions, basic SQL, Git, easy DSA' },
  { code: 'L2', title: 'Software Engineer', yoe: 2, mustDemonstrate: 'Streams/lambdas, generics, Spring Boot REST + JPA basics, testing (JUnit 5, Mockito), easy–medium DSA' },
  { code: 'L3', title: 'Software Engineer II', yoe: 3, mustDemonstrate: 'Spring internals (proxies, transactions, bean lifecycle), Security + JWT, SQL tuning, N+1, Docker, medium DSA, simple LLD' },
  { code: 'L4', title: 'Senior Software Engineer', yoe: 4, mustDemonstrate: 'Concurrency (executors, CompletableFuture, virtual threads), JMM, caching, Kafka basics, microservices patterns, LLD machine coding' },
  { code: 'L5', title: 'Senior Software Engineer II', yoe: 5, mustDemonstrate: 'Resilience, distributed transactions/Saga, Kafka semantics, observability, Kubernetes basics, HLD of common systems' },
  { code: 'L6', title: 'Staff / Tech Lead', yoe: 6, mustDemonstrate: 'Architecture trade-offs, CAP/consistency, sharding, event sourcing/CQRS, performance tuning, production incident handling' },
  { code: 'L7', title: 'Lead / Principal Engineer', yoe: 7, mustDemonstrate: 'System ownership, design reviews, migration strategy (Boot 3→4, monolith→modular), mentoring, cost/reliability trade-offs' },
]

export const levelInfo = (code: LevelCode) => LEVEL_INFO.find((l) => l.code === code)!
export const levelForYoe = (yoe: number): LevelCode => LEVEL_INFO[Math.min(6, Math.max(0, Math.round(yoe) - 1))]!.code
