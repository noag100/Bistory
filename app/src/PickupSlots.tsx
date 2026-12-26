import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, type Collection } from './supabase'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logEvent } from './lib/log-event'
import { validatePickupSlot, FRIDAY_LAST } from './lib/validation'

type Slot = { id: number; pickup_at: string; is_open: boolean; active_orders: number }
type RowState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'error'; message: string }

const TZ = 'Asia/Jerusalem'
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
const HOURS_48 = 48 * 60 * 60 * 1000
const DAYS_AHEAD = 60
const ALL_TIMES = Array.from({ length: 31 }, (_, i) => {
  const m = 7 * 60 + i * 30 // 07:00 עד 22:00, כל חצי שעה
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})
const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']

// תאריך בלוח השנה (YYYY-MM-DD) לפי שעון ישראל
export const israelDate = (at: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
const ymd = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const weekday = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = ראשון ... 6 = שבת
}
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
const timesFor = (day: string) => (weekday(day) === 5 ? ALL_TIMES.filter(t => t <= FRIDAY_LAST) : weekday(day) === 6 ? [] : ALL_TIMES)
const dayLabel = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('he-IL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'numeric' })
}

// מחזיר את הרגע המדויק של תאריך ושעה בשעון ישראל, בלי קשר לאזור הזמן של המחשב.
export function israelTime(day: string, time: string): Date {
  const [y, mo, d] = day.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(guess))
      .map(p => [p.type, p.value]),
  )
  const asIsrael = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute)
  return new Date(guess - (asIsrael - guess))
}

// מספר בגימטריה (1–999), למשל 17 ← י״ז, 787 ← תשפ״ז
function gematria(n: number): string {
  const vals: [number, string][] = [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'], [30, 'ל'], [20, 'כ'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']]
  let out = ''
  let rest = n
  for (const [v, ch] of vals) {
    while (rest >= v) {
      if (rest === 15) { out += 'טו'; rest = 0; break }
      if (rest === 16) { out += 'טז'; rest = 0; break }
      out += ch
      rest -= v
    }
  }
  return out.length === 1 ? `${out}׳` : `${out.slice(0, -1)}״${out.slice(-1)}`
}

// תאריך עברי של יום בלוח: יום בגימטריה, חודש ושנה
function hebrewDate(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('he-IL-u-ca-hebrew', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
      .formatToParts(new Date(Date.UTC(y, m - 1, d, 12)))
      .map(p => [p.type, p.value]),
  )
  const dayNum = Number(parts.day)
  return { day: gematria(dayNum), dayNum, month: parts.month as string, year: gematria(Number(parts.year) % 1000) }
}
const hebrewFull = (day: string) => { const h = hebrewDate(day); return `${h.day} ב${h.month} ${h.year}` }

