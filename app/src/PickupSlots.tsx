import { useCallback, useEffect, useState } from 'react'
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

export default function PickupSlots() {
  const [slots, setSlots] = useState<Slot[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [rows, setRows] = useState<Record<number, RowState>>({})
  const [newDay, setNewDay] = useState('')
  const [newTime, setNewTime] = useState('')
  const today = israelDate(new Date())
  const lastDay = addDays(today, DAYS_AHEAD - 1)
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

  // ימי החודש המוצג, מסודרים בשבועות שמתחילים ביום ראשון
  const firstDow = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate()
  const cells: (string | null)[] = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => ymd(view.y, view.m, i + 1))]
  while (cells.length % 7) cells.push(null)
  const monthStart = ymd(view.y, view.m, 1)
  const canPrev = monthStart > today
  const canNext = ymd(view.y, view.m, daysInMonth) < lastDay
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
      <p className="small">בוחרים יום בלוח ואז שעה. בשבת אין מועדי איסוף, וביום שישי עד {FRIDAY_LAST}.</p>
      <div className="cal" role="group" aria-labelledby="cal-title">
        <div className="cal-head">
          <button className="secondary cal-nav" onClick={() => moveMonth(-1)} disabled={!canPrev} aria-label="החודש הקודם">›</button>
          <strong id="cal-title" aria-live="polite">{MONTHS[view.m]} {view.y}</strong>
          <button className="secondary cal-nav" onClick={() => moveMonth(1)} disabled={!canNext} aria-label="החודש הבא">‹</button>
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
                const label = `${dayLabel(day)}${sat ? ', שבת, אין איסוף' : ''}${count ? `, ${count} מועדים קיימים` : ''}`
                return (
                  <span key={day} role="gridcell">
                    <button
                      className={`cal-day${day === newDay ? ' sel' : ''}${day === today ? ' today' : ''}${sat ? ' sat' : ''}`}
                      disabled={disabled}
                      aria-pressed={day === newDay}
                      aria-label={label}
                      title={sat ? 'שבת: אין מועדי איסוף' : undefined}
                      onClick={() => { setNewDay(day); setNewTime(''); setAddMsg(null) }}
                    >
                      {Number(day.slice(8))}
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

      {newDay && (
        <div className="times" role="group" aria-label={`שעות פנויות ל${dayLabel(newDay)}`}>
          <p className="times-title">{dayLabel(newDay)} · בחירת שעה</p>
          {dayTimes.length === 0 && <p className="small">אין שעות פנויות ביום הזה.</p>}
          <div className="time-grid">
            {dayTimes.map(t => (
              <button
                key={t}
                className={`time${t === newTime ? ' sel' : ''}`}
                aria-pressed={t === newTime}
                disabled={takenTimes.has(t)}
                title={takenTimes.has(t) ? 'כבר קיים מועד בשעה הזו' : undefined}
                onClick={() => { setNewTime(t); setAddMsg(null) }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      {picked && !addError && (
        <div className="confirm-add">
          <p className="preview">יתווסף: <strong>{fmtDay(picked.toISOString())}, בשעה {fmtTime(picked.toISOString())}</strong></p>
          <button onClick={() => void add()} disabled={adding}>{adding ? 'מוסיפה…' : 'הוספת המועד'}</button>
        </div>
      )}
      {addError && <p id="new-slot-err" className="field-error">{addError}</p>}
      {lessThan48 && <p className="small">שימי לב: פחות מ־48 שעות מעכשיו, אז לקוחות כבר לא יוכלו לבחור במועד הזה.</p>}
      <p className="save-status" role="status">
        {addMsg && (addMsg.ok ? addMsg.text : <span className="field-error">{addMsg.text}</span>)}
      </p>
    </section>
  )
}
