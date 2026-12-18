import { BookOpen, ChevronRight, Pill } from 'lucide-react'
import { H2, Kicker, Lead, Reveal, Section, TINTS, type Tint } from './ui'
import { DisclaimerLine } from './Disclaimer'

const TOOLS: { href: string; icon: typeof Pill; tint: Tint; title: string; body: string; cta: string }[] = [
  {
    href: '#/medications',
    icon: Pill,
    tint: 'green',
    title: 'Check how your medicines mix',
    body: 'Add your prescriptions, over-the-counter medicines and supplements. Clara reads the FDA labels and shows what to ask your pharmacist about.',
    cta: 'Check my medicines',
  },
  {
    href: '#/dictionary',
    icon: BookOpen,
    tint: 'purple',
    title: 'Look up any medical word',
    body: 'More than 90,000 terms from the National Library of Medicine and the National Cancer Institute, in plain English.',
    cta: 'Open the dictionary',
  },
]

export default function FreeTools() {
  return (
    <Section id="tools" tone="mist">
      <Reveal className="text-center">
        <Kicker>Free for everyone</Kicker>
        <H2>Two tools you can use right now.</H2>
        <Lead className="mx-auto max-w-xl">No account, no credit card. Just answers.</Lead>
      </Reveal>
      <div className="mt-12 grid gap-5 md:grid-cols-2">
        {TOOLS.map((t, i) => (
          <Reveal key={t.href} delay={i * 100}>
            <a
              href={t.href}
              className="group flex h-full flex-col rounded-[28px] bg-white p-8 transition hover:shadow-[0_0_0_2px_#0071e3]"
            >
              <span className={`flex h-14 w-14 items-center justify-center rounded-full ${TINTS[t.tint].bg}`}>
                <t.icon className={`h-6 w-6 ${TINTS[t.tint].fg}`} strokeWidth={1.75} />
              </span>
              <span className="mt-6 font-display text-[26px] font-semibold leading-tight text-ink">{t.title}</span>
              <span className="mt-2 flex-1 text-[17px] leading-[1.47] text-muted">{t.body}</span>
              <span className="mt-6 inline-flex items-center text-[17px] text-link group-hover:underline">
                {t.cta}
                <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </a>
          </Reveal>
        ))}
      </div>
      <DisclaimerLine className="mx-auto mt-8 max-w-2xl text-center" />
    </Section>
  )
}
