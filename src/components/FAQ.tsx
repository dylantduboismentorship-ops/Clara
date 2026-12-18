import { useState } from 'react'
import { Plus } from 'lucide-react'
import { H2, Kicker, Reveal, Section } from './ui'

// TODO: have a health-privacy attorney review these answers before launch.
const FAQS = [
  {
    q: 'How is Clara different from other AI tools?',
    a: "Other AI tools answer a question and forget you. Clara remembers your doctors, pharmacy and medicines, puts your appointments on your calendar, texts you before you go, tells you before a medicine runs out, and checks every new medicine against the ones you already take.",
  },
  {
    q: 'Will Clara contact my doctor or pharmacy?',
    a: "No. Clara never calls, books or orders anything for you. Clara texts only you, and the family members who agreed to texts, and you can stop texts any time by replying STOP.",
  },
  {
    q: 'How do refill reminders work?',
    a: "Add the date on your pharmacy label and how many days the medicine lasts. About a week before it runs out, Clara texts you a link to your pharmacy's refill page (CVS, Walgreens, Publix, Walmart, Sam's Club and Costco) or its phone number, and again a couple of days before if you haven't asked for it yet. Your pharmacy makes the refill, as always. Tap \"Picked it up\" and Clara starts counting again.",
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
    a: "Your information is encrypted and only you can see your account. Family members you add get only the texts you pick, which never name a doctor, a medicine or a reason for a visit. We will never sell your data. The dictionary and medication check work without an account.",
  },
  {
    q: "I'm not good with technology. Can I still use Clara?",
    a: 'Yes. If you can take a photo or read a text, you can use Clara. And on the Family plan, a son or daughter can get the same reminders you do.',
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
