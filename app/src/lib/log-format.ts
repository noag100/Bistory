// עזרים משותפים למסכי היומנים (יומן פעולות ויומן שגיאות)

const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

/** dd/MM/yyyy HH:mm:ss לפי שעון ישראל */
export function logTime(iso: string): string {
  const p = Object.fromEntries(fmt.formatToParts(new Date(iso)).map(x => [x.type, x.value]))
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`
}

export type Period = '7' | '30' | '90' | 'custom'
export const periods: { key: Period; label: string }[] = [
  { key: '7', label: '7 ימים' },
  { key: '30', label: '30 ימים' },
  { key: '90', label: '90 ימים' },
  { key: 'custom', label: 'מתאריך עד תאריך' },
]

/** תחילת יום לפי שעון ישראל, בפורמט ISO (YYYY-MM-DD → זמן אמיתי) */
function israelDayStart(day: string): string {
  // שעון ישראל הוא UTC+2 או UTC+3. מחשבים את ההפרש לאותו יום.
  const probe = new Date(`${day}T12:00:00Z`)
  const tz = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', timeZoneName: 'shortOffset' })
    .formatToParts(probe).find(p => p.type === 'timeZoneName')?.value ?? 'GMT+2'
  const hours = Number(tz.replace('GMT', '')) || 2
  return new Date(new Date(`${day}T00:00:00Z`).getTime() - hours * 3600_000).toISOString()
}

/** הטווח לשאילתה: מ־(כולל) ועד (לא כולל). null = בלי גבול. */
export function periodRange(period: Period, from: string, to: string): { gte: string | null; lt: string | null } {
  if (period !== 'custom') return { gte: new Date(Date.now() - Number(period) * 86400_000).toISOString(), lt: null }
  const next = to ? new Date(new Date(`${to}T00:00:00Z`).getTime() + 86400_000).toISOString().slice(0, 10) : ''
  return { gte: from ? israelDayStart(from) : null, lt: next ? israelDayStart(next) : null }
}

/** טקסט חיפוש בטוח לסינון של PostgREST (בלי תווים שמפרקים את הסינון) */
export const cleanSearch = (q: string) => q.trim().replace(/[,()*%\\:"']/g, ' ').replace(/\s+/g, ' ').slice(0, 80)
