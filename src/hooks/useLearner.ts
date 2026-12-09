import type { LevelCode, TrackCode } from '../domain/types'
import { levelForYoe } from '../data/levels'
import { useProfile } from './useData'

/** The level and track everything is graded against (defaults until onboarding is done). */
export function useLearner(): { loading: boolean; level: LevelCode; track: TrackCode; onboarded: boolean; name: string | null } {
  const profile = useProfile()
  if (profile === undefined) return { loading: true, level: 'L2', track: 'PRODUCT', onboarded: false, name: null }
  if (!profile) return { loading: false, level: 'L2', track: 'PRODUCT', onboarded: false, name: null }
  return {
    loading: false,
    level: profile.currentLevel ?? levelForYoe(profile.yearsOfExperience),
    track: profile.targetTrack,
    onboarded: profile.onboardingCompleted,
    name: profile.displayName,
  }
}
