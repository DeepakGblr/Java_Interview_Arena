import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { JavaExecutor, JavaRunRequest, JavaRunResult } from '../exec/types'

/** Node-only executor backed by a local JDK (tests + CI verification of the seed bank). */
export class LocalJdkExecutor implements JavaExecutor {
  readonly name = 'Local JDK'

  static detect(): boolean {
    try {
      execFileSync('javac', ['-version'], { stdio: 'ignore' })
      return true
    } catch {
      return false
    }
  }

  async available() { return LocalJdkExecutor.detect() }

  async run(req: JavaRunRequest): Promise<JavaRunResult> {
    const dir = mkdtempSync(join(tmpdir(), 'arena-'))
    const env = { ...process.env }
    delete env.JAVA_TOOL_OPTIONS
    delete env._JAVA_OPTIONS
    try {
      const paths = req.files.map((f) => {
        const p = join(dir, 'src', f.path)
        mkdirSync(dirname(p), { recursive: true })
        writeFileSync(p, f.content)
        return p
      })
      const t0 = Date.now()
      const c = spawnSync('javac', ['-d', join(dir, 'out'), '-encoding', 'UTF-8', '-proc:none', '-Xlint:none', ...paths], { encoding: 'utf8', env })
      const compileOutput = (c.stdout + c.stderr).trim()
      if (c.status !== 0) return { status: 'COMPILE_ERROR', compileOutput, stdout: '', exitCode: c.status, durationMs: Date.now() - t0 }
      if (!req.mainClass) return { status: 'OK', compileOutput, stdout: '', exitCode: 0, durationMs: Date.now() - t0 }
      const t1 = Date.now()
      const r = spawnSync('java', ['-Xmx256m', '-cp', join(dir, 'out'), req.mainClass], { encoding: 'utf8', timeout: req.timeoutMs, env })
      const timedOut = r.error && (r.error as NodeJS.ErrnoException).code === 'ETIMEDOUT'
      return {
        status: timedOut ? 'TIMEOUT' : r.status === 0 ? 'OK' : 'RUNTIME_ERROR',
        compileOutput,
        stdout: (r.stdout ?? '') + (r.status !== 0 ? r.stderr ?? '' : ''),
        exitCode: r.status,
        durationMs: Date.now() - t1,
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}
