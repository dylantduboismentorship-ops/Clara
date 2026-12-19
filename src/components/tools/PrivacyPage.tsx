import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { ToolShell } from './ToolShell'
import { BRAND } from '../../content/brand'
import { LEGAL } from '../../content/legal'

const A = BRAND.assistant
const CO = LEGAL.company

/** How to reach us about privacy. Shows a clear placeholder until the address is filled in (content/legal.ts). */
function Contact() {
  return LEGAL.privacyEmail ? (
    <a href={`mailto:${LEGAL.privacyEmail}`} className="font-semibold text-link hover:underline">
      {LEGAL.privacyEmail}
    </a>
  ) : (
    <span className="font-semibold">[privacy email address]</span>
  )
}

const DELETE_LINK = (
  <a href="#/plan" className="font-semibold text-link hover:underline">
    Your plan → Delete my account
  </a>
)

/** Every outside company that handles data for Clara, and exactly what it gets. Keep this list true. */
const PROVIDERS: { name: string; does: string; gets: string }[] = [
  { name: 'Supabase', does: 'Our database, file storage and sign-in emails', gets: 'Everything stored in your account' },
  { name: 'Netlify', does: 'Hosts this website and runs its server', gets: 'Your requests as they pass through, and standard server logs' },
  { name: 'Anthropic (Claude)', does: 'The AI that explains lab reports, writes visit recaps and answers your questions about them', gets: 'Your lab report images, visit transcripts and your questions' },
  { name: 'AssemblyAI', does: 'Turns visit recordings into text', gets: 'The visit recording, plus your medicine and doctor names so it spells them right. The recording is deleted from AssemblyAI right after the recap is made' },
  { name: 'ElevenLabs', does: `Turns ${A}'s words into her spoken voice`, gets: `The text ${A} is about to say, which can include health details from your account` },
  { name: 'Simli', does: `Animates ${A}'s live face in Visit Mode`, gets: `The sound of ${A}'s voice (not your voice or recording)` },
  { name: 'Stripe', does: 'Payments and subscriptions', gets: 'Your email, plan and payment details. We never see your full card number' },
  { name: 'Twilio', does: 'Text-message reminders and family alerts, only for people who agreed to texts', gets: 'The mobile number and the text itself, which never names a doctor, a medicine or a reason for a visit' },
]

