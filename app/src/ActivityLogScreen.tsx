import { useCallback, useEffect, useState } from 'react'
import AdminLayout from './AdminHeader'
import { configError, supabase } from './supabase'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { validateDateRange } from './lib/validation'
import { cleanSearch, logTime, periodRange, periods, type Period } from './lib/log-format'

// יומן הפעולות (הסקיל logs-and-errors): מי עשתה מה ומתי. רק הקונדיטורית רואה אותו.
// מה שמגן על היומן הוא הכלל במסד (bistory_private.is_chef). המסך רק הולך אחריו.

type Row = { id: string; event_type: string; created_at: string; metadata: Record<string, unknown> | null }
type Person = { email: string; full_name: string | null; role: string }

const PAGE = 25

const eventTypes: { key: string; label: string; tone: string }[] = [
  { key: 'user_login', label: 'כניסה', tone: 'ev-blue' },
  { key: 'user_logout', label: 'יציאה', tone: 'ev-blue' },
  { key: 'permission_denied', label: 'ניסיון כניסה בלי הרשאה', tone: 'ev-gray' },
  { key: 'record_created', label: 'הוספה', tone: 'ev-green' },
  { key: 'record_updated', label: 'שינוי', tone: 'ev-yellow' },
  { key: 'record_deleted', label: 'מחיקה', tone: 'ev-orange' },
  { key: 'email_sent', label: 'מייל נשלח', tone: 'ev-purple' },
  { key: 'export_generated', label: 'ייצוא', tone: 'ev-gray' },
  { key: 'admin_action', label: 'פעולת ניהול', tone: 'ev-gray' },
]
const typeOf = (k: string) => eventTypes.find(t => t.key === k) ?? { key: k, label: k, tone: 'ev-gray' }
const roleWords: Record<string, string> = { pastry_chef: 'קונדיטורית', customer: 'לקוחה' }

