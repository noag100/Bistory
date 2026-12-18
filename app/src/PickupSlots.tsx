import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

type Slot = { id: number; pickup_at: string; is_open: boolean; active_orders: number }
type RowState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'error'; message: string }

const TZ = 'Asia/Jerusalem'
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
const HOURS_48 = 48 * 60 * 60 * 1000
const DAYS_AHEAD = 60
const FRIDAY_LAST = '13:00' // שבת נכנסת ביום שישי: מועד אחרון ביום שישי
const ALL_TIMES = Array.from({ length: 31 }, (_, i) => {
  const m = 7 * 60 + i * 30 // 07:00 עד 22:00, כל חצי שעה
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})
const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']

// תאריך בלוח השנה (YYYY-MM-DD) לפי שעון ישראל
const israelDate = (at: Date) =>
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
function israelTime(day: string, time: string): Date {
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

export default function PickupSlots() {
  const [slots, setSlots] = useState<Slot[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [rows, setRows] = useState<Record<number, RowState>>({})
  const [newDay, setNewDay] = useState('')
  const [newTime, setNewTime] = useState('')
  const today = israelDate(new Date())
  const lastDay = addDays(today, DAYS_AHEAD - 1)
  const [open, setOpen] = useState(false)
  const popRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLButtonElement>(null)
  const [view, setView] = useState(() => { const [y, m] = today.split('-').map(Number); return { y, m: m - 1 } })
  const [adding, setAdding] = useState(false)
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setLoadError(null)
    const { data, error } = await supabase.rpc('demo_pickup_slots')
    if (error) setLoadError(`לא הצלחנו לקרוא את מועדי האיסוף: ${error.message}`)
    else setSlots((data ?? []) as Slot[])
    setLoading(false)
  }, [])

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
    popRef.current?.querySelector<HTMLButtonElement>('.cal-day.sel, .cal-day.today, .cal-day:not(:disabled)')?.focus()
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick) }
  }, [open])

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
  const freeTimes = dayTimes.filter(t => !takenTimes.has(t))
  const dayHours = [...new Set(dayTimes.map(t => t.slice(0, 2)))]
  const selHour = newTime.slice(0, 2)
  const selMin = newTime.slice(3, 5)
  const pickHour = (h: string) => {
    const first = freeTimes.find(t => t.startsWith(h + ':'))
    if (first) { setNewTime(first); setAddMsg(null) } // ‎:00 אם פנוי, אחרת ‎:30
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
  const moveMonth = (n: number) => setView(v => { const d = new Date(Date.UTC(v.y, v.m + n, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() } })
  const addError = !picked
    ? null
    : picked.getTime() <= Date.now()
      ? 'השעה הזו כבר עברה היום. צריך לבחור שעה מאוחרת יותר.'
      : weekday(newDay) === 6
        ? 'בשבת אין מועדי איסוף.'
        : weekday(newDay) === 5 && newTime > FRIDAY_LAST
          ? `ביום שישי אפשר לקבוע מועד עד ${FRIDAY_LAST}.`
          : slots.some(s => new Date(s.pickup_at).getTime() === picked.getTime())
        ? 'המועד הזה כבר קיים ברשימה.'
        : null
  const fieldText = picked && !addError
    ? `${dayLabel(newDay)} · ${hebrewFull(newDay)} · ${newTime}`
    : newDay
      ? `${dayLabel(newDay)} · ${hebrewFull(newDay)} · בחירת שעה`
      : ''
  const lessThan48 = picked && !addError && picked.getTime() - Date.now() < HOURS_48

  const add = async () => {
    if (!supabase || !picked || addError) return
    setAdding(true)
    setAddMsg(null)
    const { data, error } = await supabase.rpc('demo_add_pickup_slot', { p_pickup_at: picked.toISOString() })
    const row = (Array.isArray(data) ? data[0] : data) as Slot | undefined
    if (error || !row) {
      setAddMsg({ ok: false, text: `המועד לא נוסף: ${error?.message ?? 'שגיאה לא ידועה'}` })
    } else {
      setSlots(list => [...list, row].sort((a, b) => a.pickup_at.localeCompare(b.pickup_at)))
      setAddMsg({ ok: true, text: `נוסף מועד: ${fmtDay(row.pickup_at)} ${fmtTime(row.pickup_at)}` })
      setNewDay('')
      setNewTime('')
      setOpen(false)
    }
    setAdding(false)
  }

  const toggle = async (slot: Slot) => {
    if (!supabase) return
    setRows(r => ({ ...r, [slot.id]: { kind: 'saving' } }))
    const { data, error } = await supabase.rpc('demo_set_pickup_open', { p_id: slot.id, p_is_open: !slot.is_open })
    const row = (Array.isArray(data) ? data[0] : data) as Slot | undefined
    if (error || !row) {
      setRows(r => ({ ...r, [slot.id]: { kind: 'error', message: error?.message ?? 'השינוי לא נשמר.' } }))
      return
    }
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
      <p className="small">בשבת אין מועדי איסוף, וביום שישי עד {FRIDAY_LAST}.</p>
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
            <div className="pop-main">
            <div className="cal-head">
              <button type="button" className="secondary cal-nav" onClick={() => moveMonth(-1)} disabled={!canPrev} aria-label="החודש הקודם">›</button>
              <div className="cal-title" aria-live="polite">
                <strong>{MONTHS[view.m]} {view.y}</strong>
                <span>{hebMonths}</span>
              </div>
              <button type="button" className="secondary cal-nav" onClick={() => moveMonth(1)} disabled={!canNext} aria-label="החודש הבא">‹</button>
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
                    const out = day < today || day > lastDay
                    const noTimes = !sat && !out && timesFor(day).every(t => israelTime(day, t).getTime() <= Date.now())
                    const disabled = sat || out || noTimes
                    const count = slotDays.get(day) ?? 0
                    const heb = hebrewDate(day)
                    const label = `${dayLabel(day)}, ${hebrewFull(day)}${sat ? ', שבת, אין איסוף' : ''}${count === 1 ? ', מועד אחד קיים' : count > 1 ? `, ${count} מועדים קיימים` : ''}`
                    return (
                      <span key={day} role="gridcell">
                        <button
                          type="button"
                          className={`cal-day${day === newDay ? ' sel' : ''}${day === today ? ' today' : ''}${sat ? ' sat' : ''}`}
                          disabled={disabled}
                          aria-pressed={day === newDay}
                          aria-label={label}
                          title={sat ? 'שבת: אין מועדי איסוף' : undefined}
                          onClick={() => { setNewDay(day); setNewTime(''); setAddMsg(null) }}
                        >
                          <span className="g">{Number(day.slice(8))}</span>
                          <span className="h">{heb.dayNum === 1 ? `${heb.day} ${heb.month}` : heb.day}</span>
                          {count > 0 && <span className="cal-dot" aria-hidden="true" />}
                        </button>
                      </span>
                    )
                  })}
                </div>
              ))}
            </div>
            <p className="small cal-legend"><span className="cal-dot" aria-hidden="true" /> יש כבר מועד ביום הזה</p>

            </div>
            <div className="pop-side">
            {!newDay && <p className="small pick-hint">בוחרים יום בלוח, ואז שעה.</p>}
            {newDay && (
              <div className="times" role="group" aria-label={`שעה ל${dayLabel(newDay)}`}>
                <p className="times-title">{dayLabel(newDay)} <span className="heb-full">· {hebrewFull(newDay)}</span></p>
                {dayTimes.length === 0 && <p className="small">אין שעות פנויות ביום הזה.</p>}
                {dayHours.length > 0 && (
                  <>
                    <p className="sub-label" id="hour-label">שעה</p>
                    <div className="hour-grid" role="group" aria-labelledby="hour-label">
                      {dayHours.map(h => {
                        const free = freeTimes.some(t => t.startsWith(h + ':'))
                        return (
                          <button
                            type="button"
                            key={h}
                            className={`time${h === selHour ? ' sel' : ''}`}
                            aria-pressed={h === selHour}
                            aria-label={`${h}:00 עד ${h}:30`}
                            disabled={!free}
                            onClick={() => pickHour(h)}
                          >
                            {Number(h)}
                          </button>
                        )
                      })}
                    </div>
                    <p className="sub-label" id="min-label">דקות</p>
                    <div className="min-grid" role="group" aria-labelledby="min-label">
                      {['00', '30'].map(m => {
                        const t = `${selHour}:${m}`
                        const ok = !!selHour && freeTimes.includes(t)
                        return (
                          <button
                            type="button"
                            key={m}
                            className={`time${ok && m === selMin ? ' sel' : ''}`}
                            aria-pressed={ok && m === selMin}
                            disabled={!ok}
                            title={selHour && dayTimes.includes(t) && takenTimes.has(t) ? 'כבר קיים מועד בשעה הזו' : undefined}
                            onClick={() => { setNewTime(t); setAddMsg(null) }}
                          >
                            <bdi dir="ltr">{selHour || '--'}:{m}</bdi>
                          </button>
                        )
                      })}
                    </div>
                    {picked && !addError && <p className="chosen" aria-live="polite">נבחר: <strong dir="ltr">{newTime}</strong></p>}
                  </>
                )}
              </div>
            )}
            <div className="pop-foot">
              <button type="button" onClick={() => void add()} disabled={!picked || !!addError || adding}>
                {adding ? 'מוסיפה…' : 'הוספת המועד'}
              </button>
              <button type="button" className="secondary" onClick={() => { setOpen(false); fieldRef.current?.focus() }}>סגירה</button>
            </div>
            </div>
          </div>
        )}
      </div>
      {addError && <p id="new-slot-err" className="field-error">{addError}</p>}
      {lessThan48 && <p className="small">שימי לב: פחות מ־48 שעות מעכשיו, אז לקוחות כבר לא יוכלו לבחור במועד הזה.</p>}
      <p className="save-status" role="status">
        {addMsg && (addMsg.ok ? addMsg.text : <span className="field-error">{addMsg.text}</span>)}
      </p>
    </section>
  )
}
