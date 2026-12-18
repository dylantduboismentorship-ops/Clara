import { useEffect, useRef, useState } from 'react'
import BuddyAvatar from '../BuddyAvatar'
import { useLiveClara, useLiveVideo } from '../../lib/liveClara'
import { useClaraTalking } from '../../lib/speak'

/**
 * Clara, on screen. Her live talking face when it's connected; her portrait (breathing, glowing
 * while she talks) before that, or if live video isn't available. When she talks and the
 * person has scrolled away, she follows them in a small circle in the corner.
 */
export default function ClaraStage({
  live = true,
  hold = false,
  listening = false,
  level = 0,
  size = 'lg',
}: {
  /** connect her live face (signed-in Visit Mode); false shows the portrait only */
  live?: boolean
  /** keep her live through long silence (during the recording) */
  hold?: boolean
  /** recording: she's listening, and the ring follows the room's sound */
  listening?: boolean
  level?: number
  size?: 'lg' | 'md'
}) {
  const state = useLiveClara(live, hold)
  const liveVid = useLiveVideo()
  const talking = useClaraTalking()
  const slot = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [away, setAway] = useState(false)
  const isLive = state === 'live'

  // put her video into this frame (one video, shared by every Visit Mode screen) as soon as it
  // exists: it plays under her portrait while she connects, since Safari won't play it off screen
  useEffect(() => {
    const v = live ? liveVid : null
    const el = slot.current
    if (!v || !el) return
    el.appendChild(v)
    v.play().catch(() => {})
    return () => {
      if (v.parentElement === el) v.remove()
    }
  }, [live, liveVid])
  useEffect(() => {
    if (isLive) liveVid?.play().catch(() => {})
  }, [isLive, liveVid])

  useEffect(() => {
    const el = wrap.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting), { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const floating = away && talking
  const dim = size === 'lg' ? 'w-[min(100%,340px)]' : 'w-[min(100%,240px)]'
  const ring = listening ? { boxShadow: `0 0 0 ${4 + Math.round(Math.min(1, level) * 14)}px rgba(0, 113, 227, 0.16)` } : undefined

  return (
    <div className="flex flex-col items-center" aria-label="Clara">
      <div ref={wrap} className={`${dim} aspect-square`}>
        <div
          className={
            floating
              ? 'talk-glow fixed bottom-4 left-4 z-40 h-28 w-28 overflow-hidden rounded-full bg-tint-blue ring-2 ring-white sm:h-32 sm:w-32'
              : `relative h-full w-full overflow-hidden rounded-[32px] bg-tint-blue transition-shadow duration-150 ${talking ? 'talk-glow' : ''}`
          }
          style={floating || talking ? undefined : ring}
        >
          <div ref={slot} className="absolute inset-0" />
          <div className={`absolute inset-0 ${isLive ? 'hidden' : ''}`}>
            <div className={`h-full w-full ${talking ? '' : 'breathe'}`}>
              <BuddyAvatar variant="portrait" />
            </div>
          </div>
          {!floating && (state === 'live' || state === 'connecting') && (
            <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-ink backdrop-blur">
              <span className={`h-2 w-2 rounded-full ${isLive ? 'bg-[#e0245e]' : 'animate-pulse bg-steel'}`} />
              {isLive ? 'Live' : 'Joining…'}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
