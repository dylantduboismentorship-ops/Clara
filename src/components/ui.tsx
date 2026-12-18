import { useEffect, useRef, type ReactNode } from 'react'

/** Full-width section. Alternate 'white' and 'mist' down the page; 'blue' is for one spotlight band. */
export function Section({
  id,
  tone = 'white',
  children,
  className = '',
}: {
  id?: string
  tone?: 'white' | 'mist' | 'blue'
  children: ReactNode
  className?: string
}) {
  return (
    <section
      id={id}
      className={`scroll-mt-12 px-5 py-20 sm:px-8 md:py-[110px] ${tone === 'mist' ? 'bg-mist' : tone === 'blue' ? 'bg-tint-blue' : 'bg-white'} ${className}`}
    >
      <div className="mx-auto max-w-[1080px]">{children}</div>
    </section>
  )
}

/** Small bold line that sits above a headline. */
export function Kicker({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`font-display text-[19px] font-semibold text-ink sm:text-[21px] ${className}`}>{children}</p>
}

export function H2({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={`mt-2 font-display text-[34px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink sm:text-[44px] lg:text-[52px] ${className}`}
    >
      {children}
    </h2>
  )
}

export function Lead({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`mt-5 text-[17px] leading-[1.47] text-muted sm:text-[19px] ${className}`}>{children}</p>
}

export type Tint = 'blue' | 'green' | 'orange' | 'purple'

export const TINTS: Record<Tint, { bg: string; fg: string }> = {
  blue: { bg: 'bg-tint-blue', fg: 'text-action' },
  green: { bg: 'bg-tint-green', fg: 'text-good' },
  orange: { bg: 'bg-tint-orange', fg: 'text-launch' },
  purple: { bg: 'bg-tint-purple', fg: 'text-purple' },
}

/** Fades + slides content up the first time it scrolls into view. */
export function Reveal({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add('is-visible')
          io.disconnect()
        }
      },
      { threshold: 0.12 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  )
}
