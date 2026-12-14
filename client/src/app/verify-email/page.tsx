import { Suspense } from 'react'
import { GoogleOtpVerifyClient } from '@/components/google-otp-verify-client'

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <GoogleOtpVerifyClient />
    </Suspense>
  )
}
