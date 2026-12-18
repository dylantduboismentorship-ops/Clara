import { UserCheck } from 'lucide-react'
import { H2, Kicker, Lead, Reveal, Section, TINTS, type Tint } from './ui'

const STEPS: { n: string; tint: Tint; title: string; body: string }[] = [
  {
    n: '1',
    tint: 'blue',
    title: 'Add your doctors and medicines',
    body: 'Link your doctors and pharmacy, and list what you take. It takes about five minutes.',
  },
  {
    n: '2',
    tint: 'purple',
    title: 'Clara keeps track',
    body: 'Appointments go on your calendar, refills get watched, and your medicines get checked against each other.',
  },
  {
    n: '3',
    tint: 'green',
    title: 'Clara reminds you',
    body: 'A text before every visit and before a medicine runs out. Clara never contacts your doctor or pharmacy for you.',
  },
]

export default function HowItWorks() {
  return (
    <Section id="how">
      <Reveal className="text-center">
        <Kicker>How it works</Kicker>
        <H2>As easy as 1, 2, 3.</H2>
      </Reveal>

      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <Reveal key={s.n} delay={i * 100}>
            <div className="h-full rounded-[28px] bg-mist p-8">
              <span
                className={`flex h-14 w-14 items-center justify-center rounded-full font-display text-[28px] font-semibold ${TINTS[s.tint].bg} ${TINTS[s.tint].fg}`}
              >
                {s.n}
              </span>
              <h3 className="mt-6 font-display text-[24px] font-semibold text-ink">{s.title}</h3>
              <p className="mt-2 text-[17px] leading-[1.47] text-muted">{s.body}</p>
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal>
        <div className="mx-auto mt-8 flex max-w-2xl items-center justify-center gap-3 text-center">
          <UserCheck className="h-5 w-5 shrink-0 text-action" strokeWidth={1.75} />
          <Lead className="mt-0 text-[17px] sm:text-[17px]">
            And if you get stuck, a real person on our team can help.
          </Lead>
        </div>
      </Reveal>
    </Section>
  )
}
