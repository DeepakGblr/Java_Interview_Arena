import type { JavaExecutor, JavaRunRequest, JavaRunResult } from './types'

/**
 * Runs Java 21 in the browser with CheerpJ 5, inside a hidden same-origin iframe (public/runner.html).
 * The iframe is destroyed on timeout, which is the only reliable way to stop an infinite loop.
 */
const INIT_TIMEOUT_MS = 120_000

type RunnerMessage =
  | { type: 'ready' }
  | { type: 'unavailable'; reason: string }
  | { type: 'result'; id: number; result: JavaRunResult }

export class CheerpJExecutor implements JavaExecutor {
  readonly name = 'CheerpJ (Java 21, in your browser)'
  private iframe: HTMLIFrameElement | null = null
  private ready: Promise<boolean> | null = null
  private lastError = ''
  private seq = 0
  private pending = new Map<number, (r: JavaRunResult) => void>()

  constructor(private readonly runnerUrl = `${import.meta.env.BASE_URL}runner.html`) {}

  get unavailableReason() { return this.lastError }

  available(): Promise<boolean> {
    if (!this.ready) this.ready = this.boot()
    return this.ready
  }

  private boot(): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const iframe = document.createElement('iframe')
      iframe.title = 'Java runtime'
      iframe.setAttribute('aria-hidden', 'true')
      iframe.tabIndex = -1
      Object.assign(iframe.style, { position: 'fixed', width: '1px', height: '1px', left: '-10px', top: '-10px', opacity: '0', border: '0' })
      iframe.src = this.runnerUrl
      const timer = setTimeout(() => {
        this.lastError = 'The Java runtime did not load in time (slow connection or blocked CDN).'
        cleanup(false)
      }, INIT_TIMEOUT_MS)
      const onMessage = (e: MessageEvent<RunnerMessage>) => {
        if (e.source !== iframe.contentWindow) return
        const m = e.data
        if (m.type === 'ready') cleanup(true)
        else if (m.type === 'unavailable') { this.lastError = m.reason; cleanup(false) }
        else if (m.type === 'result') { this.pending.get(m.id)?.(m.result); this.pending.delete(m.id) }
      }
      const cleanup = (ok: boolean) => {
        clearTimeout(timer)
        if (!ok) {
          window.removeEventListener('message', onMessage)
          iframe.remove()
          this.iframe = null
        }
        resolve(ok)
      }
      window.addEventListener('message', onMessage)
      document.body.appendChild(iframe)
      this.iframe = iframe
    })
  }

  /** Forget a failed boot so the user can retry (Settings → Java runtime). */
  reset() {
    this.iframe?.remove()
    this.iframe = null
    this.ready = null
    for (const resolve of this.pending.values()) resolve(unavailable('Runtime restarted'))
    this.pending.clear()
  }

  async run(req: JavaRunRequest): Promise<JavaRunResult> {
    if (!(await this.available()) || !this.iframe?.contentWindow) return unavailable(this.lastError || 'Java runtime unavailable')
    const id = ++this.seq
    const started = performance.now()
    return new Promise<JavaRunResult>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        this.reset() // kill the runaway program; next run boots a fresh runtime
        resolve({ status: 'TIMEOUT', compileOutput: '', stdout: '', exitCode: null, durationMs: performance.now() - started, detail: `Stopped after ${req.timeoutMs} ms` })
      }, req.timeoutMs + 15_000) // + compile time allowance
      this.pending.set(id, (r) => { clearTimeout(timer); resolve(r) })
      this.iframe!.contentWindow!.postMessage({ type: 'run', id, files: req.files, mainClass: req.mainClass, timeoutMs: req.timeoutMs }, location.origin)
    })
  }
}

const unavailable = (detail: string): JavaRunResult => ({ status: 'UNAVAILABLE', compileOutput: '', stdout: '', exitCode: null, durationMs: 0, detail })
