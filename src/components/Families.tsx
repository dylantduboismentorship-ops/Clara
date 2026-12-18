import { BookOpen, CalendarCheck, Check, Pill, ShieldAlert } from 'lucide-react'
import { H2, Kicker, Lead, Reveal, Section } from './ui'

// Illustrative dashboard rows
const ROWS = [
  { icon: CalendarCheck, label: 'Cardiology follow-up', meta: 'Thu 10:30 AM · Sam gets a text too', status: 'Scheduled', color: 'text-action', dot: 'bg-action' },
  { icon: Pill, label: 'Blood pressure refill', meta: 'Runs out in 6 days · CVS', status: 'Reminder set', color: 'text-action', dot: 'bg-action' },
  { icon: Pill, label: '7 medicines checked', meta: 'Last checked today', status: 'Up to date', color: 'text-good', dot: 'bg-good' },
  { icon: ShieldAlert, label: 'Warfarin + ibuprofen', meta: 'Bleeding risk · ask her pharmacist', status: 'To ask', color: 'text-launch', dot: 'bg-launch' },
  { icon: BookOpen, label: '“Atrial fibrillation”', meta: 'Saved from her last visit', status: 'Explained', color: 'text-purple', dot: 'bg-purple' },
]

const POINTS = [
  "One place for everyone you look after",
  'Appointments, refills and medicines, all in one place',
  'Up to 5 family members get a text before visits and refills',
]

export default function Families() {
  return (
    <Section id="families" tone="mist">
      <div className="grid items-center gap-12 md:grid-cols-2 md:gap-16">
        <Reveal>
          <Kicker>For families</Kicker>
          <H2>Helping Mom or Dad? Clara's got you both.</H2>
          <Lead>
            About 3 in 10 adults help care for someone they love, and half of them help manage that person's medical
            care, usually on top of everything else. Clara keeps it all in one place, so nothing slips.
          </Lead>
          <ul className="mt-7 space-y-3">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3 text-[17px] text-ink">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tint-blue">
                  <Check className="h-3.5 w-3.5 text-action" strokeWidth={2.5} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={120}>
          <div className="rounded-[28px] bg-white p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-display text-[21px] font-semibold text-ink">Mom's care</p>
                <p className="text-[14px] text-muted">2 doctors · 1 pharmacy</p>
              </div>
              <span className="text-[12px] font-semibold text-good">All on track</span>
            </div>
            <ul className="mt-4">
              {ROWS.map((r) => (
                <li key={r.label} className="flex items-center gap-4 border-t border-control py-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mist">
                    <r.icon className="h-[18px] w-[18px] text-ink/70" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-ink">{r.label}</span>
                    <span className="block truncate text-[13px] text-muted">{r.meta}</span>
                  </span>
                  <span className={`flex shrink-0 items-center gap-1.5 text-[13px] font-medium ${r.color}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${r.dot}`} />
                    {r.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-center text-[12px] text-steel">Example dashboard</p>
        </Reveal>
      </div>
    </Section>
  )
}
