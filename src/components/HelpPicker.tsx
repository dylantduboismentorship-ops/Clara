import { BookOpen, CalendarCheck, ChevronRight, HeartHandshake, Pill } from 'lucide-react'
import type { PromptId } from '../content/buddyScript'
import { H2, Lead, Reveal, Section, TINTS, type Tint } from './ui'

const TOPICS: { id: PromptId; icon: typeof Pill; tint: Tint; title: string; body: string }[] = [
  {
    id: 'appointment',
    icon: CalendarCheck,
    tint: 'blue',
    title: 'I need to see a doctor',
    body: 'Clara books it, puts it on your calendar and reminds you before you go.',
  },
  {
    id: 'meds',
    icon: Pill,
    tint: 'green',
    title: 'Do my medicines mix?',
    body: 'List everything you take. Clara checks the FDA labels for how they work together.',
  },
  {
    id: 'word',
    icon: BookOpen,
    tint: 'orange',
    title: 'What did my doctor just say?',
    body: 'Look up any medical word and get a plain-English answer.',
  },
  {
    id: 'parent',
    icon: HeartHandshake,
    tint: 'purple',
    title: "I'm helping Mom or Dad",
    body: 'Clara keeps their appointments, refills and medicines in one place.',
  },
]

export default function HelpPicker({ onAsk }: { onAsk: (id: PromptId) => void }) {
  return (
    <Section id="help" tone="mist">
      <Reveal className="text-center">
        <H2>What can Clara help with today?</H2>
        <Lead className="mx-auto max-w-lg">Pick one. Clara takes it from there.</Lead>
      </Reveal>

      <div className="mt-12 grid gap-5 sm:grid-cols-2">
        {TOPICS.map((t, i) => (
          <Reveal key={t.id} delay={i * 80}>
            <button
              onClick={() => onAsk(t.id)}
              className="group flex h-full w-full items-start gap-5 rounded-[28px] bg-white p-7 text-left transition hover:shadow-[0_0_0_2px_#0071e3]"
            >
              <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${TINTS[t.tint].bg}`}>
                <t.icon className={`h-6 w-6 ${TINTS[t.tint].fg}`} strokeWidth={1.75} />
              </span>
              <span className="flex-1">
                <span className="block font-display text-[24px] font-semibold leading-tight text-ink">{t.title}</span>
                <span className="mt-2 block text-[17px] leading-[1.47] text-muted">{t.body}</span>
                <span className="mt-4 inline-flex items-center text-[17px] text-link group-hover:underline">
                  Ask Clara
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </span>
            </button>
          </Reveal>
        ))}
      </div>
    </Section>
  )
}
