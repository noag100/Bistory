import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

type Slot = { id: number; pickup_at: string; is_open: boolean; active_orders: number }
type RowState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'error'; message: string }

const TZ = 'Asia/Jerusalem'
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
const HOURS_48 = 48 * 60 * 60 * 1000
const DAYS_AHEAD = 60
const TIMES = Array.from({ length: 31 }, (_, i) => {
  const m = 7 * 60 + i * 30 // 07:00 עד 22:00, כל חצי שעה
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})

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

// הימים הקרובים לפי לוח השנה בישראל: ערך YYYY-MM-DD ותווית בעברית.
function upcomingDays(): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = []
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const at = new Date(Date.now() + i * 86400000)
    const value = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
    const label = (i === 0 ? 'היום, ' : i === 1 ? 'מחר, ' : '') + fmtDay(at.toISOString())
    out.push({ value, label })
  }
  return out
}

export default function PickupSlots() {
  const [slots, setSlots] = useState<Slot[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [rows, setRows] = useState<Record<number, RowState>>({})
  const [newDay, setNewDay] = useState('')
  const [newTime, setNewTime] = useState('')
  const days = upcomingDays()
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
  const addError = !picked
    ? null
    : picked.getTime() <= Date.now()
      ? 'השעה הזו כבר עברה היום. צריך לבחור שעה מאוחרת יותר.'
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
      <div className="pick">
        <div>
          <label htmlFor="new-slot-day">יום</label>
          <select
            id="new-slot-day"
            value={newDay}
            aria-invalid={addError ? true : undefined}
            aria-describedby={addError ? 'new-slot-err' : undefined}
            onChange={e => { setNewDay(e.target.value); setAddMsg(null) }}
          >
            <option value="">בחירת יום</option>
            {days.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="new-slot-time">שעה</label>
          <select
            id="new-slot-time"
            value={newTime}
            aria-invalid={addError ? true : undefined}
            aria-describedby={addError ? 'new-slot-err' : undefined}
            onChange={e => { setNewTime(e.target.value); setAddMsg(null) }}
          >
            <option value="">בחירת שעה</option>
            {TIMES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <button onClick={() => void add()} disabled={!picked || !!addError || adding}>
          {adding ? 'מוסיפה…' : 'הוספת מועד'}
        </button>
      </div>
      {picked && !addError && (
        <p className="preview">יתווסף: <strong>{fmtDay(picked.toISOString())}, בשעה {fmtTime(picked.toISOString())}</strong></p>
      )}
      {addError && <p id="new-slot-err" className="field-error">{addError}</p>}
      {lessThan48 && <p className="small">שימי לב: פחות מ־48 שעות מעכשיו, אז לקוחות כבר לא יוכלו לבחור במועד הזה.</p>}
      <p className="save-status" role="status">
        {addMsg && (addMsg.ok ? addMsg.text : <span className="field-error">{addMsg.text}</span>)}
      </p>
    </section>
  )
}