const SECTIONS: { title: string; body: ReactNode }[] = [
  {
    title: '1. Who we are and what this covers',
    body: (
      <>
        <p>
          This policy explains how {CO} ("we", "us"), the company that operates {BRAND.name} and {A}, collects, uses, shares and protects information when you use {A} and this
          website. It includes our Consumer Health Data Privacy Policy (section 10).
        </p>
        <p>
          We are not a doctor's office, hospital, pharmacy or health plan, so in most cases the federal health privacy law
          (HIPAA) does not apply to information you give us directly. We protect your information carefully anyway, as described
          here.
        </p>
      </>
    ),
  },
  {
    title: '2. What we collect',
    body: (
      <>
        <p>We collect only what you give us and what we need to run {A}:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li><b>Account:</b> your email address, and when you sign in.</li>
          <li><b>Your setup:</b> your name, time zone, reminder choices, calendar app, the city or ZIP code you search near, and your mobile number if you choose text reminders (with the exact consent wording you agreed to and when).</li>
          <li><b>Your care:</b> the doctors and pharmacies you add, your appointments, and your medicines, including refill details you choose to track (pharmacy, Rx number, fill date, days' supply and refills left).</li>
          <li><b>Family members (Family plan):</b> the name, relationship and alert choices you enter for each person. If they agree to texts, their mobile number, the exact consent wording they agreed to, and when.</li>
          <li><b>Lab reports:</b> the photos or PDFs you upload and {A}'s explanation of them.</li>
          <li><b>Visit Mode:</b> the audio recording of your visit, your confirmation that everyone agreed to be recorded, the written transcript, the recap and plan of care, and your follow-up chat with {A}.</li>
          <li><b>Billing:</b> your plan and subscription status. Stripe holds your card details; we never see your full card number.</li>
          <li><b>Agreements:</b> which version of our Terms you agreed to, the exact words, when, and your browser type.</li>
          <li><b>Technical:</b> standard server logs kept by our host, such as IP address, browser type, the pages and features requested, and errors, used for security and fixing problems.</li>
        </ul>
        <p>
          <b>Without an account,</b> your setup is saved only in your own browser on your device, and words you look up in the
          dictionary or medicine check are sent, without anything that identifies you, to public government databases (the
          National Library of Medicine, the FDA and the national NPI doctor registry).
        </p>
      </>
    ),
  },
  {
    title: '3. How we use it',
    body: (
      <>
        <p>We use your information only to:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>provide {A}'s features to you, including recaps, explanations, reminders and her voice and face;</li>
          <li>send the reminders you ask for;</li>
          <li>run your plan and payments;</li>
          <li>keep {A} secure, prevent abuse and fix problems; and</li>
          <li>meet our legal obligations.</li>
        </ul>
        <p className="font-semibold text-ink">
          We never sell your information. We never use or share your health information for advertising. We don't use your
          information to train AI models.
        </p>
      </>
    ),
  },
  {
    title: '4. Who we share it with',
    body: (
      <>
        <p>
          We share information only with the companies below, and only so they can do their part of running {A} for you. They
          act on our behalf and may not use it for their own purposes.
        </p>
        <div className="overflow-x-auto">
          <table className="mt-1 w-full min-w-[560px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-control text-ink">
                <th className="py-2 pr-4 font-semibold">Company</th>
                <th className="py-2 pr-4 font-semibold">What it does for {A}</th>
                <th className="py-2 font-semibold">What it receives</th>
              </tr>
            </thead>
            <tbody>
              {PROVIDERS.map((p) => (
                <tr key={p.name} className="border-b border-control/60 align-top">
                  <td className="py-2 pr-4 font-semibold text-ink">{p.name}</td>
                  <td className="py-2 pr-4">{p.does}</td>
                  <td className="py-2">{p.gets}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          We may also disclose information if the law requires it (for example, a valid court order), to protect someone's
          safety, or as part of a merger or sale of our business, in which case the new owner must honor this policy and we'll
          tell you first.
        </p>
      </>
    ),
  },
  {
    title: '5. Visit recordings',
    body: (
      <>
        <p>
          Only record a visit when everyone in the room has agreed. In many states, including Florida, recording a conversation
          without everyone's consent is against the law, and {A} asks you to confirm it each time.
        </p>
        <p>
          The audio recording is deleted, from our storage and from AssemblyAI, as soon as your recap is made, or as soon as it
          fails. The written transcript, recap and chat stay in your account so you can come back to them, until you delete your
          account.
        </p>
      </>
    ),
  },
  {
    title: '6. How long we keep it',
    body: (
      <>
        <p>We keep your information while you have an account. When you delete your account, we delete it, with these exceptions:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>the record that you agreed to our Terms (your email, the version and when), kept as legal proof of the agreement;</li>
          <li>payment records Stripe must keep for tax and accounting law;</li>
          <li>server logs, which our host keeps for a short period and then deletes; and</li>
          <li>database backups, which can hold a copy for a short period before they are replaced.</li>
        </ul>
      </>
    ),
  },
  {
    title: '7. Your choices and rights',
    body: (
      <>
        <ul className="list-disc space-y-1.5 pl-5">
          <li><b>See and correct:</b> everything you've stored is in your account, and you can change it there, or ask us for a copy.</li>
          <li><b>Delete:</b> erase your account and everything in it at any time from {DELETE_LINK}. It takes effect right away.</li>
          <li><b>Stop texts:</b> reply STOP to any text, or turn texts off in your setup.</li>
          <li><b>Withdraw consent:</b> you can withdraw your consent to us collecting your health information at any time by deleting your account.</li>
        </ul>
        <p>
          For anything else, email us at <Contact />. We'll confirm it's really you, then respond within 45 days. If we turn down
          a request, you can appeal by replying to our answer; we'll respond to the appeal within 45 days, and if you're still
          not satisfied you may contact your state attorney general. We will never treat you differently for using these rights.
        </p>
      </>
    ),
  },
  {
    title: '8. How we protect it',
    body: (
      <>
        <p>
          Your information is encrypted on its way to us and while stored. Database rules let each person see only their own
          records, files are kept in private storage, and sign-in uses one-time email codes instead of passwords. Access to our
          systems is limited to the few people who need it to run {A}.
        </p>
        <p>
          No system is perfectly secure. If a breach affects your information, we'll tell you, and the authorities where
          required, as the law requires.
        </p>
      </>
    ),
  },
  {
    title: '9. Cookies and tracking',
    body: (
      <p>
        We don't use advertising cookies, ad pixels or third-party analytics. Your browser stores a little information so you
        stay signed in and so your setup is saved on your device. Because we don't track you across sites, there's nothing to
        opt out of; we honor Global Privacy Control and "Do Not Track" signals in any case.
      </p>
    ),
  },
  {
    title: '10. Consumer Health Data Privacy Policy',
    body: (
      <>
        <p>
          This section is for residents of Washington, Nevada, Connecticut and other states with consumer health data laws, and
          applies to everyone.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li><b>Health data we collect:</b> your doctors, pharmacies and appointments; your medicines; your lab reports and their explanations; your visit recordings, transcripts, recaps and follow-up chats; and your reminders.</li>
          <li><b>Where it comes from:</b> from you, and doctor and pharmacy details from the public national NPI registry when you choose them.</li>
          <li><b>Why we collect and use it:</b> only to provide the features you use, as described in section 3.</li>
          <li><b>Who we share it with:</b> only the service providers in section 4, to run {A} for you. We don't sell it, and we don't share it with anyone else unless you ask us to or the law requires it.</li>
          <li><b>Location:</b> we don't collect your precise location. Searches use only the city or ZIP code you type.</li>
          <li><b>Your rights:</b> you can confirm whether we hold your health data, get a copy, see who we've shared it with, withdraw consent, and have it deleted, as described in section 7.</li>
        </ul>
      </>
    ),
  },
  {
    title: '11. Information about family members',
    body: (
      <>
        <p>
          If you use {A} for someone else, such as a parent, only add their information with their permission or the legal
          authority to act for them, and only record their visits when everyone in the room agrees.
        </p>
        <p>
          When you add family members for text alerts, they give us their own mobile number and agree to texts themselves. We
          use their number only to send the alerts you chose, never for marketing, and never share it except with Twilio to send
          the texts. They can't see your account. They can stop texts by replying STOP. When you remove them, or delete your
          account, their information is deleted too.
        </p>
      </>
    ),
  },
  {
    title: '12. Children',
    body: (
      <p>
        {A} is for adults 18 and older. We don't knowingly collect information from children. If you believe a child has given
        us information, contact us and we'll delete it.
      </p>
    ),
  },
  {
    title: '13. Changes to this policy',
    body: (
      <p>
        If we change this policy, we'll post the new version here with a new date. For meaningful changes, we'll ask you to
        agree again before you keep using {A}.
      </p>
    ),
  },
  {
    title: '14. Contact us',
    body: (
      <p>
        Questions or requests about your privacy: <Contact />. {CO}, {LEGAL.state}.
      </p>
    ),
  },
]

// TODO before launch: have a health-privacy attorney review this page, and keep the company list in section 4 true.
export default function PrivacyPage() {
  return (
    <ToolShell
      icon={<Lock className="h-5 w-5 text-action" />}
      title="Privacy Policy"
      intro={`The short version: your health information is yours. We use it only to run ${A} for you, we never sell it or use it for ads, recordings are deleted after your recap, and you can delete everything at any time.`}
      notice={false}
    >
      <p className="mt-6 text-[14px] text-muted">Effective {LEGAL.privacyEffective}</p>
      <div className="mt-6 rounded-[24px] bg-white p-6 sm:p-8">
        <div className="space-y-8">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h2 className="text-[19px] font-semibold text-ink">{s.title}</h2>
              <div className="mt-2 space-y-3 text-[16px] leading-[1.6] text-ink/85">{s.body}</div>
            </section>
          ))}
        </div>
      </div>
    </ToolShell>
  )
}
