import type {
  CodingPayload, LevelCode, MachineCodingPayload, Question, QuestionType, ScenarioPayload, SpringLabPayload,
} from '../../domain/types'
import { subjectOfTopic } from '../syllabus'

/** Seed questions are curated and verified; ids are stable so attempts can reference them across exports. */
export type SeedQuestion = Omit<Question, 'contentHash' | 'createdAt' | 'source' | 'verification'>
type D = 1 | 2 | 3 | 4 | 5

const base = (id: string, topicCode: string, type: QuestionType, level: LevelCode, difficulty: D, title: string, body: string) => ({
  id: `seed-${id}`, topicCode, subjectCode: subjectOfTopic(topicCode), type, level, difficulty, title, body,
})
const titleOf = (q: string) => {
  const first = q.split('\n')[0]!.replace(/[`*]/g, '')
  return first.length > 90 ? `${first.slice(0, 87)}…` : first
}

export function mcq(id: string, topic: string, level: LevelCode, d: D, question: string, options: [string, string, string, string],
  correct: number | number[], explanations: [string, string, string, string], code?: string): SeedQuestion {
  const correctArr = Array.isArray(correct) ? correct : [correct]
  return {
    ...base(id, topic, 'MCQ', level, d, titleOf(question), question + (correctArr.length > 1 ? '\n\n*Select all that apply.*' : '')),
    payload: { kind: 'MCQ', options, correct: correctArr, optionExplanations: explanations, ...(code ? { code } : {}) },
    idealAnswer: correctArr.map((c) => `**${options[c]}** — ${explanations[c]}`).join('\n\n'),
  }
}

export function output(id: string, topic: string, level: LevelCode, d: D, title: string, code: string, expectedOutput: string, explanation: string): SeedQuestion {
  return {
    ...base(id, topic, 'OUTPUT_PREDICTION', level, d, title, 'What does this program print? Type the exact output.'),
    payload: { kind: 'OUTPUT_PREDICTION', code, expectedOutput },
    idealAnswer: `\`\`\`\n${expectedOutput}\n\`\`\`\n\n${explanation}`,
  }
}

export function text(id: string, type: 'CONCEPTUAL' | 'BEHAVIOURAL', topic: string, level: LevelCode, d: D, title: string, body: string,
  idealAnswer: string, rubricFocus: string[], hints: string[]): SeedQuestion {
  return { ...base(id, topic, type, level, d, title, body), payload: { kind: type }, idealAnswer, rubricFocus, hints }
}

export function scenario(id: string, topic: string, level: LevelCode, d: D, title: string, body: string,
  artifacts: ScenarioPayload['artifacts'], idealAnswer: string, rubricFocus: string[], hints: string[]): SeedQuestion {
  return { ...base(id, topic, 'SCENARIO', level, d, title, body), payload: { kind: 'SCENARIO', artifacts }, idealAnswer, rubricFocus, hints }
}

export function design(id: string, topic: string, level: LevelCode, d: D, title: string, body: string, requirements: string[], scale: string,
  idealAnswer: string, rubricFocus: string[], hints: string[]): SeedQuestion {
  return { ...base(id, topic, 'SYSTEM_DESIGN', level, d, title, body), payload: { kind: 'SYSTEM_DESIGN', requirements, scale }, idealAnswer, rubricFocus, hints }
}

export function coding(id: string, topic: string, level: LevelCode, d: D, title: string, body: string,
  p: Omit<CodingPayload, 'kind' | 'starterCode'> & { starterCode?: string }, referenceSolution: string, hints: string[]): SeedQuestion {
  const starterCode = p.starterCode ?? `import java.util.*;\n\nclass Solution {\n    ${p.signature} {\n        // TODO\n        throw new UnsupportedOperationException("TODO");\n    }\n}\n`
  return {
    ...base(id, topic, 'CODING', level, d, title, body),
    payload: { kind: 'CODING', ...p, starterCode },
    idealAnswer: `\`\`\`java\n${referenceSolution.trim()}\n\`\`\`\n\nExpected complexity: ${p.expectedComplexity}. Pattern: ${p.pattern}.`,
    hints,
    referenceSolution,
  }
}

export function machineCoding(id: string, topic: string, level: LevelCode, d: D, title: string, body: string,
  p: Omit<MachineCodingPayload, 'kind'>, idealAnswer: string, rubricFocus: string[], hints: string[]): SeedQuestion {
  return { ...base(id, topic, 'MACHINE_CODING', level, d, title, body), payload: { kind: 'MACHINE_CODING', ...p }, idealAnswer, rubricFocus, hints }
}

export function springLab(id: string, topic: string, level: LevelCode, d: D, title: string, body: string,
  p: Omit<SpringLabPayload, 'kind'>, idealAnswer: string, hints: string[]): SeedQuestion {
  return { ...base(id, topic, 'SPRING_LAB', level, d, title, body), payload: { kind: 'SPRING_LAB', ...p }, idealAnswer, hints }
}
