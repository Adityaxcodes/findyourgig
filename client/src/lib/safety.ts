const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export const REPORT_REASONS = [
  'SPAM',
  'FRAUD',
  'HARASSMENT',
  'INAPPROPRIATE_BEHAVIOUR',
  'OTHER',
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  SPAM: 'Spam',
  FRAUD: 'Fraud or suspicious activity',
  HARASSMENT: 'Harassment',
  INAPPROPRIATE_BEHAVIOUR: 'Inappropriate behaviour',
  OTHER: 'Other',
}

export async function fetchBlockStatus(
  accessToken: string,
  targetUserId: string
): Promise<{ isBlockedByMe: boolean; isBlockedEitherWay: boolean }> {
  const res = await fetch(
    `${API_BASE_URL}/api/safety/blocks/status/${targetUserId}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  )
  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !payload?.data) {
    return { isBlockedByMe: false, isBlockedEitherWay: false }
  }
  return payload.data
}

export async function blockUserOnBackend(
  accessToken: string,
  targetUserId: string
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/safety/blocks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ targetUserId }),
  })
  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success) {
    throw new Error(payload?.error?.message || 'Failed to block user.')
  }
}

export async function unblockUserOnBackend(
  accessToken: string,
  targetUserId: string
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/safety/blocks/${targetUserId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success) {
    throw new Error(payload?.error?.message || 'Failed to unblock user.')
  }
}

export async function submitReportOnBackend(
  accessToken: string,
  params: {
    reportedUserId: string
    reason: ReportReason
    description?: string
    gigId?: string
    conversationId?: string
  }
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/safety/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      reportedUserId: params.reportedUserId,
      reason: params.reason,
      description: params.description?.trim() ? params.description.trim() : null,
      gigId: params.gigId ?? null,
      conversationId: params.conversationId ?? null,
    }),
  })
  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success) {
    throw new Error(payload?.error?.message || 'Failed to submit report.')
  }
}
