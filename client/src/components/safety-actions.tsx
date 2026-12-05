'use client'

import { useEffect, useState } from 'react'
import { Ban, Flag, ShieldCheck } from 'lucide-react'
import {
  blockUserOnBackend,
  fetchBlockStatus,
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  submitReportOnBackend,
  unblockUserOnBackend,
  type ReportReason,
} from '@/lib/safety'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

interface SafetyActionsProps {
  targetUserId: string
  gigId?: string
  conversationId?: string
  initialBlockedByMe?: boolean
  onBlockChange?: (isBlockedByMe: boolean) => void
}

export function SafetyActions({
  targetUserId,
  gigId,
  conversationId,
  initialBlockedByMe,
  onBlockChange,
}: SafetyActionsProps) {
  const [fetchedBlocked, setFetchedBlocked] = useState<boolean | null>(null)
  const [overrideBlocked, setOverrideBlocked] = useState<boolean | null>(null)
  const isBlockedByMe =
    overrideBlocked ??
    (initialBlockedByMe !== undefined ? initialBlockedByMe : Boolean(fetchedBlocked))
  const [busyBlock, setBusyBlock] = useState(false)
  const [showReport, setShowReport] = useState(false)
  const [reason, setReason] = useState<ReportReason>('SPAM')
  const [description, setDescription] = useState('')
  const [submittingReport, setSubmittingReport] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initialBlockedByMe !== undefined) return
    let active = true
    async function load() {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session || !active) return
      const status = await fetchBlockStatus(session.access_token, targetUserId)
      if (active) setFetchedBlocked(status.isBlockedByMe)
    }
    void load()
    return () => {
      active = false
    }
  }, [targetUserId, initialBlockedByMe])

  const handleToggleBlock = async () => {
    if (busyBlock) return
    setBusyBlock(true)
    setError(null)
    setFeedback(null)
    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) throw new Error('Please log in again.')

      if (isBlockedByMe) {
        await unblockUserOnBackend(session.access_token, targetUserId)
        setOverrideBlocked(false)
        onBlockChange?.(false)
        setFeedback('User unblocked.')
      } else {
        await blockUserOnBackend(session.access_token, targetUserId)
        setOverrideBlocked(true)
        onBlockChange?.(true)
        setFeedback('User blocked. Messaging is disabled.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.')
    } finally {
      setBusyBlock(false)
    }
  }

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingReport) return
    setSubmittingReport(true)
    setError(null)
    setFeedback(null)
    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) throw new Error('Please log in again.')

      await submitReportOnBackend(session.access_token, {
        reportedUserId: targetUserId,
        reason,
        description,
        gigId,
        conversationId,
      })
      setShowReport(false)
      setDescription('')
      setFeedback('Report submitted. Thank you.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.')
    } finally {
      setSubmittingReport(false)
    }
  }

  return (
    <div className="safety-actions-root">
      <div className="safety-actions-row">
        <button
          type="button"
          className="profile-secondary-btn safety-btn"
          onClick={() => void handleToggleBlock()}
          disabled={busyBlock}
        >
          {isBlockedByMe ? <ShieldCheck size={13} /> : <Ban size={13} />}
          <span>
            {busyBlock ? 'Updating…' : isBlockedByMe ? 'Unblock' : 'Block'}
          </span>
        </button>

        <button
          type="button"
          className="profile-secondary-btn safety-btn"
          onClick={() => {
            setShowReport((v) => !v)
            setError(null)
          }}
        >
          <Flag size={13} />
          <span>Report</span>
        </button>
      </div>

      {feedback && <p className="profile-hint">{feedback}</p>}
      {error && <p className="auth-error">{error}</p>}

      {showReport && (
        <form className="safety-report-box" onSubmit={(e) => void handleSubmitReport(e)}>
          <span className="meta-label">Report User</span>
          <select
            className="gig-select"
            value={reason}
            onChange={(e) => setReason(e.target.value as ReportReason)}
            disabled={submittingReport}
          >
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {REPORT_REASON_LABELS[r]}
              </option>
            ))}
          </select>
          <textarea
            className="gig-textarea"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional details (max 500 characters)…"
            maxLength={500}
            disabled={submittingReport}
          />
          <div className="my-gig-actions">
            <button
              type="button"
              className="profile-secondary-btn"
              onClick={() => setShowReport(false)}
              disabled={submittingReport}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="profile-save-btn gig-chat-btn"
              disabled={submittingReport}
            >
              {submittingReport ? 'Submitting…' : 'Submit Report'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
