import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../app/theme'

export function ThemeToggle({ withLabel = false }: { withLabel?: boolean }) {
  const { resolved, toggleTheme } = useTheme()
  const next = resolved === 'dark' ? 'light' : 'dark'
  return (
    <button type="button" onClick={toggleTheme} aria-label={`Switch to ${next} theme`} className="btn-secondary min-w-10 px-2.5">
      {resolved === 'dark' ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
      {withLabel && <span>{next === 'light' ? 'Light theme' : 'Dark theme'}</span>}
    </button>
  )
}
