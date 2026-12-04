import { Suspense } from 'react'
import { ChatClient } from '@/components/chat-client'

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <main className="dashboard-shell">
          <p className="dashboard-loading">Loading messages…</p>
        </main>
      }
    >
      <ChatClient />
    </Suspense>
  )
}
