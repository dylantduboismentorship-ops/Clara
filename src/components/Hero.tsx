import type { CSSProperties } from 'react'
import { BookOpen, CalendarCheck, CircleCheck, Pill } from 'lucide-react'
import ClaraCutout from './ClaraCutout'
import { TINTS, type Tint } from './ui'

// Little "Clara at work" cards that float around the portrait. Illustrative examples.
const CALLOUTS: {
  icon: typeof CircleCheck
  tint: Tint
  title: string
  detail: string
  highlight?: string
  position: string
  delay: string
}[] = [
  {
    icon: CircleCheck,
    tint: 'green',
    title: 'Refill coming up',
    detail: 'Blood pressure meds',
    highlight: 'Runs out in 6 days',
    position: 'lg:left-0 lg:top-[10%]',
    delay: '0s',
  },
  {
    icon: Pill,
    tint: 'blue',
    title: "Mom's 7 medicines checked",
    detail: '1 question for her pharmacist',
    position: 'lg:right-0 lg:top-[24%]',
    delay: '1.5s',
  },
  {
    icon: BookOpen,
    tint: 'purple',
    title: 'What’s an echocardiogram?',
    detail: 'A picture of your heart, made with sound',
    position: 'lg:left-[3%] lg:bottom-[16%]',
    delay: '3s',
  },
  {
    icon: CalendarCheck,
    tint: 'orange',
    title: 'Reminder set',
    detail: 'Cardiology follow-up, Thu 10:30',
    position: 'lg:right-[2%] lg:bottom-[6%]',
    delay: '4.5s',
  },
]

// staggered entrance: delay (ms) and how far it rises (px)
const enter = (d: number, fy = 24) => ({ '--d': `${d}ms`, '--fy': `${fy}px` }) as CSSProperties

export default function Hero({ onAsk }: { onAsk: () => void }) {
  return (
    <section
      id="top"
      className="relative overflow-hidden bg-[#eef3fc] px-5 pb-16 pt-14 text-center sm:px-8 sm:pt-20 md:pb-24"
    >
      {/* Background video: soft blue silk */}
      <video
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        src="/hero.mp4"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      {/* A light veil keeps the headline easy to read; the bottom melts into the next section */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/60 via-white/15 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-mist" />

      <div className="relative">
        <p className="fade-up font-display text-[19px] font-semibold text-ink sm:text-[21px]">Meet Clara</p>
        <h1
          className="fade-up mx-auto mt-3 max-w-4xl font-display text-[44px] font-semibold leading-[1.05] tracking-[-0.015em] text-ink sm:text-[64px] lg:text-[80px]"
          style={enter(150, 40)}
        >
          Finally, someone in your corner.
        </h1>
        <p
          className="fade-up mx-auto mt-5 max-w-xl text-[19px] leading-[1.4] text-[#4a4a4f] sm:text-[21px]"
          style={enter(350)}
        >
          Your friendly health assistant, any time of day. Clara keeps your appointments, refills and medicines on
          track, and explains what your doctor said in plain English.
        </p>

        <div className="fade-up mt-8 flex flex-wrap justify-center gap-3" style={enter(500)}>
          <a
            href="#/setup"
            className="rounded-full bg-action px-7 py-3.5 text-[17px] text-white transition-colors hover:bg-[#0077ed]"
          >
            Get started free
          </a>
          <button
            onClick={onAsk}
            className="rounded-full bg-white/70 px-7 py-3.5 text-[17px] text-action ring-1 ring-action backdrop-blur transition-colors hover:bg-white"
          >
            Ask Clara a question
          </button>
        </div>
        <p className="fade-up mx-auto mt-4 max-w-xl text-[13px] text-[#6e6e73]" style={enter(550)}>
          Clara is an AI health assistant, not a doctor. Nothing she says is medical advice.
        </p>

        {/* The stage: Clara front and center */}
        <div className="relative mx-auto mt-10 max-w-[1080px] lg:mt-6 lg:h-[540px]">
          <div className="fade-up relative z-10" style={enter(600, 30)}>
            <ClaraCutout className="mx-auto w-[300px] sm:w-[400px] lg:absolute lg:left-1/2 lg:top-0 lg:w-[540px] lg:-translate-x-1/2" />
          </div>

          <div className="relative z-20 mt-4 grid gap-3 sm:grid-cols-2 lg:mt-0 lg:contents">
            {CALLOUTS.map((c) => (
              <div
                key={c.title}
                className={`float flex items-center gap-3 rounded-[28px] bg-white/80 p-4 pr-6 text-left shadow-[0_0_0_1px_rgba(255,255,255,0.9)] backdrop-blur-md lg:absolute lg:z-20 lg:w-[260px] ${c.position}`}
                style={{ animationDelay: c.delay }}
              >
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${TINTS[c.tint].bg}`}>
                  <c.icon className={`h-5 w-5 ${TINTS[c.tint].fg}`} strokeWidth={1.75} />
                </span>
                <span>
                  <span className="block text-[14px] font-semibold text-ink">{c.title}</span>
                  <span className="block text-[13px] text-muted">{c.detail}</span>
                  {c.highlight && <span className="block text-[14px] font-semibold text-good">{c.highlight}</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
        <p className="relative mt-6 text-[12px] text-[#6e6e73]">Examples of what Clara handles</p>
      </div>
    </section>
  )
}
