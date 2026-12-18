import { UserRound } from 'lucide-react'
import { H2, Kicker, Lead, Reveal, Section } from './ui'

export default function Story() {
  return (
    <Section id="story">
      <div className="grid items-center gap-12 md:grid-cols-2 md:gap-16">
        <Reveal>
          {/* TODO: replace with a warm, natural photo of Dylan */}
          <div className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-3 rounded-[28px] bg-mist">
            <UserRound className="h-16 w-16 text-steel" strokeWidth={1.25} />
            <p className="text-[14px] text-muted">Photo of Dylan</p>
          </div>
        </Reveal>
        <Reveal delay={100}>
          <Kicker>Why we built Clara</Kicker>
          <H2>Built by someone who's seen healthcare from the inside.</H2>
          <Lead>
            I've spent more than 10 years in healthcare. I co-founded and ran a rehab company across 13 states, and
            worked on the provider side, the billing side and the deal side.
          </Lead>
          <Lead>
            I learned how the system really works, and how hard it is for patients and families to get a straight
            answer. Clara is everything I know, working for you. Day or night, no hold music.
          </Lead>
          <blockquote className="mt-8 rounded-[28px] bg-tint-blue p-7">
            <p className="font-display text-[21px] font-semibold leading-snug text-ink">
              {/* DRAFT quote: needs Dylan's approval */}
              "Your doctor gets fifteen minutes with you. Clara is there for everything that happens after you leave."
            </p>
            <footer className="mt-3 text-[14px] text-muted">Dylan Dubois, Founder</footer>
          </blockquote>
        </Reveal>
      </div>
    </Section>
  )
}
