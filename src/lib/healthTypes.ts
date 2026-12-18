/**
 * The shapes Clara's lab explanations and visit recaps come back in. The server builds them
 * from the matching schemas in server/labs.ts and server/visits.ts (a test keeps them in sync).
 */

export type LabFlag = 'critical' | 'high' | 'low' | 'abnormal' | 'normal' | 'none'

export type LabResult = {
  panel: string
  test: string
  value: string
  unit: string
  range: string
  flag: LabFlag
  measures: string
  meaning: string
}

export type LabReport = {
  readable: boolean
  problem: string
  lab: string
  collected_on: string
  ordered_by: string
  overview: string
  call_today: string[]
  results: LabResult[]
  questions: string[]
}

export type MedChange = 'new' | 'stop' | 'change' | 'continue' | 'discussed'

export type Recap = {
  usable: boolean
  problem: string
  speakers: { label: string; role: string }[]
  title: string
  summary: string
  findings: string[]
  diagnoses: { name: string; plain: string }[]
  medications: { name: string; change: MedChange; details: string }[]
  tests: { name: string; details: string }[]
  referrals: { to: string; details: string }[]
  follow_up: { what: string; when: string }[]
  plan: string[]
  call_if: string[]
  words: { term: string; plain: string }[]
  open_questions: string[]
  debrief_opening: string
}

export type LabStatus = 'uploaded' | 'reading' | 'ready' | 'failed'
export type VisitStatus = 'recording' | 'uploaded' | 'transcribing' | 'summarizing' | 'ready' | 'failed'

export type LabRecord = {
  id: string
  status: LabStatus
  files: string[]
  report: LabReport | null
  lab: string | null
  collected_on: string | null
  error: string | null
  created_at: string
}

export type VisitRecord = {
  id: string
  status: VisitStatus
  provider_name: string | null
  started_at: string
  duration_seconds: number | null
  recap: Recap | null
  checked: string[]
  error: string | null
}

export type ChatLine = { role: 'user' | 'assistant'; content: string }
