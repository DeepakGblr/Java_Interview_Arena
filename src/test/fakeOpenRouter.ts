/**
 * Deterministic fake of the OpenRouter API (FakeAiProvider at the HTTP level). Used by Vitest and by the
 * Playwright E2E suite so no test needs a real key (master prompt §1.5). Pure TypeScript, no DOM.
 */

const feedback = (score = 7.5) => ({
  score, verdict: score >= 8.5 ? 'STRONG_HIRE' : score >= 7 ? 'HIRE' : score >= 5.5 ? 'LEAN_HIRE' : 'LEAN_NO', meetsLevelBar: score >= 7,
  rubricBreakdown: { conceptual: 8, accuracy: 8, depth: 7, practical: 7, edgeCases: 6, communication: 8 },
  correctPoints: ['Explained the core mechanism correctly'], missingConcepts: ['Did not discuss failure modes'], incorrectAssumptions: [],
  idealAnswer: 'A strong answer covers mechanism, trade-offs and a production example.', explanation: 'Good structure; add edge cases.',
  realWorldExample: 'Payment service retries with idempotency keys.', followUpQuestions: ['How would this behave under load?'],
  revisionTopics: [{ topicId: 'CORE_JAVA.HASHMAP', reason: 'Edge cases' }],
})

export const FAKE_FIXTURES: Record<string, (body: FakeBody) => unknown> = {
  answer_feedback: () => feedback(7.5),
  code_review: () => ({ ...feedback(8), timeComplexity: 'O(n)', spaceComplexity: 'O(n)', likelyPassesTests: true }),
  question_mcq: () => ({ title: 'Fake MCQ about HashMap resize', body: 'When does a HashMap resize?', code: null, options: ['At 75% load', 'Never', 'Every put', 'At 100%'], correct: [0], optionExplanations: ['Load factor 0.75', 'Wrong', 'Wrong', 'Wrong'], idealAnswer: 'At size > capacity × 0.75.', hints: ['Think load factor'], difficulty: 2 }),
  question_conceptual: () => ({ title: 'Fake conceptual: explain volatile', body: 'Explain what `volatile` guarantees in Java.', idealAnswer: 'Visibility and ordering (happens-before), not atomicity.', rubricFocus: ['visibility', 'happens-before', 'not atomic'], hints: ['Think visibility'], difficulty: 3 }),
  question_scenario: () => ({ title: 'Fake incident: pool exhaustion', body: 'Requests time out waiting for connections.', artifacts: [{ label: 'log', content: 'HikariPool-1 - Connection is not available' }], idealAnswer: 'Long transactions hold connections.', rubricFocus: ['pool metrics'], hints: ['Check pending'], difficulty: 3 }),
  question_behavioural: () => ({ title: 'Fake behavioural: ownership', body: 'Tell me about ownership.', idealAnswer: 'STAR with impact.', rubricFocus: ['STAR'], hints: ['Use numbers'], difficulty: 2 }),
  question_output_prediction: () => ({ title: 'Fake output: string concat', body: 'What does this print?', code: 'public class Main { public static void main(String[] a) { System.out.println(1 + 2 + "3"); } }', expectedOutput: '33', idealAnswer: 'Left-to-right: 1+2=3 then "3"+"3".', hints: ['Evaluation order'], difficulty: 1 }),
  teaching: () => ({
    plainExplanation: 'HashMap stores entries in buckets chosen by hash.', analogy: 'Like lockers numbered by your birthday.', internals: 'Array of nodes; treeify at 8.',
    executionFlow: ['hash the key', 'pick bucket', 'compare with equals'], javaCode: 'Map<String,Integer> m = new HashMap<>();', springUsage: '', productionUseCase: 'Caches keyed by id.',
    interviewerExpectations: 'Explain collisions and resize.', misconceptions: ['HashMap is thread-safe'],
    checkQuestions: [0, 1, 2].map((i) => ({ question: `Check ${i + 1}: default load factor?`, options: ['0.75', '0.5', '1.0', '2'], correct: 0, explanation: '0.75 by default.' })),
  }),
  hint: () => ({ hint: 'Consider what happens on a collision.' }),
  interview_turn: (b) => {
    const user = b.messages[b.messages.length - 1]?.content ?? ''
    const n = (user.match(/Q\d+:/g) ?? []).length
    return n >= 2 ? { action: 'END_ROUND', question: '', rationale: 'enough signal' } : { action: n === 1 ? 'FOLLOW_UP' : 'NEW_QUESTION', question: n === 1 ? 'Can you go deeper on the trade-offs?' : 'Explain how HashMap works internally.', rationale: 'probe' }
  },
  round_evaluation: () => ({ score: 7, verdict: 'HIRE', strengths: ['Clear explanations'], weaknesses: ['Shallow on concurrency'], summary: 'Solid round.' }),
  mock_report: () => ({ levelAssessment: 'Meets the bar for the target level.', strengths: ['Communication'], weaknesses: ['Concurrency depth'], readiness: 'Ready with minor gaps.', twoWeekPlan: Array.from({ length: 10 }, (_, i) => ({ day: i + 1, focus: 'Concurrency', tasks: ['Practise 5 questions'] })) }),
  resume_analysis: () => ({ atsScore: 72, summary: 'Solid backend resume.', strengths: ['Spring Boot experience'], missingKeywords: ['Kafka', 'Kubernetes'], quantifiedImpactSuggestions: [{ original: 'Improved performance', improved: 'Cut p99 latency by [X]%' }], redFlags: [], levelFit: 'Fits L3' }),
  jd_analysis: () => ({ title: 'Senior Java Engineer', company: 'Acme', seniority: 'Senior', summary: 'Backend role with Kafka.', requiredSkills: [{ skill: 'Kafka', importance: 'MUST' }], topicCodes: ['KAFKA_MESSAGING.KAFKA_BASICS', 'SPRING_BOOT.REST_DESIGN', 'NOT_A_TOPIC'] }),
  story_critique: () => ({ score: 7, structure: 8, ownership: 7, impact: 6, clarity: 8, feedback: 'Add numbers.', improvedVersion: 'Improved story [X]%', tags: ['Ownership', 'Bogus'], suggestedQuestions: ['Tell me about ownership'] }),
  design_followups: () => ({ followUps: ['How do you handle hot keys?', 'What happens when the cache fails?'] }),
}