export default function ActivityLogScreen() {
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [people, setPeople] = useState<Person[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(configError)
  const [open, setOpen] = useState<string | null>(null)

  // סינון
  const [type, setType] = useState('')
  const [period, setPeriod] = useState<Period>('30')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [who, setWho] = useState('')
  const [whoApplied, setWhoApplied] = useState('')
  const [page, setPage] = useState(0)

  // הרשימה של מי שמורשית: כדי להראות שם או תפקיד במקום מייל
  useEffect(() => {
    if (!supabase) return
    void supabase.from('allowed_users').select('email,full_name,role').then(({ data }) => setPeople((data ?? []) as Person[]))
  }, [])

  const rangeError = period === 'custom' ? validateDateRange({ from, to }).to : undefined

  const load = useCallback(async () => {
    // טווח תאריכים הפוך: מציגים הודעה ליד השדה, ולא מחפשים
    if (!supabase || rangeError) return
    setLoading(true)
    setLoadError(null)
    let q = supabase.from('system_logs').select('id,event_type,created_at,metadata', { count: 'exact' })
    if (type) q = q.eq('event_type', type)
    const { gte, lt } = periodRange(period, from, to)
    if (gte) q = q.gte('created_at', gte)
    if (lt) q = q.lt('created_at', lt)
    const s = cleanSearch(whoApplied)
    if (s) {
      const byName = people.filter(p => (p.full_name ?? '').includes(s)).map(p => `metadata->>email.eq.${p.email}`)
      q = q.or([`metadata->>email.ilike.*${s}*`, ...byName].join(','))
    }
    const { data, error, count } = await q.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
    if (error) setLoadError(friendlyErrorText(error, { source: 'activity_log_screen', action: 'load', what: 'את יומן הפעולות' }))
    else { setRows((data ?? []) as Row[]); setTotal(count ?? 0) }
    setLoading(false)
  }, [type, period, from, to, whoApplied, page, people, rangeError])
  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])

  const reset = () => { setType(''); setPeriod('30'); setFrom(''); setTo(''); setWho(''); setWhoApplied(''); setPage(0) }

  const personOf = (r: Row) => {
    const email = typeof r.metadata?.email === 'string' ? r.metadata.email : ''
    const p = people.find(x => x.email === email)
    if (p) return <>{p.full_name || roleWords[p.role] || p.role}</>
    return email ? <bdi dir="ltr">{email}</bdi> : <>בלי כניסה</>
  }
  const what = (r: Row) => {
    const t = typeof r.metadata?.what === 'string' ? r.metadata.what : ''
    return t.length > 80 ? `${t.slice(0, 80)}…` : t
  }

  const first = total === 0 ? 0 : page * PAGE + 1
  const last = Math.min(total, page * PAGE + PAGE)
  const pages = Math.max(1, Math.ceil(total / PAGE))

  return (
    <AdminLayout current="#/admin/logs">
      <main id="main-content" tabIndex={-1} className="logs">
        <h1>יומן פעולות</h1>
        <p className="small">מי עשתה מה ומתי: כניסות, הזמנות ושינויים במערכת. רק את רואה את היומן הזה.</p>

        <form className="card log-filters" onSubmit={e => { e.preventDefault(); setWhoApplied(who); setPage(0) }} aria-label="סינון היומן">
          <div className="log-filter-grid">
            <div>
              <label htmlFor="log-type">סוג</label>
              <select className="u-select" id="log-type" value={type} onChange={e => { setType(e.target.value); setPage(0) }}>
                <option value="">כל הסוגים</option>
                {eventTypes.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="log-who">מי עשתה</label>
              <div className="log-search">
                <input id="log-who" type="search" value={who} onChange={e => setWho(e.target.value)} placeholder="שם או מייל" />
                <button type="submit">חיפוש</button>
              </div>
            </div>
          </div>
          <div className="tabs" role="group" aria-label="תאריכים">
            {periods.map(p => (
              <button key={p.key} type="button" className={period === p.key ? '' : 'secondary'} aria-pressed={period === p.key} onClick={() => { setPeriod(p.key); setPage(0) }}>
                {p.label}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <div className="two">
              <div>
                <label htmlFor="log-from">מתאריך</label>
                <input id="log-from" type="date" value={from} onChange={e => { setFrom(e.target.value); setPage(0) }} />
              </div>
              <div>
                <label htmlFor="log-to">עד תאריך</label>
                <input id="log-to" type="date" value={to} min={from || undefined} onChange={e => { setTo(e.target.value); setPage(0) }}
                  aria-invalid={rangeError ? true : undefined} aria-describedby={rangeError ? 'log-to-err' : undefined} />
                {rangeError && <p id="log-to-err" className="field-error">{rangeError}</p>}
              </div>
            </div>
          )}
          <button type="button" className="secondary" onClick={reset}>ניקוי הסינון</button>
        </form>

        {loading && <p role="status">טוענת את היומן…</p>}
        {loadError && (
          <div className="card error" role="alert">
            <p>{loadError}</p>
            {supabase && <button type="button" onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}
        {!loading && !loadError && (
          <p className="small" role="status">{total === 0 ? 'אין רשומות לסינון הזה.' : `מציג ${first}–${last} מתוך ${total} רשומות`}</p>
        )}

        <ul className="olist">
          {!loading && !loadError && rows.map(r => {
            const t = typeOf(r.event_type)
            const isOpen = open === r.id
            return (
              <li key={r.id} className="card order">
                <div className="d-head">
                  <div className="d-main">
                    <p className="log-line">
                      <span className="log-time" dir="ltr">{logTime(r.created_at)}</span>
                      <span className={`pill ${t.tone}`}>{t.label}</span>
                      <span className="log-who">{personOf(r)}</span>
                    </p>
                    <p className="d-meta">{what(r)}</p>
                  </div>
                  <button type="button" className="secondary" aria-expanded={isOpen} aria-controls={`log-${r.id}`} onClick={() => setOpen(isOpen ? null : r.id)}>
                    {isOpen ? 'סגירה' : 'פרטים'}
                  </button>
                </div>
                {isOpen && (
                  <div className="d-body" id={`log-${r.id}`}>
                    <pre dir="ltr" className="log-pre">{JSON.stringify(r.metadata, null, 2)}</pre>
                  </div>
                )}
              </li>
            )
          })}
        </ul>

        {total > PAGE && (
          <nav className="log-pages" aria-label="עמודים">
            <button type="button" className="secondary" disabled={page === 0 || loading} onClick={() => setPage(p => p - 1)}>הקודם</button>
            <span>עמוד {page + 1} מתוך {pages}</span>
            <button type="button" className="secondary" disabled={page + 1 >= pages || loading} onClick={() => setPage(p => p + 1)}>הבא</button>
          </nav>
        )}
      </main>
    </AdminLayout>
  )
}
