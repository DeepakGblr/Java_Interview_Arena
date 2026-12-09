import { NavLink, Outlet, useLocation } from 'react-router'
import { Bot, MoreHorizontal } from 'lucide-react'
import { NAV_GROUPS, NAV_ITEMS } from './navigation'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAiStatus } from '../hooks/useData'

const linkBase = 'flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
const linkActive = 'bg-accent-500/10 text-accent-700 dark:bg-accent-500/15 dark:text-accent-400'

function Brand() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-7" />
      Interview Arena
    </span>
  )
}

function AiPill() {
  const ai = useAiStatus()
  if (ai.loading) return null
  return (
    <NavLink to="/settings" className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60">
      <Bot className={`size-4 ${ai.connected ? 'text-emerald-500' : 'text-zinc-400'}`} aria-hidden="true" />
      <span className="min-w-0">
        <span className="block font-medium">{ai.connected ? 'AI connected' : 'AI not connected'}</span>
        <span className="block truncate muted">{ai.connected ? `${ai.providerName} · ${ai.auto ? `Auto${ai.activeModel ? ` (${ai.activeModel})` : ''}` : ai.model}` : 'Connect an AI provider'}</span>
      </span>
    </NavLink>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const mobileItems = NAV_ITEMS.filter((i) => i.mobile)
  const inMore = !mobileItems.some((i) => (i.path === '/' ? pathname === '/' : pathname.startsWith(i.path)))

  return (
    <div className="min-h-dvh md:flex">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }} className="sr-only z-50 rounded bg-accent-500 px-3 py-2 text-zinc-950 focus:not-sr-only focus:fixed focus:left-2 focus:top-2">Skip to content</a>

      <aside className="hidden w-64 shrink-0 border-r border-zinc-200 bg-white md:sticky md:top-0 md:flex md:h-dvh md:flex-col dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex h-16 items-center justify-between px-4"><Brand /><ThemeToggle /></div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV_GROUPS.map((group) => (
            <div key={group} className="mt-4">
              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-400">{group}</p>
              <ul className="space-y-0.5">
                {NAV_ITEMS.filter((i) => i.group === group).map(({ path, label, icon: Icon }) => (
                  <li key={path}>
                    <NavLink to={path} end={path === '/'} className={({ isActive }) => `${linkBase} ${isActive ? linkActive : ''}`}>
                      <Icon className="size-4 shrink-0" aria-hidden="true" /><span className="truncate">{label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-zinc-200 p-3 dark:border-zinc-800"><AiPill /></div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200 bg-white/90 px-4 backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/90">
          <Brand /><ThemeToggle />
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 outline-none sm:px-6 md:pb-10 lg:px-8">
          <Outlet />
        </main>
      </div>

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/95">
        <ul className="grid grid-cols-5">
          {mobileItems.map(({ path, label, icon: Icon }) => (
            <li key={path}>
              <NavLink to={path} end={path === '/'} className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive ? 'text-accent-600 dark:text-accent-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
                <Icon className="size-5" aria-hidden="true" /><span className="max-w-full truncate px-1">{label.split(' ')[0]}</span>
              </NavLink>
            </li>
          ))}
          <li>
            <NavLink to="/more" aria-current={inMore ? 'page' : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${inMore ? 'text-accent-600 dark:text-accent-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
              <MoreHorizontal className="size-5" aria-hidden="true" />More
            </NavLink>
          </li>
        </ul>
      </nav>
    </div>
  )
}
