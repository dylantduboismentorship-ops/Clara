import type { ReactNode } from 'react'
import { Scale } from 'lucide-react'
import { ToolShell } from './ToolShell'
import { BRAND } from '../../content/brand'
import { LEGAL } from '../../content/legal'

const A = BRAND.assistant
const CO = LEGAL.company

function SupportContact() {
  return LEGAL.supportEmail ? (
    <a href={`mailto:${LEGAL.supportEmail}`} className="font-semibold text-link hover:underline">
      {LEGAL.supportEmail}
    </a>
  ) : (
    <span className="font-semibold">[support email address]</span>
  )
}

const PLAN_LINK = (
  <a href="#/plan" className="font-semibold text-link hover:underline">
    Your plan → Manage plan and billing
  </a>
)

// TODO before launch: have a Florida health-care attorney review this page.
const SECTIONS: { title: string; body: ReactNode }[] = [
  {
    title: `1. ${A} is not a doctor and does not give medical advice`,
    body: (
      <>
        <p>
          {A} is an artificial intelligence (AI) assistant. {A} is not a doctor, nurse, pharmacist or any other licensed health
          care professional, and {CO} is not a health care provider. {A} does not diagnose, treat, cure or prevent any disease or
          condition, and does not prescribe or recommend any medicine, dose or treatment.
        </p>
        <p>
          Everything {A} and this site provide, including explanations of medical words, lab results, visit recaps, medication
          information, interaction checks, reminders, chat answers and spoken answers, is general information for educational and
          organizational purposes only. None of it is medical advice, and none of it should be relied on as medical advice or as a
          substitute for advice from a qualified professional who knows your full history.
        </p>
      </>
    ),
  },
  {
    title: '2. No doctor-patient or pharmacist-patient relationship',
    body: (
      <p>
        Using {A}, creating an account or paying for a plan does not create a doctor-patient, pharmacist-patient or any other
        health care provider relationship between you and {CO}, {A}, or anyone who works on or with them.
      </p>
    ),
  },
  {
    title: '3. Always talk to your own doctor or pharmacist',
    body: (
      <p>
        Before you make any decision about your health, including starting, stopping or changing any medicine, dose, supplement,
        diet, exercise or treatment, talk to your own doctor or pharmacist. Never ignore professional medical advice, and never
        delay seeking it, because of something {A} or this site said or did not say.
      </p>
    ),
  },
  {
    title: '4. Emergencies',
    body: (
      <p>
        {A} is not an emergency service and does not monitor your health. If you think you may have a medical emergency, call 911
        or go to the nearest emergency room right away. For a mental health crisis, call or text 988.
      </p>
    ),
  },
  {
    title: `5. ${A} can be wrong`,
    body: (
      <p>
        {A} uses AI, speech-to-text and third-party data sources, all of which can make mistakes. Explanations, summaries and
        recaps may be incomplete, out of date or wrong, and recordings may be transcribed incorrectly. Medication information
        comes from FDA drug labels and other public sources and may not include every interaction, warning or side effect. Lab
        ranges differ between labs. Only your own doctor can say what your results, symptoms or visit mean for you. Always check
        anything important against your own records and with your care team.
      </p>
    ),
  },
  {
    title: '6. Your decisions are your own',
    body: (
      <p>
        You are solely responsible for every decision you make about your health and the health of anyone whose care you manage
        through {A}. You use {A} and this site voluntarily and at your own risk, and you accept all risks that come from using
        them.
      </p>
    ),
  },
  {
    title: '7. Appointments, refills, reminders and family alerts',
    body: (
      <>
        <p>
          {A} does not book appointments, order refills or contact your doctors or pharmacy for you. You book appointments and
          request refills yourself. {A} keeps track of what you enter and sends reminders. Refill reminders are estimates based on
          the fill date and days' supply you enter, so they are only as accurate as that information, and your pharmacy decides
          when a prescription can be refilled.
        </p>
        <p>
          On the Family plan you can add up to 5 family members to get text alerts. Each family member agrees to texts themselves,
          on their own phone, and can stop them at any time by replying STOP. You choose which alerts they get. These texts say
          that you have an appointment or that a medicine is running low, but never name a doctor, a medicine or the reason for a
          visit. By adding someone, you confirm you want them to know this. Removing them stops their texts.
        </p>
        <p>
          {CO} does not guarantee that any reminder or alert will arrive, or arrive on time. Texts can be delayed or lost by phone
          carriers. Keep track of your own appointments and medicines, and contact your doctor's office or pharmacy directly
          whenever timing matters.
        </p>
      </>
    ),
  },
  {
    title: '8. Release and hold harmless',
    body: (
      <p>
        To the fullest extent permitted by law, you release, waive, discharge and agree to hold harmless {CO}, its owners,
        officers, employees, contractors and technology providers from any and all claims, demands, losses, injuries, damages and
        liabilities of any kind, known or unknown, that arise from or relate to your use of {A} or this site, including any
        decision you make, or do not make, based on information {A} or this site provided.
      </p>
    ),
  },
  {
    title: '9. Indemnification',
    body: (
      <p>
        To the fullest extent permitted by law, you agree to defend, indemnify and hold harmless {CO}, its owners, officers,
        employees, contractors and technology providers from any claim, loss, liability or expense, including reasonable
        attorneys' fees, brought by you or by anyone else that arises from your use of {A}, your health decisions, your breach of
        these terms or your violation of anyone else's rights.
      </p>
    ),
  },
  {
    title: '10. No warranties',
    body: (
      <p>
        {A} and this site are provided "as is" and "as available", without warranties of any kind, express or implied, including
        any warranty of accuracy, completeness, reliability, fitness for a particular purpose, merchantability or
        non-infringement. {CO} does not warrant that {A} will be error-free, uninterrupted or secure.
      </p>
    ),
  },
  {
    title: '11. Limitation of liability',
    body: (
      <p>
        To the fullest extent permitted by law, {CO}, its owners, officers, employees, contractors and technology providers will
        not be liable for any direct, indirect, incidental, special, consequential, exemplary or punitive damages, including
        personal injury, illness, death, or loss of data, that arise from or relate to your use of, or inability to use, {A} or
        this site, even if advised of the possibility of such damages. If any liability is found despite these terms, the total
        liability of {CO} for all claims will not exceed the amount you paid to {CO} in the 12 months before the claim, or $100,
        whichever is greater.
      </p>
    ),
  },
  {
    title: '12. Who can use Clara',
    body: (
      <p>
        You must be at least 18 years old to create an account. If you manage care for a family member, you confirm that you have
        their permission or the legal authority to do so, and these terms apply to your use of {A} on their behalf.
      </p>
    ),
  },
  {
    title: '13. Plans, billing and refunds',
    body: (
      <>
        <p>
          <strong>How billing works.</strong> When you choose a paid plan, you authorize {CO} to charge your card the monthly price
          shown on our Pricing page when you subscribe, plus any tax that applies, on the day you subscribe and again on the same
          day each month. <strong>Your plan renews automatically every month until you cancel.</strong> Payments are processed by
          Stripe. We never see or store your full card number.
        </p>
        <p>
          <strong>Cancelling.</strong> You can cancel at any time, online, from {PLAN_LINK}. You do not need to call or email
          anyone. Cancelling stops all future charges. Your plan stays active until the end of the month you already paid for, and
          then it ends.
        </p>
        <p>
          <strong>Refunds.</strong> Because you can cancel at any time and keep your plan through the month you paid for, payments
          are not refundable, and we do not give refunds or credits for partial months or unused time. We will refund you in full
          if you were charged twice for the same month, charged after you cancelled, or charged by mistake. To ask for a refund,
          email <SupportContact /> within 60 days of the charge. Approved refunds go back to the card you paid with and usually
          appear within 5 to 10 business days. We may give a refund in other cases at our discretion, and doing so once does not
          oblige us to do it again.
        </p>
        <p>
          <strong>Switching plans.</strong> You can move between Individual and Family at any time from {PLAN_LINK}. The price
          difference for the rest of your current month is added to your next bill when you move up, or credited toward your next
          bill when you move down. Credits are not paid out as cash.
        </p>
        <p>
          <strong>Deleting your account.</strong> Deleting your account ends your paid plan right away and stops all future
          charges. Any time left in the month you paid for is not refunded. If you want to keep using {A} until the end of the
          month, cancel your plan first and delete your account after it ends.
        </p>
        <p>
          <strong>Price changes.</strong> If we change the price of your plan, we will tell you at least 30 days before the new
          price applies to you. It starts with your next monthly charge after that notice. If you do not want to pay the new price,
          you can cancel before then.
        </p>
        <p>
          <strong>Questions about a charge.</strong> If a charge looks wrong, please email <SupportContact /> first. We can usually
          fix it faster than a dispute through your bank.
        </p>
      </>
    ),
  },
  {
    title: '14. Changes to these terms',
    body: (
      <p>
        {CO} may update these terms. When the changes are meaningful, you will be asked to read and agree to the new version
        before you keep using your account. The date at the top of this page shows when they last changed.
      </p>
    ),
  },
  {
    title: '15. Governing law',
    body: (
      <p>
        These terms are governed by the laws of the State of {LEGAL.state}, without regard to its conflict-of-law rules. Any
        dispute will be brought only in the state or federal courts located in {LEGAL.venue}, and you consent to their
        jurisdiction.
      </p>
    ),
  },
  {
    title: '16. Your privacy',
    body: (
      <p>
        How we collect, use, share and protect your information, including your health information, is explained in our{' '}
        <a href="#/privacy" className="font-semibold text-link hover:underline">Privacy Policy</a>, which is part of these terms.
        You can delete your account and everything in it at any time from your plan page.
      </p>
    ),
  },
  {
    title: '17. If part of these terms cannot be enforced',
    body: (
      <p>
        If any part of these terms is found unenforceable, that part will be enforced to the greatest extent allowed and the rest
        of these terms will remain in full effect. Sections 1 through 11 continue to apply after you stop using {A} or close your
        account.
      </p>
    ),
  },
]

/** #/terms: Terms of Use and Medical Disclaimer. Linked from the sitewide notice, the footer and the sign-up agreement. */
export default function TermsPage() {
  return (
    <ToolShell
      icon={<Scale className="h-5 w-5 text-action" />}
      title="Terms of Use and Medical Disclaimer"
      intro={`The short version: ${A} is an AI assistant, not a doctor. Nothing here is medical advice, and your health decisions stay between you, your doctor and your pharmacist.`}
      notice={false}
    >
      <p className="mt-6 text-[14px] text-muted">Effective {LEGAL.effective}</p>
      <div className="mt-6 rounded-[24px] bg-white p-6 sm:p-8">
        <p className="text-[16px] font-semibold leading-[1.55] text-ink">
          Please read these terms carefully. By creating an account or using {A}, you agree to them, including the release, hold
          harmless and limitation of liability in sections 8 through 11. If you do not agree, do not use {A}.
        </p>
        <p className="mt-4 text-[15px] leading-[1.6] text-steel">
          {BRAND.name} and {A} are operated by {CO}. In these terms, "{CO}", "we" and "us" mean that company.
        </p>
        <div className="mt-8 space-y-8">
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
