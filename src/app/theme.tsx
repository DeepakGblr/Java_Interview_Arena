import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type ThemeMode = 'dark' | 'light' | 'system'
export type Accent = 'amber' | 'blue' | 'emerald' | 'violet' | 'rose'
export const ACCENTS: { id: Accent; label: string; swatch: string }[] = [
  { id: 'amber', label: 'Amber', swatch: '#f59e0b' },
  { id: 'blue', label: 'Blue', swatch: '#3b82f6' },
  { id: 'emerald', label: 'Emerald', swatch: '#10b981' },
  { id: 'violet', label: 'Violet', swatch: '#8b5cf6' },
  { id: 'rose', label: 'Rose', swatch: '#f43f5e' },
]

const read = <T extends string>(key: string, fallback: T): T => {
  try { return (localStorage.getItem(key) as T | null) ?? fallback } catch { return fallback }
}
const write = (key: string, v: string) => { try { localStorage.setItem(key, v) } catch { /* storage unavailable */ } }

interface ThemeContextValue {
  mode: ThemeMode
  resolved: 'dark' | 'light'
  accent: Accent
  setMode: (m: ThemeMode) => void
  setAccent: (a: Accent) => void
  toggleTheme: () => void
}
const ThemeContext = createContext<ThemeContextValue | null>(null)

const systemDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => read<ThemeMode>('arena.theme', 'dark'))
  const [accent, setAccentState] = useState<Accent>(() => read<Accent>('arena.accent', 'amber'))
  const [sysDark, setSysDark] = useState(systemDark)

  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const on = () => setSysDark(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])

  const resolved: 'dark' | 'light' = mode === 'system' ? (sysDark ? 'dark' : 'light') : mode
  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark')
    document.documentElement.dataset.accent = accent
  }, [resolved, accent])

  const setMode = useCallback((m: ThemeMode) => { setModeState(m); write('arena.theme', m) }, [])
  const setAccent = useCallback((a: Accent) => { setAccentState(a); write('arena.accent', a) }, [])
  const toggleTheme = useCallback(() => setMode(resolved === 'dark' ? 'light' : 'dark'), [resolved, setMode])

  return <ThemeContext value={{ mode, resolved, accent, setMode, setAccent, toggleTheme }}>{children}</ThemeContext>
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
