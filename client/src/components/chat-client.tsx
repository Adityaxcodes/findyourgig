'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  AlertCircle,
  ArrowLeft,
  ExternalLink,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  User,
  WifiOff,
} from 'lucide-react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import {
  fetchConversationById,
  fetchConversationMessages,
  fetchConversations,
  markConversationAsRead,
  sendConversationMessage,
  type ChatMessage,
  type ConversationSummary,
} from '@/lib/chat'
import { GIG_STATUS_LABELS, type GigStatus } from '@/lib/gigs'
import { SafetyActions } from '@/components/safety-actions'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

const MAX_MESSAGE_LENGTH = 2000

function formatActivityTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()

  if (isYesterday) return 'Yesterday'

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function mapRealtimeRowToMessage(row: Record<string, unknown>): ChatMessage | null {
  if (
    typeof row.id !== 'string' ||
    typeof row.conversation_id !== 'string' ||
    typeof row.sender_id !== 'string' ||
    typeof row.body !== 'string' ||
    typeof row.created_at !== 'string'
  ) {
    return null
  }
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: row.created_at,
    readAt: typeof row.read_at === 'string' ? row.read_at : null,
    localStatus: 'sent',
  }
}

function mergeMessagesChronologically(
  existing: ChatMessage[],
  incoming: ChatMessage[]
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>()
  const localOnly: ChatMessage[] = []

  for (const msg of existing) {
    if (msg.localStatus === 'sending' || msg.localStatus === 'failed') {
      localOnly.push(msg)
    } else {
      byId.set(msg.id, msg)
    }
  }

  for (const msg of incoming) {
    byId.set(msg.id, { ...msg, localStatus: 'sent' })
  }

  const serverMessages = Array.from(byId.values()).sort((a, b) => {
    const timeDiff =
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    if (timeDiff !== 0) return timeDiff
    return a.id.localeCompare(b.id)
  })

  return [...serverMessages, ...localOnly]
}

