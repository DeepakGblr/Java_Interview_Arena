import { Link } from 'react-router'
import { NAV_GROUPS, NAV_ITEMS } from '../../app/navigation'
import { PageHeader } from '../../components/PageHeader'

export function MorePage() {
  return (
    <>
      <PageHeader title="All pages" />
      <div className="space-y-5">
        {NAV_GROUPS.map((group) => (
          <section key={group} aria-labelledby={`more-${group}`}>
            <h2 id={`more-${group}`} className="mb-2 text-xs font-semibold uppercase tracking-wider muted">{group}</h2>
            <ul className="card divide-y divide-zinc-200 p-0 dark:divide-zinc-800">
              {NAV_ITEMS.filter((i) => i.group === group).map(({ path, label, icon: Icon, summary }) => (
                <li key={path}>
                  <Link to={path} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    <Icon className="size-4 shrink-0 text-accent-500" aria-hidden="true" />
                    <span className="min-w-0"><span className="block text-sm font-medium">{label}</span><span className="block truncate text-xs muted">{summary}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" description="That address doesn't match any page." />
      <Link to="/" className="btn-secondary">Go to dashboard</Link>
    </>
  )
}
