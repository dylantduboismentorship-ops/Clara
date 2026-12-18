/**
 * Put an appointment on any calendar, with the reminders the user picked.
 * - Apple Calendar, Outlook desktop and every other app: a standard .ics file. The reminders
 *   ride inside it as alarms, so the user's own phone/computer does the reminding.
 * - Google, Outlook.com, Microsoft 365, Yahoo: their "new event" links, pre-filled.
 *   (Those links can't carry custom reminders; the calendar's default reminder applies.)
 * Times are "floating" local times: they land at the same clock time in the user's own time zone.
 */

export type ReminderId = '1w' | '3d' | '1d' | 'morning' | '2h' | '30m'

export const REMINDERS: { id: ReminderId; label: string }[] = [
  { id: '1w', label: '1 week before' },
  { id: '3d', label: '3 days before' },
  { id: '1d', label: 'The day before' },
  { id: 'morning', label: 'Morning of (8 AM)' },
  { id: '2h', label: '2 hours before' },
  { id: '30m', label: '30 minutes before' },
]

export type CalendarApp = 'apple' | 'google' | 'outlook' | 'office365' | 'yahoo' | 'other'

export const CALENDAR_APPS: { id: CalendarApp; label: string; hint: string }[] = [
  { id: 'apple', label: 'Apple Calendar', hint: 'iPhone, iPad, Mac' },
  { id: 'google', label: 'Google Calendar', hint: 'Gmail, Android' },
  { id: 'outlook', label: 'Outlook.com', hint: 'Hotmail, Live, Outlook app' },
  { id: 'office365', label: 'Microsoft 365', hint: 'Work or school Outlook' },
  { id: 'yahoo', label: 'Yahoo Calendar', hint: 'Yahoo Mail' },
  { id: 'other', label: 'Something else', hint: 'Any app that opens .ics files' },
]

export type CalendarEvent = {
  id: string
  title: string
  date: string // YYYY-MM-DD
  time: string // HH:MM (24h)
  minutes: number
  location?: string
  notes?: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const startOf = (e: CalendarEvent) => new Date(`${e.date}T${e.time}:00`)
const endOf = (e: CalendarEvent) => new Date(startOf(e).getTime() + e.minutes * 60000)
const stamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`
const esc = (s = '') => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

function trigger(id: ReminderId, e: CalendarEvent): string {
  switch (id) {
    case '1w': return 'TRIGGER:-P7D'
    case '3d': return 'TRIGGER:-P3D'
    case '1d': return 'TRIGGER:-P1D'
    case '2h': return 'TRIGGER:-PT2H'
    case '30m': return 'TRIGGER:-PT30M'
    case 'morning': {
      // 8:00 AM on the day, as an offset from the start time
      const mins = Math.max(0, startOf(e).getHours() * 60 + startOf(e).getMinutes() - 8 * 60)
      return mins ? `TRIGGER:-PT${mins}M` : 'TRIGGER:PT0M'
    }
  }
}

export function icsFor(e: CalendarEvent, reminders: ReminderId[]): string {
  const now = new Date()
  const utc = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`
  const alarms = reminders.flatMap((r) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(`Reminder: ${e.title}`)}`,
    trigger(r, e),
    'END:VALARM',
  ])
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//In Your Corner//Clara//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.id}@inyourcorner`,
    `DTSTAMP:${utc}`,
    `DTSTART:${stamp(startOf(e))}`,
    `DTEND:${stamp(endOf(e))}`,
    `SUMMARY:${esc(e.title)}`,
    e.location ? `LOCATION:${esc(e.location)}` : '',
    e.notes ? `DESCRIPTION:${esc(e.notes)}` : '',
    ...alarms,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n')
}

export function downloadIcs(e: CalendarEvent, reminders: ReminderId[]) {
  const blob = new Blob([icsFor(e, reminders)], { type: 'text/calendar;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${e.title.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'appointment'}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export function calendarLink(app: CalendarApp, e: CalendarEvent): string | null {
  const s = startOf(e), en = endOf(e)
  const q = (o: Record<string, string>) => new URLSearchParams(o).toString()
  switch (app) {
    case 'google':
      return `https://calendar.google.com/calendar/render?${q({ action: 'TEMPLATE', text: e.title, dates: `${stamp(s)}/${stamp(en)}`, details: e.notes ?? '', location: e.location ?? '' })}`
    case 'outlook':
      return `https://outlook.live.com/calendar/0/action/compose?${q({ subject: e.title, startdt: iso(s), enddt: iso(en), location: e.location ?? '', body: e.notes ?? '' })}`
    case 'office365':
      return `https://outlook.office.com/calendar/0/action/compose?${q({ subject: e.title, startdt: iso(s), enddt: iso(en), location: e.location ?? '', body: e.notes ?? '' })}`
    case 'yahoo':
      return `https://calendar.yahoo.com/?${q({ v: '60', title: e.title, st: stamp(s), et: stamp(en), in_loc: e.location ?? '', desc: e.notes ?? '' })}`
    default:
      return null // apple / other → .ics file
  }
}

/** Open the right calendar for the user's app; Apple/other get the .ics with their reminders. */
export function addToCalendar(app: CalendarApp, e: CalendarEvent, reminders: ReminderId[]) {
  const link = calendarLink(app, e)
  if (link) window.open(link, '_blank', 'noopener')
  else downloadIcs(e, reminders)
}
