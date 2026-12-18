/**
 * Made-up examples shown with "See an example", so people can see what Clara does before
 * they upload anything. Not a real person's results. Always labeled "Example" on screen.
 */
import type { ChatLine, LabReport, Recap } from '../lib/healthTypes'

export const SAMPLE_LAB: LabReport = {
  readable: true,
  problem: '',
  lab: 'Example Lab',
  collected_on: '2026-11-18',
  ordered_by: 'Dr. Sample',
  overview:
    'This report has two common panels: a basic metabolic panel (blood sugar, kidneys and salts in your blood) and a lipid panel (cholesterol). The lab flagged 3 of the 12 results as outside its range. Your doctor will look at these together with your history.',
  call_today: [],
  results: [
    { panel: 'Basic Metabolic Panel', test: 'Glucose', value: '108', unit: 'mg/dL', range: '70-99', flag: 'high', measures: 'The amount of sugar in your blood at the time of the test.', meaning: 'A result like this can be linked to eating before the test, stress, some medicines, or how your body handles sugar. Your doctor will read it with your history and may want to repeat it fasting.' },
    { panel: 'Basic Metabolic Panel', test: 'Blood urea nitrogen (BUN)', value: '14', unit: 'mg/dL', range: '6-24', flag: 'normal', measures: 'A waste product your kidneys filter out. It helps show how well your kidneys are working.', meaning: '' },
    { panel: 'Basic Metabolic Panel', test: 'Creatinine', value: '0.92', unit: 'mg/dL', range: '0.76-1.27', flag: 'normal', measures: 'Another waste product from your muscles that your kidneys clear. It is one of the main kidney checks.', meaning: '' },
    { panel: 'Basic Metabolic Panel', test: 'Estimated kidney filtering rate (eGFR)', value: '98', unit: 'mL/min/1.73', range: '>59', flag: 'normal', measures: 'An estimate of how much blood your kidneys filter each minute, worked out from your creatinine, age and sex.', meaning: '' },
    { panel: 'Basic Metabolic Panel', test: 'Sodium', value: '140', unit: 'mmol/L', range: '134-144', flag: 'normal', measures: 'A salt that helps balance fluid in your body and keeps nerves and muscles working.', meaning: '' },
    { panel: 'Basic Metabolic Panel', test: 'Potassium', value: '4.3', unit: 'mmol/L', range: '3.5-5.2', flag: 'normal', measures: 'A mineral your heart, nerves and muscles need. Some blood pressure medicines can change it.', meaning: '' },
    { panel: 'Basic Metabolic Panel', test: 'Calcium', value: '9.6', unit: 'mg/dL', range: '8.7-10.2', flag: 'normal', measures: 'A mineral for bones, muscles, nerves and heart rhythm.', meaning: '' },
    { panel: 'Lipid Panel', test: 'Total cholesterol', value: '221', unit: 'mg/dL', range: '100-199', flag: 'high', measures: 'All the cholesterol in your blood, the good and the bad kinds together.', meaning: 'A higher number can be linked to diet, family history, activity level and other things. Doctors usually look at it alongside LDL and HDL rather than on its own.' },
    { panel: 'Lipid Panel', test: 'LDL cholesterol (LDL-C)', value: '142', unit: 'mg/dL', range: '0-99', flag: 'high', measures: 'Often called "bad" cholesterol, because too much can build up in the walls of blood vessels.', meaning: 'A higher LDL can be linked to a higher chance of heart and blood vessel problems over time. Your doctor will weigh it with your blood pressure, family history and other risks.' },
    { panel: 'Lipid Panel', test: 'HDL cholesterol (HDL-C)', value: '52', unit: 'mg/dL', range: '>39', flag: 'normal', measures: 'Often called "good" cholesterol, because it helps carry extra cholesterol away.', meaning: '' },
    { panel: 'Lipid Panel', test: 'Triglycerides', value: '134', unit: 'mg/dL', range: '0-149', flag: 'normal', measures: 'A type of fat in your blood that your body stores for energy.', meaning: '' },
    { panel: 'Lipid Panel', test: 'VLDL cholesterol', value: '27', unit: 'mg/dL', range: '5-40', flag: 'normal', measures: 'A type of cholesterol that mostly carries triglycerides.', meaning: '' },
  ],
  questions: [
    'Should I repeat the glucose test fasting?',
    'How do my cholesterol numbers fit with my other heart risks?',
    'Is there anything you want me to change before my next blood test?',
    'When should I get these checked again?',
  ],
}

