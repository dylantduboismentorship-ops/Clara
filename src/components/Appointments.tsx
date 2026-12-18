import { Bell, CalendarCheck, ChevronRight, Pill } from 'lucide-react'
import BuddyAvatar from './BuddyAvatar'
import { H2, Kicker, Lead, Reveal, Section, TINTS, type Tint } from './ui'

const FEATURES: { icon: typeof Bell; tint: Tint; title: string; body: string }[] = [
  {
    icon: CalendarCheck,
    tint: 'blue',
    title: 'Books and reschedules for you',
    body: 'Say "move my cardiology visit to next week." Clara finds an open time with the office, books it and updates your calendar.',
  },
  {
    icon: Bell,
    tint: 'orange',
    title: 'Works with the calendar you already use',
    body: 'Apple, Google, Outlook or Yahoo. Every appointment lands on your calendar, with reminders when you want them.',
  },
  {
    icon: Pill,
    tint: 'purple',
    title: 'Refills without the phone tag',
    body: "Clara sends refill requests to your pharmacy, then texts you when it's being filled and when it's ready for pickup.",
  },
]

// A little example conversation (illustrative)
const CHAT: { from: 'you' | 'clara'; text: string; tag?: string }[] = [
  { from: 'you', text: 'I need to see my cardiologist. Thursday morning if they have it.' },
  { from: 'clara', text: "Done! You're booked Thursday at 9:30 AM with Dr. Gandhi. It's on your Apple Calendar, and I'll remind you the day before.", tag: 'Booked' },
  { from: 'you', text: 'Can you refill my blood pressure meds too?' },
  { from: 'clara', text: "Sent to Walgreens on Henderson Blvd. I'll text you the moment it's ready for pickup.", tag: 'Refill sent' },
]

export default function Appointments() {
  return (
    <Section id="appointments" tone="blue">
      <Reveal className="text-center">
        <Kicker>Appointments & refills</Kicker>
        <H2>Just tell Clara. She'll take care of it.</H2>
        <Lead className="mx-auto max-w-2xl">
          Link your doctors and pharmacy once. After that, Clara books, reschedules and refills for you, and keeps your
          calendar up to date.
        </Lead>
      </Reveal>

      <div className="mt-12 grid items-center gap-8 md:grid-cols-2 md:gap-12">
        <Reveal>
          <div className="rounded-[28px] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3 border-b border-control pb-4">
              <BuddyAvatar size={40} />
              <div>
                <p className="text-[15px] font-semibold text-ink">Clara</p>
                <p className="flex items-center gap-1.5 text-[12px] text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-good" /> Here to help
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-3">
              {CHAT.map((m, i) =>
                m.from === 'you' ? (
                  <p key={i} className="ml-auto max-w-[85%] rounded-[20px] rounded-br-md bg-action px-4 py-2.5 text-[15px] leading-[1.4] text-white">
                    {m.text}
                  </p>
                ) : (
                  <div key={i} className="max-w-[90%]">
                    <p className="rounded-[20px] rounded-bl-md bg-mist px-4 py-2.5 text-[15px] leading-[1.4] text-ink">{m.text}</p>
                    {m.tag && (
                      <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-tint-green px-2.5 py-1 text-[12px] font-semibold text-good">
                        ✓ {m.tag}
                      </span>
                    )}
                  </div>
                ),
              )}
            </div>
          </div>
        </Reveal>

        <div className="space-y-4">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 90}>
              <div className="flex gap-4 rounded-[28px] bg-white p-6">
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${TINTS[f.tint].bg}`}>
                  <f.icon className={`h-[22px] w-[22px] ${TINTS[f.tint].fg}`} strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="text-[19px] font-semibold leading-snug text-ink">{f.title}</h3>
                  <p className="mt-1 text-[15px] leading-[1.5] text-muted">{f.body}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>

      <Reveal className="mt-12 text-center">
        <a
          href="#/setup"
          className="inline-flex items-center gap-1 rounded-full bg-action px-7 py-3.5 text-[17px] text-white transition-colors hover:bg-[#0077ed]"
        >
          Link my doctors & pharmacy <ChevronRight className="h-4 w-4" />
        </a>
        <p className="mt-3 text-[14px] text-muted">About 3 minutes. It's the only setup Clara needs.</p>
      </Reveal>
    </Section>
  )
}
