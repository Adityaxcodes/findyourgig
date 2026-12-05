'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { signInWithGoogle } from '@/lib/auth'

interface GoogleAuthButtonProps {
  disabled?: boolean
  onError: (message: string) => void
  label?: string
}

export function GoogleAuthButton({
  disabled = false,
  onError,
  label = 'Continue with Google',
}: GoogleAuthButtonProps) {
  const [loading, setLoading] = useState(false)

  const handleClick = async () => {
    if (disabled || loading) return
    setLoading(true)
    try {
      const params = new URLSearchParams(window.location.search)
      const redirectedFrom = params.get('redirectedFrom')
      await signInWithGoogle(redirectedFrom)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to start Google sign-in.')
      setLoading(false)
    }
  }

  return (
    <button
      type="button"
      className="google-auth-button"
      onClick={() => void handleClick()}
      disabled={disabled || loading}
    >
      {loading ? (
        <Loader2 size={16} strokeWidth={1.8} className="spin-icon" />
      ) : (
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.18 7.21 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.03 14.04A7.18 7.18 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.18l4-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.82 1.03 6.82l4 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
          />
        </svg>
      )}
      <span>{loading ? 'Connecting to Google…' : label}</span>
    </button>
  )
}
