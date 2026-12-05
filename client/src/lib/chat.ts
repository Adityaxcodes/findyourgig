import type { GigStatus } from './gigs'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export interface ChatParticipant {
  id: string
  fullName: string
  profilePhotoUrl: string | null
}

export interface ChatMessage {
  id: string
  conversationId: string
  senderId: string
  body: string
  createdAt: string
  readAt: string | null
  // Client-only optimistic delivery state
  localStatus?: 'sending' | 'sent' | 'failed'
  localId?: string
}

export interface ConversationSummary {
  id: string
  gigId: string
  gigTitle: string
  gigStatus: GigStatus | string
  gigPaymentType?: string
  gigPaymentAmount?: string | null
  creatorId: string
  workerId: string
  currentUserRole: 'creator' | 'worker'
  isBlockedByMe?: boolean
  isBlockedEitherWay?: boolean
  otherParticipant: ChatParticipant
  lastMessage: {
    id: string
    senderId: string
    body: string
    createdAt: string
    readAt: string | null
  } | null
  lastActivityAt: string
  unreadCount: number
  createdAt: string
  updatedAt: string
}

export interface MessagesPage {
  messages: ChatMessage[]
  nextCursor: string | null
  hasMore: boolean
}

function extractApiError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const err = (payload as { error?: unknown }).error
    if (typeof err === 'string') return err
    if (err && typeof err === 'object' && 'message' in err) {
      return String((err as { message?: unknown }).message || fallback)
    }
  }
  return fallback
}

export async function createOrGetConversation(
  accessToken: string,
  gigId: string
): Promise<ConversationSummary> {
  const res = await fetch(`${API_BASE_URL}/api/conversations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ gigId }),
  })

  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !payload?.data) {
    throw new Error(extractApiError(payload, 'Failed to start conversation.'))
  }

  return payload.data as ConversationSummary
}

export async function fetchConversations(
  accessToken: string
): Promise<ConversationSummary[]> {
  const res = await fetch(`${API_BASE_URL}/api/conversations`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: 'no-store',
  })

  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !Array.isArray(payload?.data)) {
    throw new Error(extractApiError(payload, 'Failed to load conversations.'))
  }

  return payload.data as ConversationSummary[]
}

export async function fetchConversationById(
  accessToken: string,
  conversationId: string
): Promise<ConversationSummary> {
  const res = await fetch(`${API_BASE_URL}/api/conversations/${conversationId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: 'no-store',
  })

  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !payload?.data) {
    throw new Error(extractApiError(payload, 'Failed to load conversation.'))
  }

  return payload.data as ConversationSummary
}

export async function fetchConversationMessages(
  accessToken: string,
  conversationId: string,
  cursor?: string,
  limit = 30
): Promise<MessagesPage> {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  params.set('limit', String(limit))

  const res = await fetch(
    `${API_BASE_URL}/api/conversations/${conversationId}/messages?${params.toString()}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    }
  )

  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !payload?.data) {
    throw new Error(extractApiError(payload, 'Failed to load messages.'))
  }

  return payload.data as MessagesPage
}

export async function sendConversationMessage(
  accessToken: string,
  conversationId: string,
  body: string
): Promise<ChatMessage> {
  const res = await fetch(
    `${API_BASE_URL}/api/conversations/${conversationId}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ body }),
    }
  )

  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !payload?.data) {
    throw new Error(extractApiError(payload, 'Failed to send message.'))
  }

  return payload.data as ChatMessage
}

export async function markConversationAsRead(
  accessToken: string,
  conversationId: string
): Promise<{ conversationId: string; markedCount: number; readAt: string }> {
  const res = await fetch(
    `${API_BASE_URL}/api/conversations/${conversationId}/read`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  )

  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !payload?.data) {
    throw new Error(extractApiError(payload, 'Failed to mark messages as read.'))
  }

  return payload.data
}
