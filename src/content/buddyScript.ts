// Scripted demo replies for the Clara preview.
// Replace with a real AI backend (Claude API via a Netlify Function) in a later build.

export type ChatMessage = { from: 'buddy' | 'user'; text: string }

export type PromptId = 'appointment' | 'meds' | 'word' | 'parent'

export const BUDDY_GREETING =
  "Hi, I'm Clara! 👋 Need an appointment, a refill, a check on how your medicines mix, or a word your doctor used explained? Send it my way. We'll sort it out together."

export const QUICK_PROMPTS: { id: PromptId; label: string; reply: string }[] = [
  {
    id: 'appointment',
    label: 'I need to see a doctor',
    reply:
      "Let's get it on the calendar. Tell me who it's with and roughly when works for you. I'll find an open time, book it once you say okay, add it to your calendar and text you a reminder before you go.",
  },
  {
    id: 'meds',
    label: 'Do my medicines mix?',
    reply:
      "Good question to ask. Open the Medications page (it's in the menu) and add everything you take, including vitamins and supplements. I'll check the official FDA labels for how they work together and point out anything worth asking your pharmacist about. Please don't stop or change a medicine on your own.",
  },
  {
    id: 'word',
    label: 'What did my doctor just say?',
    reply:
      "Doctors use a lot of big words. Type the word into the Dictionary (it's in the menu) and you'll get a plain-English definition from the National Library of Medicine or the National Cancer Institute. Then write down anything you still want to ask at your next visit.",
  },
  {
    id: 'parent',
    label: "I'm helping Mom or Dad",
    reply:
      "I love that you're doing this. With their permission, I'll keep their appointments, refills and medicine list in one place, send the reminders, and loop in your siblings if you want. Who are we taking care of?",
  },
]

export const FALLBACK_REPLY =
  "Great question. In the full version I'll answer that and handle the follow-up too. This is a preview, so for now, tap one of the topics below."

// Typed questions about appointments or refills get a topic answer instead of the general fallback.
export const TOPIC_REPLIES: { match: RegExp; reply: string }[] = [
  {
    match: /appoint|book|schedul|resched|cancel|doctor|visit|calendar/i,
    reply:
      "I can do that. Tell me who it's with and roughly when works for you. I'll find an open time with the office, book it, put it on your calendar and remind you before you go. If you need to move it later, just say so and I'll handle that too. (This is a preview, so link your doctors in setup and I'll be ready.)",
  },
  {
    match: /refill|prescription|pharmac|\bmeds?\b|medication|pills?\b/i,
    reply:
      "Happy to. Tell me which medicine and I'll send the refill request to your pharmacy. I'll text you when it's being filled and again when it's ready for pickup. If it's out of refills, I'll ask your doctor's office for a new prescription. (This is a preview, so link your pharmacy in setup and I'll be ready.)",
  },
]
