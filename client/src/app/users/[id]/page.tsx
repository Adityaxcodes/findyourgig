import { Suspense } from 'react'
import { PublicProfileClient } from '@/components/public-profile-client'

export default function PublicUserProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="dashboard-shell">
          <p className="dashboard-loading">Loading profile…</p>
        </main>
      }
    >
      <PublicProfileClient />
    </Suspense>
  )
}
