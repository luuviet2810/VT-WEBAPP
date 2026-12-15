import type { SVGProps } from 'react'

export type ContactPlatform = 'phone' | 'kakao' | 'tiktok' | 'facebook' | 'messenger' | 'zalo'

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number
}

const baseProps = (size: number): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.65,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
})

export function PhoneOutlineIcon({ size = 20, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size)} {...rest}>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  )
}

export function KakaoOutlineIcon({ size = 20, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size)} {...rest}>
      <path d="M12 4C6.75 4 2.5 7.36 2.5 11.5c0 2.66 1.76 5 4.42 6.33L5.9 21l3.68-2.06c.78.14 1.59.21 2.42.21 5.25 0 9.5-3.36 9.5-7.65C21.5 7.36 17.25 4 12 4z" />
      <path d="M9.5 9.2v4.6M9.5 11.5l2.7-2.3M10.8 10.6l1.7 3.2M14.7 9.2v4.6M13.5 9.2h2.4" />
    </svg>
  )
}

export function TikTokOutlineIcon({ size = 20, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size)} {...rest}>
      <path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5c.36 0 .71.05 1.04.15" />
      <path d="M14 4c.42 2.4 2.28 4.28 4.75 4.6V6.2" />
    </svg>
  )
}

export function FacebookOutlineIcon({ size = 20, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size)} {...rest}>
      <path d="M16 3.5h-2.5A3.5 3.5 0 0 0 10 7v3H7.5v3.5H10V21h3.5v-7.5H16l.75-3.5H13.5V7a1 1 0 0 1 1-1H16V3.5z" />
    </svg>
  )
}

export function MessengerOutlineIcon({ size = 20, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size)} {...rest}>
      <path d="M12 3C6.75 3 2.5 6.86 2.5 11.62c0 2.7 1.37 5.1 3.52 6.68V21l3.08-1.69c.92.26 1.9.4 2.9.4 5.25 0 9.5-3.86 9.5-8.09C21.5 6.86 17.25 3 12 3z" />
      <path d="M7.5 13.5l3.2-3.4 2.1 2.1 3.7-3.4-3.2 3.4-2.1-2.1-3.7 3.4z" />
    </svg>
  )
}

export function ZaloOutlineIcon({ size = 20, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size)} {...rest}>
      <path d="M12 3.5c-5.15 0-9.25 3.55-9.25 8 0 2.45 1.24 4.66 3.22 6.13L5.1 20.8l3.58-1.66c1.05.32 2.16.49 3.32.49 5.15 0 9.25-3.68 9.25-8.13s-4.1-8-9.25-8z" />
      <path d="M8.8 9.3h6.4l-6.4 4.6h6.4" />
    </svg>
  )
}

export function ContactPlatformIcon({
  platform,
  size = 20,
  className = '',
}: {
  platform: ContactPlatform
  size?: number
  className?: string
}) {
  switch (platform) {
    case 'phone':
      return <PhoneOutlineIcon size={size} className={className} />
    case 'kakao':
      return <KakaoOutlineIcon size={size} className={className} />
    case 'tiktok':
      return <TikTokOutlineIcon size={size} className={className} />
    case 'facebook':
      return <FacebookOutlineIcon size={size} className={className} />
    case 'messenger':
      return <MessengerOutlineIcon size={size} className={className} />
    case 'zalo':
      return <ZaloOutlineIcon size={size} className={className} />
  }
}