export default function PickupSlots({ collection }: { collection: Collection }) {
  const [slots, setSlots] = useState<Slot[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [rows, setRows] = useState<Record<number, RowState>>({})
  const [newDay, setNewDay] = useState('')
  const [newTime, setNewTime] = useState('')
  // אפשר לבחור רק ימים בתוך תאריכי הקולקציה, מהיום והלאה, ועד DAYS_AHEAD ימים קדימה
  const realToday = israelDate(new Date())
  const today = collection.starts_on > realToday ? collection.starts_on : realToday
  const maxDay = addDays(realToday, DAYS_AHEAD - 1)
  const lastDay = collection.ends_on < maxDay ? collection.ends_on : maxDay
  const canAdd = lastDay >= today
  const [open, setOpen] = useState(false)
  const popRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLButtonElement>(null)
  const [view, setView] = useState(() => { const [y, m] = today.split('-').map(Number); return { y, m: m - 1 } })
  const [adding, setAdding] = useState(false)
  const [focusDay, setFocusDay] = useState('')
  const wantFocus = useRef(false)
  const [tried, setTried] = useState(false)
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setLoadError(null)
    const { data, error } = await supabase.rpc('chef_pickup_slots', { p_collection_id: collection.id })
    if (error) setLoadError(friendlyErrorText(error, { source: 'pickup_slots', action: 'load', what: 'את מועדי האיסוף' }))
    else setSlots((data ?? []) as Slot[])
    setLoading(false)
  }, [collection.id])

  useEffect(() => {
    if (supabase) void load()
    else setLoading(false)
  }, [load])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); fieldRef.current?.focus() } }
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node
      if (!popRef.current?.contains(t) && !fieldRef.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    // פוקוס ליום שנבחר, ואם אין: ליום הפנוי הראשון (גם כשהיום עצמו חסום, למשל בשבת)
    wantFocus.current = true
    setFocusDay(newDay || nextEnabled(today, 1) || '')
    // הלוח כולו בתוך החלון, גם בחלון נמוך או בהגדלה (אז גוללים בתוך הלוח)
    popRef.current?.scrollIntoView({ block: 'nearest' })
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick) }
  }, [open])

  // הלוח עובד במקלדת: Tab אחד נכנס ליום, והחיצים עוברים בין ימים פנויים
  useEffect(() => {
    if (!open || !focusDay || !wantFocus.current) return
    const [y, m] = focusDay.split('-').map(Number)
    if (y !== view.y || m - 1 !== view.m) { setView({ y, m: m - 1 }); return }
    wantFocus.current = false
    popRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focusDay}"]`)?.focus({ preventScroll: true })
  }, [focusDay, open, view])

  const picked = newDay && newTime ? israelTime(newDay, newTime) : null
  const slotDays = new Map<string, number>()
  for (const sl of slots) {
    const k = israelDate(new Date(sl.pickup_at))
    slotDays.set(k, (slotDays.get(k) ?? 0) + 1)
  }
  const takenTimes = new Set(
    slots.filter(sl => israelDate(new Date(sl.pickup_at)) === newDay).map(sl => fmtTime(sl.pickup_at)),
  )
  const dayTimes = newDay ? timesFor(newDay).filter(t => israelTime(newDay, t).getTime() > Date.now()) : []
  const dayEnabled = (day: string) =>
    day >= today && day <= lastDay && weekday(day) !== 6 && timesFor(day).some(t => israelTime(day, t).getTime() > Date.now())
  function nextEnabled(from: string, step: number): string | null {
    for (let d = from, i = 0; i < DAYS_AHEAD + 7; i++, d = addDays(d, step)) {
      if (d < today || d > lastDay) { if ((step > 0 && d > lastDay) || (step < 0 && d < today)) return null; continue }
      if (dayEnabled(d)) return d
    }
    return null
  }
  const onDayKey = (e: React.KeyboardEvent, day: string) => {
    // בעברית הלוח מימין לשמאל: חץ שמאלה הוא היום הבא
    const steps: Record<string, number> = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 }
    const step = steps[e.key]
    if (!step) return
    e.preventDefault()
    let target: string | null = addDays(day, step)
    if (!dayEnabled(target)) target = nextEnabled(target, Math.sign(step))
    if (target) { wantFocus.current = true; setFocusDay(target) }
  }

  // ימי החודש המוצג, מסודרים בשבועות שמתחילים ביום ראשון
  const firstDow = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate()
  const cells: (string | null)[] = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => ymd(view.y, view.m, i + 1))]
  while (cells.length % 7) cells.push(null)
  const monthStart = ymd(view.y, view.m, 1)
  const canPrev = monthStart > today
  const canNext = ymd(view.y, view.m, daysInMonth) < lastDay
  const hebStart = hebrewDate(monthStart)
  const hebEnd = hebrewDate(ymd(view.y, view.m, daysInMonth))
  const hebMonths = hebStart.month === hebEnd.month ? `${hebStart.month} ${hebStart.year}` : `${hebStart.month}–${hebEnd.month} ${hebEnd.year}`
  const inView = (day: string) => day.slice(0, 7) === monthStart.slice(0, 7)
  const tabDay = focusDay && inView(focusDay) ? focusDay : cells.find(d => d && dayEnabled(d)) ?? ''
  const moveMonth = (n: number) => setView(v => { const d = new Date(Date.UTC(v.y, v.m + n, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() } })
  const slotErr = validatePickupSlot({ day: newDay, time: newTime, at: picked }, slots.map(s => new Date(s.pickup_at).getTime())).slot
  // לפני שבחרה יום ושעה, ההודעה מופיעה רק אחרי לחיצה על "אישור"
  const addError = picked || tried ? slotErr : undefined
  const fieldText = picked && !addError
    ? `${dayLabel(newDay)} · ${hebrewFull(newDay)} · ${newTime}`
    : newDay
      ? `${dayLabel(newDay)} · ${hebrewFull(newDay)} · בחירת שעה`
      : ''
  const lessThan48 = picked && !addError && picked.getTime() - Date.now() < HOURS_48

  const add = async () => {
    setTried(true)
    if (slotErr || !picked) {
      window.setTimeout(() => (newDay ? document.getElementById('new-slot-time') : popRef.current?.querySelector<HTMLElement>('.cal-day[tabindex="0"]'))?.focus(), 0)
      return
    }
    if (!supabase) return
    setAdding(true)
    setAddMsg(null)
    const { data, error } = await supabase.rpc('chef_add_pickup_slot', { p_collection_id: collection.id, p_pickup_at: picked.toISOString() })
    const row = (Array.isArray(data) ? data[0] : data) as Slot | undefined
    if (error || !row) {
      setAddMsg({ ok: false, text: `המועד לא נוסף. ${error ? friendlyErrorText(error, { source: 'pickup_slots', action: 'other', context: { op: 'add' } }) : 'נסי שוב בעוד רגע.'}` })
    } else {
      void logEvent('record_created', { table: 'pickup_slots', record_id: row.id, what: `מועד איסוף חדש: ${fmtDay(row.pickup_at)} ${fmtTime(row.pickup_at)}, בקולקציה ${collection.name}` })
      setSlots(list => [...list, row].sort((a, b) => a.pickup_at.localeCompare(b.pickup_at)))
      setAddMsg({ ok: true, text: `נוסף מועד: ${fmtDay(row.pickup_at)} ${fmtTime(row.pickup_at)}` })
      setNewDay('')
      setNewTime('')
      setTried(false)
      setOpen(false)
    }
    setAdding(false)
  }

  const toggle = async (slot: Slot) => {
    if (!supabase) return
    setRows(r => ({ ...r, [slot.id]: { kind: 'saving' } }))
    const { data, error } = await supabase.rpc('chef_set_pickup_open', { p_id: slot.id, p_is_open: !slot.is_open })
    const row = (Array.isArray(data) ? data[0] : data) as Slot | undefined
    if (error || !row) {
      setRows(r => ({ ...r, [slot.id]: { kind: 'error', message: error ? friendlyErrorText(error, { source: 'pickup_slots', action: 'other', context: { op: 'toggle' } }) : 'השינוי לא נשמר.' } }))
      return
    }
    void logEvent('record_updated', { table: 'pickup_slots', record_id: row.id, fields: ['is_open'], what: `מועד איסוף ${fmtDay(row.pickup_at)} ${fmtTime(row.pickup_at)} ${row.is_open ? 'נפתח' : 'נסגר'}` })
    setSlots(list => list.map(s => (s.id === row.id ? row : s)))
    setRows(r => ({ ...r, [slot.id]: { kind: 'idle' } }))
  }

  return (
    <section className="card slots" aria-labelledby="slots-title">
      <h2 id="slots-title">מועדי איסוף</h2>
      <p className="small">
        מועד סגור לא מוצג ללקוחות, אבל הזמנות שכבר נבחר בהן נשארות. מועדים לא נמחקים. לקוחות יכולות להזמין עד 48 שעות לפני המועד.
      </p>

      {loading && <p role="status">טוענת את מועדי האיסוף…</p>}
      {loadError && (
        <div role="alert">
          <p className="field-error">{loadError}</p>
          <button onClick={() => void load()}>לנסות שוב</button>
        </div>
      )}
      {!loading && !loadError && slots.length === 0 && <p>אין עדיין מועדי איסוף.</p>}

      {slots.length > 0 && (
        <ul className="slot-list">
          {slots.map(slot => {
            const past = new Date(slot.pickup_at).getTime() < Date.now()
            const st = rows[slot.id] ?? { kind: 'idle' }
            return (
              <li key={slot.id} className={slot.is_open && !past ? '' : 'muted'}>
                <div className="slot-when">
                  <strong>{fmtDay(slot.pickup_at)}</strong>
                  <span dir="ltr">{fmtTime(slot.pickup_at)}</span>
                </div>
                <div className="slot-meta">
                  <span className={`pill${slot.is_open ? '' : ' sold'}`}>{slot.is_open ? 'פתוח לבחירה' : 'סגור'}</span>
                  {past && <span className="pill sold">עבר</span>}
                  <span className="small">הזמנות: {slot.active_orders}</span>
                </div>
                <button
                  className="secondary"
                  onClick={() => void toggle(slot)}
                  disabled={st.kind === 'saving'}
                  aria-label={`${slot.is_open ? 'סגירה' : 'פתיחה'} של המועד ${fmtDay(slot.pickup_at)} ${fmtTime(slot.pickup_at)}`}
                >
                  {st.kind === 'saving' ? 'שומרת…' : slot.is_open ? 'סגירה לבחירה' : 'פתיחה לבחירה'}
                </button>
                {st.kind === 'error' && <p className="field-error slot-err">לא נשמר: {st.message}</p>}
              </li>
            )
          })}
        </ul>
      )}

      <h3>הוספת מועד</h3>
      {!canAdd ? <p className="small">הקולקציה הסתיימה, ולכן אי אפשר להוסיף לה מועדים.</p> : <>
      <p className="small">בתוך תאריכי הקולקציה. בשבת אין מועדי איסוף, וביום שישי עד {FRIDAY_LAST}.</p>
      <label id="new-slot-label" htmlFor="new-slot-field">יום ושעה</label>
      <div className="date-wrap">
        <button
          id="new-slot-field"
          ref={fieldRef}
          type="button"
          className={`date-field${fieldText ? '' : ' empty'}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-invalid={addError ? true : undefined}
          aria-describedby={addError ? 'new-slot-err' : undefined}
          onClick={() => setOpen(o => !o)}
        >
          <span>{fieldText || 'בחירת יום ושעה'}</span>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
        </button>

        {open && (
          <div ref={popRef} className="cal-pop" role="dialog" aria-modal="false" aria-label="בחירת מועד איסוף">
            <div className="cal-head">
              <button type="button" className="cal-nav" onClick={() => moveMonth(-1)} disabled={!canPrev} aria-label="החודש הקודם">›</button>
              <div className="cal-title" aria-live="polite">
                <strong>{MONTHS[view.m]} {view.y}</strong>
                <span>{hebMonths}</span>
              </div>
              <button type="button" className="cal-nav" onClick={() => moveMonth(1)} disabled={!canNext} aria-label="החודש הבא">‹</button>
            </div>
            <div className="cal-grid" role="grid">
              <div role="row" className="cal-row">
                {WEEKDAYS.map((w, i) => (
                  <span key={w} role="columnheader" className={`cal-wd${i === 6 ? ' sat' : ''}`}>{w}</span>
                ))}
              </div>
              {Array.from({ length: cells.length / 7 }, (_, r) => (
                <div role="row" className="cal-row" key={r}>
                  {cells.slice(r * 7, r * 7 + 7).map((day, i) => {
                    if (!day) return <span key={i} role="gridcell" className="cal-empty" />
                    const sat = weekday(day) === 6
                    const disabled = !dayEnabled(day)
                    const count = slotDays.get(day) ?? 0
                    const heb = hebrewDate(day)
                    const label = `${dayLabel(day)}, ${hebrewFull(day)}${sat ? ', שבת, אין איסוף' : ''}${count === 1 ? ', מועד אחד קיים' : count > 1 ? `, ${count} מועדים קיימים` : ''}`
                    return (
                      <span key={day} role="gridcell">
                        <button
                          type="button"
                          className={`cal-day${day === newDay ? ' sel' : ''}${day === realToday ? ' today' : ''}${sat ? ' sat' : ''}${count ? ' has' : ''}`}
                          disabled={disabled}
                          data-day={day}
                          tabIndex={day === tabDay ? 0 : -1}
                          onKeyDown={e => onDayKey(e, day)}
                          aria-pressed={day === newDay}
                          aria-label={label}
                          title={sat ? 'שבת: אין מועדי איסוף' : undefined}
                          onClick={() => {
                            setNewDay(day)
                            setFocusDay(day)
                            const free = timesFor(day).filter(t => israelTime(day, t).getTime() > Date.now() && !slots.some(sl => israelDate(new Date(sl.pickup_at)) === day && fmtTime(sl.pickup_at) === t))
                            setNewTime(t => (free.includes(t) ? t : free.includes('16:00') ? '16:00' : free[0] ?? ''))
                            setAddMsg(null)
                          }}
                        >
                          <span className="g">{Number(day.slice(8))}</span>
                          <span className="h">{heb.day}</span>
                        </button>
                      </span>
                    )
                  })}
                </div>
              ))}
            </div>

            <div className="pop-time">
              <label htmlFor="new-slot-time">שעה</label>
              <select
                id="new-slot-time"
                value={newTime}
                disabled={!newDay}
                aria-invalid={addError ? true : undefined}
                aria-describedby={addError ? 'new-slot-err' : undefined}
                onChange={e => { setNewTime(e.target.value); setAddMsg(null) }}
              >
                {!newDay && <option value="">בחרי יום</option>}
                {dayTimes.map(t => (
                  <option key={t} value={t} disabled={takenTimes.has(t)}>{t}{takenTimes.has(t) ? ' (קיים)' : ''}</option>
                ))}
              </select>
              <button type="button" onClick={() => void add()} disabled={adding}>
                {adding ? 'מוסיפה…' : 'אישור'}
              </button>
            </div>
            {addError && <p id="new-slot-err" className="field-error" role="alert">{addError}</p>}
            <button type="button" className="pop-close" onClick={() => { setOpen(false); fieldRef.current?.focus() }}>סגירה</button>
          </div>
        )}
      </div>
      {!open && addError && <p id="new-slot-err" className="field-error">{addError}</p>}
      {lessThan48 && <p className="small">שימי לב: פחות מ־48 שעות מעכשיו, אז לקוחות כבר לא יוכלו לבחור במועד הזה.</p>}
      <p className="save-status" role="status">
        {addMsg && (addMsg.ok ? addMsg.text : <span className="field-error">{addMsg.text}</span>)}
      </p>
      </>}
    </section>
  )
}
