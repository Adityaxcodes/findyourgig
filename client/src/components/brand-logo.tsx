import Image from 'next/image'

export function BrandLogo({ size = 26 }: { size?: number }) {
  return (
    <Image
      src="/android-chrome-192x192.png"
      alt=""
      width={size}
      height={size}
      className="brand-mark brand-mark-img"
      aria-hidden="true"
      priority
    />
  )
}
