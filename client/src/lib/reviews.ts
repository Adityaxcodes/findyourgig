const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export interface ReviewRecord {
  id: string
  gigId: string
  reviewerId: string
  revieweeId: string
  rating: number
  comment: string | null
  createdAt: string
}

export async function fetchMyReviewForGig(
  accessToken: string,
  gigId: string
): Promise<ReviewRecord | null> {
  const res = await fetch(`${API_BASE_URL}/api/reviews/gig/${gigId}/mine`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  })
  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success) {
    return null
  }
  return (payload.data as ReviewRecord | null) ?? null
}

export async function submitReviewOnBackend(
  accessToken: string,
  gigId: string,
  rating: number,
  comment?: string
): Promise<ReviewRecord> {
  const res = await fetch(`${API_BASE_URL}/api/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      gigId,
      rating,
      comment: comment?.trim() ? comment.trim() : null,
    }),
  })
  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !payload?.data) {
    throw new Error(payload?.error?.message || 'Failed to submit review.')
  }
  return payload.data as ReviewRecord
}
