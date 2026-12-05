'use client'

import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import {
  fetchMyReviewForGig,
  submitReviewOnBackend,
  type ReviewRecord,
} from '@/lib/reviews'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

interface RatingFormProps {
  gigId: string
  recipientLabel: string
}

export function RatingForm({ gigId, recipientLabel }: RatingFormProps) {
  const [existingReview, setExistingReview] = useState<ReviewRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [rating, setRating] = useState<number>(5)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const supabase = getSupabaseBrowserClient()
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (!session || !active) return
        const found = await fetchMyReviewForGig(session.access_token, gigId)
        if (active) setExistingReview(found)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [gigId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting || existingReview) return
    setSubmitting(true)
    setError(null)
    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) throw new Error('Please log in again.')
      const created = await submitReviewOnBackend(
        session.access_token,
        gigId,
        rating,
        comment
      )
      setExistingReview(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit review.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return null

  if (existingReview) {
    return (
      <div className="gig-details-panel">
        <span className="meta-label">Your Review</span>
        <div className="rating-stars-display" aria-label={`Rated ${existingReview.rating} out of 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              size={15}
              fill={n <= existingReview.rating ? '#35402c' : 'none'}
              stroke="#35402c"
            />
          ))}
          <strong>{existingReview.rating}/5</strong>
        </div>
        {existingReview.comment && (
          <p className="gig-details-terms">{existingReview.comment}</p>
        )}
      </div>
    )
  }

  return (
    <form className="gig-details-panel" onSubmit={(e) => void handleSubmit(e)}>
      <span className="meta-label">Rate {recipientLabel}</span>
      <div className="rating-stars-row" role="radiogroup" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className="rating-star-btn"
            onClick={() => setRating(n)}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            aria-checked={rating === n}
            role="radio"
          >
            <Star
              size={20}
              fill={n <= rating ? '#35402c' : 'none'}
              stroke="#35402c"
            />
          </button>
        ))}
        <span className="profile-hint">{rating} / 5</span>
      </div>

      <textarea
        className="gig-textarea"
        rows={2}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Optional short review (max 500 characters)…"
        maxLength={500}
        disabled={submitting}
      />

      {error && <p className="auth-error">{error}</p>}

      <div>
        <button
          type="submit"
          className="profile-save-btn gig-chat-btn"
          disabled={submitting}
        >
          {submitting ? 'Submitting…' : 'Submit Review'}
        </button>
      </div>
    </form>
  )
}
