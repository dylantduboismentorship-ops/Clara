import { useState } from 'react'
import { UserRound } from 'lucide-react'
import { BUDDY_IMAGE } from '../content/brand'

/**
 * Clara, the character. Uses the real avatar artwork from BUDDY_IMAGE
 * and falls back to a clean placeholder until that file exists.
 *
 * variant="portrait" fills its parent (use inside a sized, rounded frame).
 * variant="circle" is a round headshot of the given size.
 */
export default function BuddyAvatar({
  variant = 'circle',
  size = 40,
  className = '',
}: {
  variant?: 'circle' | 'portrait'
  size?: number
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const hasImage = !failed && !!BUDDY_IMAGE

  if (variant === 'portrait') {
    return (
      <div className={`relative h-full w-full bg-tint-blue ${className}`}>
        {hasImage ? (
          <img
            src={BUDDY_IMAGE}
            alt="Clara, your health assistant"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-4 text-center">
            <div className="flex h-40 w-40 items-center justify-center rounded-full bg-white">
              <UserRound className="h-20 w-20 text-action/40" strokeWidth={1.25} />
            </div>
            <p className="font-display text-[21px] font-semibold text-ink">Clara</p>
            <p className="-mt-3 text-[14px] text-muted">Portrait coming soon</p>
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full bg-tint-blue ${className}`}
      style={{ width: size, height: size }}
    >
      {hasImage ? (
        <img
          src={BUDDY_IMAGE}
          alt="Clara"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
          // Zoom the round headshot in on the face (face sits ~38% down the portrait)
          style={{ transform: 'scale(1.75)', transformOrigin: '50% 34%' }}
        />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center font-display font-semibold text-action"
          style={{ fontSize: size * 0.42 }}
        >
          C
        </span>
      )}
    </div>
  )
}
