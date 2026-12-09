import { afterEach, vi } from 'vitest'

const isDom = typeof window !== 'undefined'
if (isDom) {
  await import('@testing-library/jest-dom/vitest')
  // @ts-expect-error -- the package's exports map hides its .d.ts
  await import('fake-indexeddb/auto')
}

afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (isDom) {
    const { cleanup } = await import('@testing-library/react')
    cleanup()
    localStorage.clear()
    sessionStorage.clear()
    document.documentElement.classList.add('dark')
  }
})
