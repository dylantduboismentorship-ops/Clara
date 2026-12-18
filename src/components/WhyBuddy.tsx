import { Check, Minus } from 'lucide-react'
import BuddyAvatar from './BuddyAvatar'
import { H2, Kicker, Lead, Reveal, Section } from './ui'

// Keep every row honest: only list things a general chatbot genuinely doesn't do.
const ROWS: { label: string; chatbot: boolean | string }[] = [
  { label: 'Explains medical words in plain English', chatbot: true },
  { label: 'Remembers your doctors, pharmacy and medicines', chatbot: 'Starts over' },
  { label: 'Checks every medicine you take against the others', chatbot: false },
  { label: 'Puts appointments on your calendar', chatbot: false },
  { label: 'Texts you before visits and when refills are due', chatbot: false },
  { label: "Helps the whole family manage a parent's care", chatbot: false },
  { label: 'A real person steps in when it gets hard', chatbot: false },
]

export default function WhyBuddy() {
  return (
    <Section id="why">
      <Reveal className="text-center">
        <Kicker>Why Clara</Kicker>
        <H2>
          Other AI tools answer questions.
          <br className="hidden sm:block" /> Clara gets things done.
        </H2>
        <Lead className="mx-auto max-w-2xl">
          Knowing what to do was never the hard part. Remembering the appointment, the refill and which pills
          don't mix is. That's what Clara takes off your plate.
        </Lead>
      </Reveal>

      <Reveal>
        <div className="mx-auto mt-12 max-w-3xl overflow-hidden rounded-[28px] bg-mist">
          <div className="grid grid-cols-[1fr_84px_84px] items-end px-5 pt-6 sm:grid-cols-[1fr_140px_140px] sm:px-8">
            <span />
            <span className="pb-4 text-center text-[12px] text-muted">Typical AI chatbot</span>
            <span className="flex flex-col items-center gap-1.5 pb-4 text-center text-[12px] font-semibold text-ink">
              <BuddyAvatar size={32} />
              Clara
            </span>
          </div>
          {ROWS.map((r) => (
            <div
              key={r.label}
              className="grid grid-cols-[1fr_84px_84px] items-center border-t border-control px-5 py-4 sm:grid-cols-[1fr_140px_140px] sm:px-8"
            >
              <span className="text-[15px] text-ink sm:text-[17px]">{r.label}</span>
              <span className="flex justify-center">
                {r.chatbot === true ? (
                  <Check className="h-5 w-5 text-steel" strokeWidth={2} />
                ) : typeof r.chatbot === 'string' ? (
                  <span className="text-[12px] text-steel">{r.chatbot}</span>
                ) : (
                  <Minus className="h-5 w-5 text-hairline" strokeWidth={2} />
                )}
              </span>
              <span className="flex justify-center">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-action">
                  <Check className="h-4 w-4 text-white" strokeWidth={2.5} />
                </span>
              </span>
            </div>
          ))}
        </div>
      </Reveal>
    </Section>
  )
}
