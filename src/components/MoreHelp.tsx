import { Dna, MapPin, Network, Printer } from 'lucide-react'
import { H2, Kicker, Reveal, Section, TINTS, type Tint } from './ui'

const ITEMS: { icon: typeof Dna; tint: Tint; title: string; body: string }[] = [
  {
    icon: Printer,
    tint: 'green',
    title: 'Bring your list to every visit',
    body: 'Print your full medication list, or show it on your phone, so every doctor sees the same thing.',
  },
  {
    icon: MapPin,
    tint: 'blue',
    title: 'Find a doctor or pharmacy',
    body: 'Search every licensed doctor and pharmacy in the country by name, specialty or zip code.',
  },
  {
    icon: Network,
    tint: 'purple',
    title: 'Keep your doctors on the same page',
    body: 'Appointments, referrals and follow-ups in one simple timeline.',
  },
  {
    icon: Dna,
    tint: 'orange',
    title: 'Know when your genes matter',
    body: 'Clara flags medicines where a one-time genetic test can show how your body handles them, so you can ask your doctor.',
  },
]

export default function MoreHelp() {
  return (
    <Section id="more">
      <Reveal className="text-center">
        <Kicker>And there's more</Kicker>
        <H2>Clara helps with the rest, too.</H2>
      </Reveal>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map((it, i) => (
          <Reveal key={it.title} delay={i * 80}>
            <div className="h-full rounded-[28px] bg-mist p-7">
              <span className={`flex h-12 w-12 items-center justify-center rounded-full ${TINTS[it.tint].bg}`}>
                <it.icon className={`h-[22px] w-[22px] ${TINTS[it.tint].fg}`} strokeWidth={1.75} />
              </span>
              <h3 className="mt-5 font-display text-[19px] font-semibold leading-snug text-ink">{it.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.47] text-muted">{it.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  )
}