export const SAMPLE_VISIT: { provider: string; date: string; minutes: number; recap: Recap; chat: ChatLine[] } = {
  provider: 'Dr. Sample, cardiology',
  date: '2026-12-10T15:00:00Z',
  minutes: 18,
  recap: {
    usable: true,
    problem: '',
    speakers: [
      { label: 'A', role: 'Doctor' },
      { label: 'B', role: 'You' },
    ],
    title: 'Blood pressure follow-up with Dr. Sample',
    summary:
      "You went in because your home blood pressure readings have been running high. Dr. Sample said your reading today was 152 over 96 and that it's been above goal for three months. She's starting a new blood pressure medicine and wants blood work in two weeks to check your kidneys and potassium. You'll go back in one month.",
    findings: [
      'Blood pressure today was 152/96.',
      'Your home readings have averaged in the 140s over 90s for three months.',
      'Heart and lungs sounded normal.',
    ],
    diagnoses: [{ name: 'Hypertension', plain: 'Blood pressure that stays higher than it should.' }],
    medications: [
      { name: 'Lisinopril', change: 'new', details: '10 mg, one tablet every morning.' },
      { name: 'Ibuprofen', change: 'discussed', details: 'Dr. Sample asked you to use acetaminophen instead for headaches, because ibuprofen can raise blood pressure.' },
      { name: 'Atorvastatin', change: 'continue', details: 'Keep taking it as before.' },
    ],
    tests: [{ name: 'Basic metabolic panel (blood work)', details: 'In about two weeks, to check kidneys and potassium after starting lisinopril.' }],
    referrals: [],
    follow_up: [{ what: 'Blood pressure check with Dr. Sample', when: 'In one month' }],
    plan: [
      'Pick up lisinopril 10 mg and take one tablet every morning.',
      'Use acetaminophen (Tylenol) instead of ibuprofen for headaches.',
      'Check your blood pressure at home each morning and write it down.',
      'Get blood work done in about two weeks.',
      'Book your follow-up visit for one month from now.',
    ],
    call_if: [
      'Swelling of your lips, tongue or face (go to the ER).',
      'Feeling dizzy or faint when you stand up.',
      'Home readings above 180 over 110.',
    ],
    words: [
      { term: 'Hypertension', plain: 'High blood pressure.' },
      { term: 'ACE inhibitor', plain: 'The family of blood pressure medicines lisinopril belongs to.' },
      { term: 'Basic metabolic panel', plain: 'A common blood test for kidneys, blood sugar and salts like potassium.' },
    ],
    open_questions: ['Dr. Sample mentioned a "dry cough" as a side effect. Ask what to do if that happens.'],
    debrief_opening:
      "That was a good visit. The main change: you're starting lisinopril, 10 mg every morning, to bring your blood pressure down. You'll get blood work in two weeks and see Dr. Sample again in a month. Want me to walk you through the plan one step at a time?",
  },
  chat: [
    {
      role: 'assistant',
      content:
        "That was a good visit. The main change: you're starting lisinopril, 10 mg every morning, to bring your blood pressure down. You'll get blood work in two weeks and see Dr. Sample again in a month. Want me to walk you through the plan one step at a time?",
    },
    { role: 'user', content: 'Why does she want blood work so soon?' },
    {
      role: 'assistant',
      content:
        "Dr. Sample said it's to check your kidneys and your potassium after you start lisinopril, because medicines in that family can change both. That's step 4 on your plan. If you want to know more about what they're looking for, it's a good question for the office when you book it.",
    },
  ],
}
