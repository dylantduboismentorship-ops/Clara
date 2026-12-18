import { useState } from 'react'
import { Plus } from 'lucide-react'
import { H2, Kicker, Reveal, Section } from './ui'

// TODO: have a health-privacy attorney review these answers before launch.
const FAQS = [
  {
    q: 'How is Clara different from other AI tools?',
    a: "Other AI tools answer a question and forget you. Clara remembers your doctors, pharmacy and medicines, books your appointments, puts them on your calendar, texts you before you go, watches your refills, and checks every new medicine against the ones you already take.",
  },
  {
    q: 'Will Clara send anything without asking me?',
    a: 'Never. You approve every booking and request before it goes out, and you can turn text reminders off at any time by replying STOP.',
  },
  {
    q: 'How does Clara book appointments and refills for me?',
    a: "When your doctor's office or pharmacy takes requests online, Clara uses their own booking or refill system. When they don't, Clara calls them for you, and uses the pharmacy's automated refill line when there is one. Either way, nothing is booked or changed without your okay, you get a text when it's done, and a real person steps in if anything gets stuck.",
  },
  {
    q: 'Is Clara a doctor?',
    a: "No. Clara is an AI assistant, not a doctor, nurse or pharmacist, and nothing Clara says is medical advice. Clara explains medical words, keeps your appointments and medicines organized, and shows what the FDA labels say about your medicines together. Medical decisions stay between you, your doctor and your pharmacist.",
  },
  {
    q: 'Can I rely on Clara to make medical decisions?',
    a: "No. Clara helps you understand and organize your care, but AI can be wrong or incomplete. Before you start, stop or change any medicine or treatment, or decide anything about your health, talk to your own doctor or pharmacist. If you think you're having an emergency, call 911. When you create an account, you agree to our Terms of Use and Medical Disclaimer, which you can read at the bottom of any page.",
  },
  {
    q: 'How does the medication check work?',
    a: "Clara reads the official FDA label for each medicine you add and looks for what it says about your other medicines, supplements, grapefruit and alcohol. It also flags medicines where your genes can change how they work. It's a screening tool, not a complete list, so always confirm with your pharmacist before starting or stopping anything.",
  },
  {
    q: 'Where do the dictionary definitions come from?',
    a: 'From free U.S. government sources: MedlinePlus and MeSH from the National Library of Medicine, and the dictionaries and thesaurus of the National Cancer Institute. More than 90,000 terms, with plain-English definitions shown first.',
  },
  {
    q: 'Is my health information safe?',
    a: "Your information is encrypted, only you can see your account, and you decide who else does. We will never sell your data. The dictionary and medication check work without an account.",
  },
  {
    q: "I'm not good with technology. Can I still use Clara?",
    a: 'Yes. If you can take a photo or send a text, you can use Clara. You can also just call.',
  },
  {
    q: 'Are lab results and Visit Mode free?',
    a: 'Your first lab report and your first visit recap are free, so you can see what Clara does with your own results. After that, they come with the Individual and Family plans. If Clara can’t read a report or a recording, it doesn’t count.',
  },
  {
    q: 'Can I cancel anytime?',
    a: 'Yes. Monthly plans, no contracts.',
  },
]

export default function FAQ() {
  const [open, setOpen] = useState<number | null>(0)

  return (
    <Section id="faq" tone="mist">
      <Reveal className="text-center">
        <Kicker>Questions</Kicker>
        <H2>Good questions. Straight answers.</H2>
      </Reveal>
      <Reveal>
        <div className="mx-auto mt-12 max-w-3xl border-b border-hairline">
          {FAQS.map((f, i) => {
            const isOpen = open === i
            return (
              <div key={f.q} className="border-t border-hairline">
                <button
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-6 py-6 text-left"
                  aria-expanded={isOpen}
                >
                  <span className="font-display text-[19px] font-semibold text-ink sm:text-[21px]">{f.q}</span>
                  <Plus
                    className={`h-6 w-6 shrink-0 text-action transition-transform duration-300 ${isOpen ? 'rotate-45' : ''}`}
                    strokeWidth={1.75}
                  />
                </button>
                <div className={`grid transition-all duration-300 ${isOpen ? 'grid-rows-[1fr] pb-6' : 'grid-rows-[0fr]'}`}>
                  <p className="overflow-hidden text-[17px] leading-[1.47] text-muted">{f.a}</p>
                </div>
              </div>
            )
          })}
        </div>
      </Reveal>
    </Section>
  )
}
