import type { CodeRunSummary, CodingPayload } from '../domain/types'
import type { JavaRunResult, SourceFile } from './types'

/**
 * Builds a Main class that calls the candidate's Solution method once per test case and prints one
 * machine-readable line per case. Results are compared with Objects.deepEquals (arrays, lists, boxed
 * primitives), or with a 1e-6 tolerance in 'double' mode. A fresh Solution is used per case.
 */
export function buildCodingHarness(p: CodingPayload): string {
  const cases = p.tests.map((t, i) => `    try {
      Object expected = (${t.expected});
      Object actual = new Solution().${p.methodName}(${t.args});
      System.out.println("@@CASE ${i} " + (same(expected, actual) ? "PASS" : "FAIL") + " " + show(actual) + " @@EXP " + show(expected));
    } catch (Throwable t) {
      System.out.println("@@CASE ${i} ERROR " + t);
    }`).join('\n')
  return `import java.util.*;

public class Main {
  static final boolean DOUBLE_MODE = ${p.compare === 'double'};

  static String show(Object o) {
    String s = Arrays.deepToString(new Object[] { o });
    return s.substring(1, s.length() - 1).replace('\\n', ' ');
  }

  static boolean same(Object a, Object b) {
    if (DOUBLE_MODE && a instanceof Number x && b instanceof Number y) {
      return Math.abs(x.doubleValue() - y.doubleValue()) < 1e-6;
    }
    return Objects.deepEquals(a, b);
  }

  public static void main(String[] args) {
${cases}
    System.out.println("@@DONE");
  }
}
`
}

export function codingFiles(p: CodingPayload, candidateSource: string): SourceFile[] {
  return [
    { path: 'Solution.java', content: candidateSource },
    { path: 'Main.java', content: buildCodingHarness(p) },
  ]
}

const CASE_RE = /^@@CASE (\d+) (PASS|FAIL|ERROR) ?(.*)$/

export function summariseCodingRun(p: CodingPayload, r: JavaRunResult): CodeRunSummary {
  const cases: CodeRunSummary['cases'] = []
  const stdout: string[] = []
  for (const line of r.stdout.split('\n')) {
    const m = CASE_RE.exec(line.trimEnd())
    if (!m) {
      if (line !== '@@DONE' && line.trim()) stdout.push(line)
      continue
    }
    const index = Number(m[1])
    const hidden = p.tests[index]?.hidden ?? false
    const [actual, expected] = (m[3] ?? '').split(' @@EXP ')
    cases.push({
      index, hidden, status: m[2] as 'PASS' | 'FAIL' | 'ERROR',
      actual: hidden ? '' : (actual ?? '').slice(0, 500),
      expected: hidden ? undefined : expected?.slice(0, 500),
    })
  }
  // cases that never printed (e.g. timeout or System.exit) count as errors
  for (let i = 0; i < p.tests.length; i++) {
    if (!cases.some((c) => c.index === i)) {
      cases.push({ index: i, hidden: p.tests[i]!.hidden, status: 'ERROR', actual: r.status === 'TIMEOUT' ? 'time limit exceeded' : 'no result' })
    }
  }
  cases.sort((a, b) => a.index - b.index)
  const passed = cases.filter((c) => c.status === 'PASS').length
  const hiddenCases = cases.filter((c) => c.hidden)
  return {
    compiled: r.status !== 'COMPILE_ERROR' && r.status !== 'UNAVAILABLE',
    compileOutput: r.compileOutput,
    passed,
    total: p.tests.length,
    hiddenPassed: hiddenCases.filter((c) => c.status === 'PASS').length,
    hiddenTotal: hiddenCases.length,
    cases,
    stdout: stdout.join('\n').slice(0, 4000),
    durationMs: r.durationMs,
    timedOut: r.status === 'TIMEOUT',
  }
}

/** Normalises program output for comparison: unify newlines, strip trailing spaces and trailing blank lines. */
export const normaliseOutput = (s: string) =>
  s.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n+$/, '')

export const outputsMatch = (a: string, b: string) => normaliseOutput(a) === normaliseOutput(b)

/** Derives the public class name to run from a file (package-qualified when a package is declared). */
export function mainClassOf(file: SourceFile): string {
  const cls = file.path.split('/').pop()!.replace(/\.java$/, '')
  const pkg = /^\s*package\s+([\w.]+)\s*;/m.exec(file.content)?.[1]
  return pkg ? `${pkg}.${cls}` : cls
}
