import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

type Slot = { id: number; pickup_at: string; is_open: boolean; active_orders: number }
type RowState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'error'; message: string }

const TZ = 'Asia/Jerusalem'
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
const HOURS_48 = 48 * 60 * 60 * 1000

export default function PickupSlots() {
  const [slots, setSlots] = useState<Slot[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [rows, setRows] = useState<Record<number, RowState>>({})
  const [newAt, setNewAt] = useState('')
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

  // datetime-local נותן שעה מקומית בלי אזור זמן; הדפדפן ממיר אותה לזמן מלא.
  const picked = newAt ? new Date(newAt) : null
  const addError = !newAt
    ? null
    : !picked || Number.isNaN(picked.getTime())
      ? 'התאריך או השעה לא תקינים.'
      : picked.getTime() <= Date.now()
        ? 'המועד צריך להיות בעתיד.'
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
      setNewAt('')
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
      <label htmlFor="new-slot">תאריך ושעה</label>
      <div className="row">
        <input
          id="new-slot"
          type="datetime-local"
          value={newAt}
          step={900}
          aria-invalid={addError ? true : undefined}
          aria-describedby={addError ? 'new-slot-err' : undefined}
          onChange={e => { setNewAt(e.target.value); setAddMsg(null) }}
        />
        <button onClick={() => void add()} disabled={!newAt || !!addError || adding}>
          {adding ? 'מוסיפה…' : 'הוספת מועד'}
        </button>
      </div>
      {addError && <p id="new-slot-err" className="field-error">{addError}</p>}
      {lessThan48 && <p className="small">שימי לב: פחות מ־48 שעות מעכשיו, אז לקוחות כבר לא יוכלו לבחור במועד הזה.</p>}
      <p className="save-status" role="status">
        {addMsg && (addMsg.ok ? addMsg.text : <span className="field-error">{addMsg.text}</span>)}
      </p>
    </section>
  )
}
