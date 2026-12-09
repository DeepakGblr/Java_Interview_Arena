export interface SourceFile { path: string; content: string }
export interface JavaRunRequest { files: SourceFile[]; mainClass: string | null; timeoutMs: number }
export type JavaRunStatus = 'OK' | 'COMPILE_ERROR' | 'RUNTIME_ERROR' | 'TIMEOUT' | 'UNAVAILABLE'
export interface JavaRunResult {
  status: JavaRunStatus
  compileOutput: string
  stdout: string
  exitCode: number | null
  durationMs: number
  detail?: string
}
export interface JavaExecutor {
  readonly name: string
  available(): Promise<boolean>
  run(req: JavaRunRequest): Promise<JavaRunResult>
}
