// Scripted demo replies for the Clara preview.
// Replace with a real AI backend (Claude API via a Netlify Function) in a later build.

export type ChatMessage = { from: 'buddy' | 'user'; text: string }

export type PromptId = 'appointment' | 'meds' | 'word' | 'parent'

export const BUDDY_GREETING =
  "Hi, I'm Clara! 👋 Want a reminder before your next appointment, a heads-up before a medicine runs out, a check on how your medicines mix, or a word your doctor used explained? Send it my way. We'll sort it out together."

export const QUICK_PROMPTS: { id: PromptId; label: string; reply: string }[] = [
  {
    id: 'appointment',
    label: 'I need to see a doctor',
    reply:
      "Call the office to book it, then add it in My setup (it's in the menu). I'll put it on your calendar and text you before you go, at the times you pick. Tip: write down your questions before you go, and turn on Visit Mode when you're in the room.",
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
      "I love that you're doing this. With their permission, I'll keep their appointments, refills and medicine list in one place and send the reminders. On the Family plan, up to 5 of you can get the texts too. Who are we taking care of?",
  },
]

export const FALLBACK_REPLY =
  "Great question. In the full version I'll answer that and handle the follow-up too. This is a preview, so for now, tap one of the topics below."

// Typed questions about appointments or refills get a topic answer instead of the general fallback.
export const TOPIC_REPLIES: { match: RegExp; reply: string }[] = [
  {
    match: /appoint|book|schedul|resched|cancel|doctor|visit|calendar/i,
    reply:
      "Once you've booked it with the office, add it in My setup (it's in the menu). I'll put it on your calendar and text you before you go. If it moves, just update it there and the reminders move with it.",
  },
  {
    match: /refill|prescription|pharmac|\bmeds?\b|medication|pills?\b/i,
    reply:
      "On the Medications page (it's in the menu), tap \"Track refills\" under a medicine and add the date from the pharmacy label. I'll text you about a week before it runs out, with your pharmacy's number. If you're out of refills, call your doctor's office for a new prescription before you run out.",
  },
]
