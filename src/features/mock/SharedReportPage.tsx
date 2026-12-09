import { Link, useSearchParams } from 'react-router'
import { decodeShared } from '../../services/mock'
import { ErrorState } from '../../components/ui'
import { ReportView } from './ReportView'

/** Public, read-only view of a shared report. The report lives entirely in the link — no server stores it. */
export function SharedReportPage() {
  const [params] = useSearchParams()
  const data = decodeShared(params.get('d') ?? '')
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-semibold"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-7" />Java Interview Arena · shared report</span>
        <Link to="/" className="btn-secondary">Open the app</Link>
      </header>
      {data ? <ReportView data={data} /> : <ErrorState title="Invalid link" message="This report link is incomplete or corrupted." />}
    </main>
  )
}