export interface FakeBody { model: string; messages: { role: string; content: string }[]; response_format?: { type: string; json_schema?: { name: string } } }

export function fakeCompletion(body: FakeBody): unknown {
  const name = body.response_format?.json_schema?.name ?? 'answer_feedback'
  const make = FAKE_FIXTURES[name] ?? FAKE_FIXTURES.answer_feedback!
  return {
    id: 'fake', model: body.model,
    choices: [{ message: { role: 'assistant', content: JSON.stringify(make(body)) } }],
    usage: { prompt_tokens: 120, completion_tokens: 80, cost: 0.0001 },
  }
}

export const FAKE_MODELS = {
  data: [
    { id: 'google/gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', context_length: 1048576, supported_parameters: ['structured_outputs', 'response_format'], pricing: { prompt: '0.0000015', completion: '0.0000075' } },
    { id: 'meta/no-structured', name: 'No SO', context_length: 8000, supported_parameters: ['temperature'], pricing: { prompt: '0', completion: '0' } },
  ],
}

/** fetch-compatible handler for unit tests. */
export async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } })
  if (url.endsWith('/api/v1/models')) return json(FAKE_MODELS)
  if (url.endsWith('/api/v1/auth/keys')) return json({ key: 'sk-or-v1-fake-test-key' })
  if (url.endsWith('/api/v1/chat/completions')) return json(fakeCompletion(JSON.parse(String(init?.body)) as FakeBody))
  return json({ error: { message: 'not found' } }, 404)
}
