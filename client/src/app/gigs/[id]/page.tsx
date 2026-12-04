import { Suspense } from 'react'
import { GigDetailsClient } from '@/components/gig-details-client'

export default function GigDetailsPage() {
  return (
    <Suspense fallback={<main className="dashboard-shell"><p className="dashboard-loading">Loading…</p></main>}>
      <GigDetailsClient />
    </Suspense>
  )
}