export function ChatClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const selectedConversationId = searchParams.get('conversation')

  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)

  // Inbox state
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [inboxLoading, setInboxLoading] = useState(true)
  const [inboxError, setInboxError] = useState<string | null>(null)

  // Active conversation state
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [messagesError, setMessagesError] = useState<string | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)

  // Composer state
  const [draft, setDraft] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Realtime status
  const [realtimeStatus, setRealtimeStatus] = useState<
    'connecting' | 'connected' | 'reconnecting'
  >('connecting')

  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const messagesContainerRef = useRef<HTMLDivElement | null>(null)
  const activeConvIdRef = useRef<string | null>(selectedConversationId)
  const currentUserIdRef = useRef<string | null>(currentUserId)
  const accessTokenRef = useRef<string | null>(accessToken)
  const hadDisconnectRef = useRef(false)

  useEffect(() => {
    activeConvIdRef.current = selectedConversationId
  }, [selectedConversationId])

  useEffect(() => {
    currentUserIdRef.current = currentUserId
  }, [currentUserId])

  useEffect(() => {
    accessTokenRef.current = accessToken
  }, [accessToken])

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId]
  )

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior })
    })
  }, [])

  const getFreshToken = useCallback(async (): Promise<string | null> => {
    const supabase = getSupabaseBrowserClient()
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (!session) {
      router.replace('/login?redirectedFrom=/chat')
      return null
    }
    setAccessToken(session.access_token)
    setCurrentUserId(session.user.id)
    return session.access_token
  }, [router])

  const loadInbox = useCallback(
    async (silent = false) => {
      if (!silent) {
        setInboxLoading(true)
        setInboxError(null)
      }

      try {
        const token = await getFreshToken()
        if (!token) return

        const list = await fetchConversations(token)

        // If deep-linked conversation isn't in list yet (e.g. newly created), fetch it
        const targetId = activeConvIdRef.current
        if (targetId && !list.some((c) => c.id === targetId)) {
          try {
            const single = await fetchConversationById(token, targetId)
            setConversations([single, ...list])
          } catch {
            setConversations(list)
          }
        } else {
          setConversations(list)
        }
      } catch (err) {
        if (!silent) {
          setInboxError(
            err instanceof Error ? err.message : 'Failed to load conversations.'
          )
        }
      } finally {
        if (!silent) setInboxLoading(false)
      }
    },
    [getFreshToken]
  )

  const markAsReadSafe = useCallback(
    async (conversationId: string) => {
      try {
        const token = accessTokenRef.current ?? (await getFreshToken())
        if (!token) return

        await markConversationAsRead(token, conversationId)
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId ? { ...c, unreadCount: 0 } : c
          )
        )
      } catch {
        // Non-fatal: unread state will reconcile on next fetch
      }
    },
    [getFreshToken]
  )

  const loadActiveMessages = useCallback(
    async (conversationId: string, silent = false) => {
      if (!silent) {
        setMessagesLoading(true)
        setMessagesError(null)
        setMessages([])
        setNextCursor(null)
        setHasMore(false)
      }

      try {
        const token = await getFreshToken()
        if (!token) return

        const page = await fetchConversationMessages(token, conversationId, undefined, 30)
        if (activeConvIdRef.current !== conversationId) return

        if (silent) {
          setMessages((prev) => mergeMessagesChronologically(prev, page.messages))
        } else {
          setMessages(page.messages)
          setNextCursor(page.nextCursor)
          setHasMore(page.hasMore)
          scrollToBottom('auto')
        }

        // Mark incoming messages as read when conversation is opened
        void markAsReadSafe(conversationId)
      } catch (err) {
        if (!silent && activeConvIdRef.current === conversationId) {
          setMessagesError(
            err instanceof Error ? err.message : 'Failed to load messages.'
          )
        }
      } finally {
        if (!silent && activeConvIdRef.current === conversationId) {
          setMessagesLoading(false)
        }
      }
    },
    [getFreshToken, markAsReadSafe, scrollToBottom]
  )

  // Initial load
  useEffect(() => {
    let active = true
    async function init() {
      if (!active) return
      await loadInbox(false)
    }
    void init()
    return () => {
      active = false
    }
  }, [loadInbox])

  // Load messages whenever selectedConversationId changes
  useEffect(() => {
    if (!selectedConversationId) return
    let active = true
    async function load() {
      if (!active || !selectedConversationId) return
      await loadActiveMessages(selectedConversationId, false)
    }
    void load()
    return () => {
      active = false
    }
  }, [selectedConversationId, loadActiveMessages])

  // Supabase Realtime subscription + automatic reconnection & catch-up refetch
  useEffect(() => {
    if (!currentUserId) return

    const supabase = getSupabaseBrowserClient()
    let channel: RealtimeChannel | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let disposed = false

    const subscribe = () => {
      if (disposed) return
      setRealtimeStatus((prev) => (prev === 'connected' ? 'connected' : 'connecting'))
      if (accessTokenRef.current) {
        void supabase.realtime.setAuth(accessTokenRef.current)
      }

      channel = supabase
        .channel(`chat-messages-${currentUserId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
          },
          (payload) => {
            const incoming = mapRealtimeRowToMessage(
              payload.new as Record<string, unknown>
            )
            if (!incoming) return

            const myId = currentUserIdRef.current
            const openConvId = activeConvIdRef.current
            const isFromOther = incoming.senderId !== myId
            const isInOpenConv = incoming.conversationId === openConvId

            // 1. Update open conversation messages (deduplicated by ID)
            if (isInOpenConv) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === incoming.id)) {
                  return prev
                }
                return mergeMessagesChronologically(prev, [incoming])
              })
              scrollToBottom('smooth')

              if (isFromOther) {
                void markAsReadSafe(incoming.conversationId)
              }
            }

            // 2. Update inbox preview, ordering, and unread count
            setConversations((prev) => {
              const exists = prev.some((c) => c.id === incoming.conversationId)
              if (!exists) {
                // New conversation started by the other user -> refetch inbox
                void loadInbox(true)
                return prev
              }

              const updated = prev.map((conv) => {
                if (conv.id !== incoming.conversationId) return conv
                const nextUnread =
                  isFromOther && !isInOpenConv
                    ? conv.unreadCount + 1
                    : isInOpenConv
                      ? 0
                      : conv.unreadCount
                return {
                  ...conv,
                  lastMessage: {
                    id: incoming.id,
                    senderId: incoming.senderId,
                    body: incoming.body,
                    createdAt: incoming.createdAt,
                    readAt: incoming.readAt,
                  },
                  lastActivityAt: incoming.createdAt,
                  unreadCount: nextUnread,
                }
              })

              return updated.sort(
                (a, b) =>
                  new Date(b.lastActivityAt).getTime() -
                  new Date(a.lastActivityAt).getTime()
              )
            })
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'messages',
          },
          (payload) => {
            const updatedRow = mapRealtimeRowToMessage(
              payload.new as Record<string, unknown>
            )
            if (!updatedRow) return

            if (updatedRow.conversationId === activeConvIdRef.current) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === updatedRow.id ? { ...m, readAt: updatedRow.readAt } : m
                )
              )
            }
          }
        )
        .subscribe((status) => {
          if (disposed) return

          if (status === 'SUBSCRIBED') {
            setRealtimeStatus('connected')
            if (hadDisconnectRef.current) {
              hadDisconnectRef.current = false
              void loadInbox(true)
              if (activeConvIdRef.current) {
                void loadActiveMessages(activeConvIdRef.current, true)
              }
            }
          } else if (
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            hadDisconnectRef.current = true
            setRealtimeStatus('reconnecting')
            if (channel) {
              void supabase.removeChannel(channel)
              channel = null
            }
            if (!reconnectTimer) {
              reconnectTimer = setTimeout(() => {
                reconnectTimer = null
                subscribe()
              }, 3000)
            }
          }
        })
    }

    subscribe()

    const handleOnline = () => {
      void loadInbox(true)
      if (activeConvIdRef.current) {
        void loadActiveMessages(activeConvIdRef.current, true)
      }
    }

    window.addEventListener('online', handleOnline)

    return () => {
      disposed = true
      window.removeEventListener('online', handleOnline)
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [currentUserId, loadActiveMessages, loadInbox, markAsReadSafe, scrollToBottom])

  const handleSelectConversation = (conversationId: string) => {
    router.replace(`/chat?conversation=${conversationId}`, { scroll: false })
  }

  const handleBackToInbox = () => {
    setMessages([])
    setMessagesError(null)
    setNextCursor(null)
    setHasMore(false)
    router.replace('/chat', { scroll: false })
  }

  const handleLoadOlder = async () => {
    if (!selectedConversationId || !nextCursor || loadingOlder) return
    setLoadingOlder(true)

    const container = messagesContainerRef.current
    const prevScrollHeight = container?.scrollHeight ?? 0

    try {
      const token = await getFreshToken()
      if (!token) return

      const page = await fetchConversationMessages(
        token,
        selectedConversationId,
        nextCursor,
        30
      )
      setMessages((prev) => mergeMessagesChronologically(prev, page.messages))
      setNextCursor(page.nextCursor)
      setHasMore(page.hasMore)

      requestAnimationFrame(() => {
        if (container) {
          const newScrollHeight = container.scrollHeight
          container.scrollTop = newScrollHeight - prevScrollHeight
        }
      })
    } catch {
      // Keep existing messages; user can click Load Older again
    } finally {
      setLoadingOlder(false)
    }
  }

  const dispatchMessage = async (
    conversationId: string,
    text: string,
    existingLocalId?: string
  ) => {
    if (!currentUserId) return

    const localId = existingLocalId ?? `local-${crypto.randomUUID()}`

    const optimistic: ChatMessage = {
      id: localId,
      localId,
      conversationId,
      senderId: currentUserId,
      body: text,
      createdAt: new Date().toISOString(),
      readAt: null,
      localStatus: 'sending',
    }

    setMessages((prev) => {
      if (existingLocalId) {
        return prev.map((m) => (m.id === existingLocalId ? optimistic : m))
      }
      return [...prev, optimistic]
    })
    scrollToBottom('smooth')

    try {
      const token = await getFreshToken()
      if (!token) throw new Error('Session expired.')

      const saved = await sendConversationMessage(token, conversationId, text)

      setMessages((prev) => {
        const withoutLocal = prev.filter((m) => m.id !== localId)
        if (withoutLocal.some((m) => m.id === saved.id)) {
          return withoutLocal
        }
        return mergeMessagesChronologically(withoutLocal, [saved])
      })

      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                lastMessage: {
                  id: saved.id,
                  senderId: saved.senderId,
                  body: saved.body,
                  createdAt: saved.createdAt,
                  readAt: saved.readAt,
                },
                lastActivityAt: saved.createdAt,
              }
            : c
        )
        return updated.sort(
          (a, b) =>
            new Date(b.lastActivityAt).getTime() -
            new Date(a.lastActivityAt).getTime()
        )
      })
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === localId ? { ...m, localStatus: 'failed' } : m
        )
      )
    }
  }

  const handleSend = async (event?: React.FormEvent) => {
    event?.preventDefault()
    if (!selectedConversationId || isSubmitting) return

    const trimmed = draft.trim()
    if (!trimmed || trimmed.length > MAX_MESSAGE_LENGTH) return

    setIsSubmitting(true)
    setDraft('')
    try {
      await dispatchMessage(selectedConversationId, trimmed)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void handleSend()
    }
  }

  const trimmedLength = draft.trim().length
  const isOverLimit = draft.length > MAX_MESSAGE_LENGTH
  const canSend =
    Boolean(selectedConversationId) &&
    trimmedLength >= 1 &&
    !isOverLimit &&
    !isSubmitting

  return (
    <main className="dashboard-shell chat-page-shell">
      <header className="signup-header">
        <Link className="brand-lockup" href="/browse" aria-label="FindYourGig browse">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">
            findyourgig<span>.</span>
          </span>
        </Link>

        <nav className="dashboard-header-actions" aria-label="Primary navigation">
          <Link href="/browse" className="profile-secondary-btn">
            <span>Browse Gigs</span>
          </Link>
          <Link href="/create-gig" className="profile-secondary-btn">
            <Plus size={14} />
            <span>Create Gig</span>
          </Link>
          <Link href="/my-gigs" className="profile-secondary-btn">
            <span>My Gigs</span>
          </Link>
          <Link href="/chat" className="profile-secondary-btn is-nav-active">
            <MessageSquare size={14} />
            <span>Messages</span>
          </Link>
          <Link href="/profile" className="logout-button">
            <User size={14} />
            <span>Profile</span>
          </Link>
        </nav>
      </header>

      <section className="chat-workspace-section">
        <div
          className={`chat-split-shell ${
            selectedConversationId ? 'has-active-conversation' : ''
          }`}
        >
          {/* Left Pane: Inbox */}
          <aside className="chat-inbox-pane" aria-label="Conversations">
            <div className="chat-inbox-header">
              <div>
                <div className="form-kicker">IN-APP MESSAGING</div>
                <h1>
                  Messages<span>.</span>
                </h1>
              </div>
              <button
                type="button"
                className="profile-secondary-btn chat-refresh-btn"
                onClick={() => void loadInbox(false)}
                disabled={inboxLoading}
                aria-label="Refresh conversations"
              >
                <RefreshCw size={14} className={inboxLoading ? 'spin-icon' : ''} />
              </button>
            </div>

            <div className="chat-inbox-list">
              {inboxLoading ? (
                <div className="chat-state-box">
                  <Loader2 size={20} className="spin-icon" />
                  <p>Loading conversations…</p>
                </div>
              ) : inboxError ? (
                <div className="chat-state-box">
                  <AlertCircle size={20} />
                  <p className="auth-error">{inboxError}</p>
                  <button
                    type="button"
                    className="profile-secondary-btn"
                    onClick={() => void loadInbox(false)}
                  >
                    Retry
                  </button>
                </div>
              ) : conversations.length === 0 ? (
                <div className="chat-state-box">
                  <MessageSquare size={24} />
                  <h3>No conversations yet</h3>
                  <p>
                    Open any active gig and click <strong>Chat with Creator</strong> to
                    start messaging.
                  </p>
                  <Link href="/browse" className="profile-save-btn">
                    Browse Gigs
                  </Link>
                </div>
              ) : (
                conversations.map((conv) => {
                  const isActive = conv.id === selectedConversationId
                  const initial = conv.otherParticipant.fullName
                    .charAt(0)
                    .toUpperCase()
                  const preview = conv.lastMessage
                    ? `${conv.lastMessage.senderId === currentUserId ? 'You: ' : ''}${conv.lastMessage.body}`
                    : 'No messages yet'

                  return (
                    <button
                      key={conv.id}
                      type="button"
                      className={`chat-inbox-item ${isActive ? 'is-active' : ''}`}
                      onClick={() => handleSelectConversation(conv.id)}
                    >
                      <div className="chat-avatar">
                        {conv.otherParticipant.profilePhotoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={conv.otherParticipant.profilePhotoUrl}
                            alt={conv.otherParticipant.fullName}
                          />
                        ) : (
                          <span>{initial}</span>
                        )}
                      </div>

                      <div className="chat-inbox-item-body">
                        <div className="chat-inbox-item-top">
                          <strong className="chat-participant-name">
                            {conv.otherParticipant.fullName}
                          </strong>
                          <span className="chat-activity-time">
                            {formatActivityTime(conv.lastActivityAt)}
                          </span>
                        </div>

                        <div className="chat-inbox-gig-row">
                          <span className="chat-gig-title">{conv.gigTitle}</span>
                        </div>

                        <div className="chat-inbox-item-bottom">
                          <span className="chat-last-preview">{preview}</span>
                          {conv.unreadCount > 0 && (
                            <span
                              className="chat-unread-badge"
                              aria-label={`${conv.unreadCount} unread messages`}
                            >
                              {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </aside>

          {/* Right Pane: Active Conversation */}
          <div className="chat-thread-pane">
            {!selectedConversationId ? (
              <div className="chat-thread-empty">
                <MessageSquare size={32} />
                <h2>Select a conversation</h2>
                <p>
                  Choose a gig conversation from your inbox to view messages and reply
                  in real time.
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="chat-thread-header">
                  <div className="chat-thread-header-left">
                    <button
                      type="button"
                      className="profile-secondary-btn chat-mobile-back-btn"
                      onClick={handleBackToInbox}
                      aria-label="Back to inbox"
                    >
                      <ArrowLeft size={15} />
                      <span>Inbox</span>
                    </button>

                    {activeConversation && (
                      <div className="chat-thread-identity">
                        <div className="chat-avatar">
                          {activeConversation.otherParticipant.profilePhotoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={activeConversation.otherParticipant.profilePhotoUrl}
                              alt={activeConversation.otherParticipant.fullName}
                            />
                          ) : (
                            <span>
                              {activeConversation.otherParticipant.fullName
                                .charAt(0)
                                .toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="chat-thread-meta">
                          <Link
                            href={`/users/${activeConversation.otherParticipant.id}`}
                            className="chat-gig-link"
                          >
                            <strong>{activeConversation.otherParticipant.fullName}</strong>
                          </Link>
                          <div className="chat-thread-gig-meta">
                            <span>{activeConversation.gigTitle}</span>
                            {activeConversation.gigPaymentType && (
                              <span>
                                •{' '}
                                {activeConversation.gigPaymentType === 'NEGOTIABLE'
                                  ? 'Negotiable'
                                  : `₹${Number(activeConversation.gigPaymentAmount || 0).toLocaleString('en-IN')}`}
                              </span>
                            )}
                            {activeConversation.gigStatus !== 'DELETED' &&
                              activeConversation.gigStatus !== 'REMOVED' && (
                                <Link
                                  href={`/gigs/${activeConversation.gigId}`}
                                  className="chat-gig-link"
                                >
                                  <span>View Gig</span>
                                  <ExternalLink size={12} />
                                </Link>
                              )}
                            <span
                              className={`gig-status-pill is-${String(activeConversation.gigStatus)
                                .toLowerCase()
                                .replace('_', '-')}`}
                            >
                              {GIG_STATUS_LABELS[
                                activeConversation.gigStatus as GigStatus
                              ] || activeConversation.gigStatus}
                            </span>
                            {(activeConversation.gigStatus === 'DELETED' ||
                              activeConversation.gigStatus === 'REMOVED' ||
                              activeConversation.gigStatus === 'CLOSED' ||
                              activeConversation.gigStatus === 'EXPIRED') && (
                              <span className="profile-hint">
                                (Listing no longer active)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="chat-thread-header-right">
                    {activeConversation && (
                      <SafetyActions
                        targetUserId={activeConversation.otherParticipant.id}
                        gigId={activeConversation.gigId}
                        conversationId={activeConversation.id}
                        initialBlockedByMe={activeConversation.isBlockedByMe}
                        onBlockChange={(blockedByMe) => {
                          setConversations((prev) =>
                            prev.map((c) =>
                              c.id === activeConversation.id
                                ? {
                                    ...c,
                                    isBlockedByMe: blockedByMe,
                                    isBlockedEitherWay: blockedByMe,
                                  }
                                : c
                            )
                          )
                          if (!blockedByMe) {
                            void loadInbox(true)
                          }
                        }}
                      />
                    )}
                    {realtimeStatus === 'reconnecting' && (
                      <div className="chat-realtime-status" role="status">
                        <WifiOff size={13} />
                        <span>Reconnecting…</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Message History */}
                <div
                  className="chat-messages-scroll"
                  ref={messagesContainerRef}
                >
                  {messagesLoading ? (
                    <div className="chat-state-box">
                      <Loader2 size={20} className="spin-icon" />
                      <p>Loading messages…</p>
                    </div>
                  ) : messagesError ? (
                    <div className="chat-state-box">
                      <AlertCircle size={20} />
                      <p className="auth-error">{messagesError}</p>
                      <button
                        type="button"
                        className="profile-secondary-btn"
                        onClick={() =>
                          void loadActiveMessages(selectedConversationId, false)
                        }
                      >
                        Retry
                      </button>
                    </div>
                  ) : (
                    <>
                      {hasMore && (
                        <div className="chat-load-older-wrap">
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => void handleLoadOlder()}
                            disabled={loadingOlder}
                          >
                            {loadingOlder ? 'Loading…' : 'Load older messages'}
                          </button>
                        </div>
                      )}

                      {messages.length === 0 ? (
                        <div className="chat-state-box">
                          <p>No messages yet. Send a message below to get started.</p>
                        </div>
                      ) : (
                        <div className="chat-messages-list">
                          {messages.map((msg) => {
                            const isMine = msg.senderId === currentUserId
                            return (
                              <div
                                key={msg.id}
                                className={`chat-bubble-row ${isMine ? 'is-mine' : 'is-theirs'}`}
                              >
                                <div
                                  className={`chat-bubble ${isMine ? 'is-mine' : 'is-theirs'} ${
                                    msg.localStatus === 'failed' ? 'is-failed' : ''
                                  }`}
                                >
                                  <p className="chat-bubble-text">{msg.body}</p>
                                  <div className="chat-bubble-meta">
                                    <span>
                                      {msg.localStatus === 'sending'
                                        ? 'Sending…'
                                        : msg.localStatus === 'failed'
                                          ? 'Failed to send'
                                          : formatMessageTime(msg.createdAt)}
                                    </span>
                                    {msg.localStatus === 'failed' && (
                                      <button
                                        type="button"
                                        className="chat-retry-btn"
                                        onClick={() =>
                                          void dispatchMessage(
                                            msg.conversationId,
                                            msg.body,
                                            msg.id
                                          )
                                        }
                                      >
                                        <RotateCcw size={12} />
                                        <span>Retry</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                          <div ref={messagesEndRef} />
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Composer */}
                {activeConversation?.isBlockedEitherWay ? (
                  <div className="chat-blocked-banner" role="status">
                    {activeConversation.isBlockedByMe
                      ? 'You blocked this user. Unblock them above to resume messaging.'
                      : 'Messaging is unavailable because this user has blocked you.'}
                  </div>
                ) : (
                  <form className="chat-composer" onSubmit={(e) => void handleSend(e)}>
                  <div className="chat-composer-input-wrap">
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Write a message…"
                      rows={1}
                      maxLength={MAX_MESSAGE_LENGTH + 50}
                      aria-label="Message input"
                    />
                    {draft.length >= 1700 && (
                      <span
                        className={`chat-char-count ${isOverLimit ? 'is-over' : ''}`}
                      >
                        {draft.length}/{MAX_MESSAGE_LENGTH}
                      </span>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="profile-save-btn chat-send-btn"
                    disabled={!canSend}
                    aria-label="Send message"
                  >
                    {isSubmitting ? (
                      <Loader2 size={15} className="spin-icon" />
                    ) : (
                      <Send size={15} />
                    )}
                    <span>Send</span>
                  </button>
                </form>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
