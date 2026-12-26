import { useCallback, useEffect, useState } from 'react'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { configError, supabase } from './supabase'
import { BareHeader, Footer } from './CustomerHeader'
import GreetingCard, { type Template } from './components/GreetingCard'

// כרטיס ברכה (#/card/<קישור>): נפתח לכל מי שמחזיקה בקישור, בלי כניסה. רק הברכה: בלי מחיר, טלפון, פרטי איסוף
// או גישה להזמנה. המסד בודק שהקישור פעיל ושההזמנה לא בוטלה (read_greeting), ומחזיר רק את פרטי הכרטיס.
// הקישור נמצא אחרי ה־#, ולכן הוא לא נשלח לשרת של האתר ולא נשמר ביומנים שלו.

type Card = { template: Template; sender_name: string | null; recipient_name: string | null; message: string | null }

const tokenFrom = (hash: string) => {
  const t = decodeURIComponent(hash.replace(/^#\/card\/?/, '')).trim()
  return /^[0-9a-f]{32,128}$/i.test(t) ? t : null
}

export default function CardScreen({ hash }: { hash: string }) {
  const token = tokenFrom(hash)
  const [card, setCard] = useState<Card | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'error'>(token && supabase ? 'loading' : 'missing')
  const [error, setError] = useState<string | null>(configError)

  const load = useCallback(async () => {
    if (!supabase || !token) return
    setState('loading')
    const { data, error: e } = await supabase.rpc('read_greeting', { p_token: token })
    if (e) { setError(friendlyErrorText(e, { source: 'card_screen', action: 'load', what: 'את הכרטיס' })); setState('error'); return }
    const row = ((data ?? []) as Card[])[0]
    if (!row) { setState('missing'); return }
    setCard(row)
    setState('ok')
  }, [token])
  useEffect(() => { void load() }, [load])

  return (
    <>
      <BareHeader />
      <main id="main-content" tabIndex={-1} className="card-page">
        {state === 'loading' && <p role="status">פותחת את הכרטיס…</p>}

        {state === 'ok' && card && (
          <>
            <h1 className="card-title">ברכה בשבילך</h1>
            <div className="card-open">
              <GreetingCard template={card.template} recipient={card.recipient_name} sender={card.sender_name} message={card.message} big label="כרטיס הברכה" />
            </div>
            <p className="small card-from-note">הכרטיס נשלח עם מארז קינוחים מ־BISTORY.</p>
            <a className="btn secondary-btn" href="#/">להכיר את BISTORY</a>
          </>
        )}

        {state === 'missing' && (
          <div className="card card-missing">
            <h1>הכרטיס לא זמין</h1>
            <p>ייתכן שהקישור לא הועתק במלואו, או שההזמנה בוטלה.</p>
            <a className="btn secondary-btn" href="#/">לדף הבית</a>
          </div>
        )}

        {state === 'error' && (
          <div className="card error card-missing" role="alert">
            <h1>לא הצלחנו לפתוח את הכרטיס</h1>
            <p>{error}</p>
            {supabase && <button type="button" onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}
      </main>
      <Footer bare />
    </>
  )
}
