import type { SeedQuestion } from './helpers'
import { CORE_JAVA } from './coreJava'
import { ADVANCED_JAVA } from './advancedJava'
import { SPRING_BOOT, SPRING_FRAMEWORK, SPRING_SECURITY } from './spring'
import { JPA, SQL } from './data'
import { KAFKA, MICROSERVICES, SYSTEM_DESIGN } from './distributed'
import { AI_BACKEND, BEHAVIOURAL, CLOUD } from './other'
import { DSA } from './dsa'

/** Curated, vetted seed bank (§5.2.1): calibration, offline practice and fallback when AI is unavailable. */
export const SEED_QUESTIONS: SeedQuestion[] = [
  ...CORE_JAVA, ...ADVANCED_JAVA, ...SPRING_FRAMEWORK, ...SPRING_BOOT, ...SPRING_SECURITY,
  ...SQL, ...JPA, ...MICROSERVICES, ...KAFKA, ...SYSTEM_DESIGN, ...CLOUD, ...DSA, ...AI_BACKEND, ...BEHAVIOURAL,
]
