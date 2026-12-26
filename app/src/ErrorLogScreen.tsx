import { useCallback, useEffect, useState } from 'react'
import AdminLayout from './AdminHeader'
import { configError, supabase } from './supabase'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logEvent } from './lib/log-event'
import { validateDateRange } from './lib/validation'
import { cleanSearch, logTime, periodRange, periods, type Period } from './lib/log-format'

// יומן השגיאות (הסקיל logs-and-errors): מסך תחזוקה, לא בתפריט. נפתח רק בהקלדת #/admin/errors,
// ורק לקונדיטורית. נרשמות בו רק שגיאות מייצור, לא מהמחשב שעליו בונים.

type Row = {
  id: string; created_at: string; source: string; level: 'error' | 'warning'; error_message: string; error_type: string | null
  stack_trace: string | null; url: string | null; user_name_snapshot: string | null; user_agent: string | null; context: unknown
}

const PAGE = 50
const levelLabel = { error: 'שגיאה', warning: 'אזהרה' } as const

export default function ErrorLogScreen() {
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(configError)
  const [open, setOpen] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState<string | 'old' | null>(null)
  const [busy, setBusy] = useState(false)

  const [period, setPeriod] = useState<Period>('30')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [level, setLevel] = useState('')
  const [source, setSource] = useState('')
  const [text, setText] = useState('')
  const [applied, setApplied] = useState({ source: '', text: '' })
  const [page, setPage] = useState(0)

  const rangeError = period === 'custom' ? validateDateRange({ from, to }).to : undefined

  const load = useCallback(async () => {
    // טווח תאריכים הפוך: מציגים הודעה ליד השדה, ולא מחפשים
    if (!supabase || rangeError) return
    setLoading(true)
    setLoadError(null)
    let q = supabase.from('error_log').select('*', { count: 'exact' })
    const { gte, lt } = periodRange(period, from, to)
    if (gte) q = q.gte('created_at', gte)
    if (lt) q = q.lt('created_at', lt)
    if (level) q = q.eq('level', level)
    const src = cleanSearch(applied.source)
    if (src) q = q.ilike('source', `%${src}%`)
    const t = cleanSearch(applied.text)
    if (t) q = q.ilike('error_message', `%${t}%`)
    const { data, error, count } = await q.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
    if (error) setLoadError(friendlyErrorText(error, { source: 'error_log_screen', action: 'load', what: 'את יומן השגיאות' }))
    else { setRows((data ?? []) as Row[]); setTotal(count ?? 0) }
    setLoading(false)
  }, [period, from, to, level, applied, page, rangeError])
  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])

  const reset = () => { setPeriod('30'); setFrom(''); setTo(''); setLevel(''); setSource(''); setText(''); setApplied({ source: '', text: '' }); setPage(0) }

  const remove = async (r: Row) => {
    if (!supabase) return
    setBusy(true)
    const { data, error } = await supabase.from('error_log').delete().eq('id', r.id).select('id')
    setBusy(false)
    setConfirm(null)
    if (error || !data?.length) { setNotice(error ? `לא נמחק. ${friendlyErrorText(error, { source: 'error_log_screen', action: 'other', context: { op: 'delete' } })}` : 'לא נמחק. נסי שוב בעוד רגע.'); return }
    void logEvent('admin_action', { table: 'error_log', record_id: r.id, what: `נמחקה שורה מיומן השגיאות: ${r.source}` })
    setNotice('השורה נמחקה.')
    void load()
  }

  const removeOld = async () => {
    if (!supabase) return
    setBusy(true)
    const before = new Date(Date.now() - 30 * 86400_000).toISOString()
    const { data, error } = await supabase.from('error_log').delete().lt('created_at', before).select('id')
    setBusy(false)
    setConfirm(null)
    if (error) { setNotice(`לא נמחק. ${friendlyErrorText(error, { source: 'error_log_screen', action: 'other', context: { op: 'delete_old' } })}`); return }
    const n = data?.length ?? 0
    if (n > 0) void logEvent('admin_action', { table: 'error_log', what: `ניקוי יומן השגיאות: נמחקו ${n} שורות מלפני יותר מ־30 יום` })
    setNotice(n > 0 ? `נמחקו ${n} שורות ישנות.` : 'אין שורות מלפני יותר מ־30 יום.')
    setPage(0)
    void load()
  }

  const first = total === 0 ? 0 : page * PAGE + 1
  const last = Math.min(total, page * PAGE + PAGE)
  const pages = Math.max(1, Math.ceil(total / PAGE))

  return (
    <AdminLayout current="#/admin/errors">
      <main id="main-content" tabIndex={-1} className="logs">
        <h1>יומן שגיאות</h1>
        <p className="small">מה נכשל במערכת, איפה ומתי, גם כשאף אחת לא ראתה. נרשמות רק שגיאות מהאתר באוויר. המסך הזה לא בתפריט, בכוונה.</p>

        <form className="card log-filters" onSubmit={e => { e.preventDefault(); setApplied({ source, text }); setPage(0) }} aria-label="סינון היומן">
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
                <label htmlFor="err-from">מתאריך</label>
                <input id="err-from" type="date" value={from} onChange={e => { setFrom(e.target.value); setPage(0) }} />
              </div>
              <div>
                <label htmlFor="err-to">עד תאריך</label>
                <input id="err-to" type="date" value={to} min={from || undefined} onChange={e => { setTo(e.target.value); setPage(0) }}
                  aria-invalid={rangeError ? true : undefined} aria-describedby={rangeError ? 'err-to-err' : undefined} />
                {rangeError && <p id="err-to-err" className="field-error">{rangeError}</p>}
              </div>
            </div>
          )}
          <div className="log-filter-grid">
            <div>
              <label htmlFor="err-level">רמה</label>
              <select className="u-select" id="err-level" value={level} onChange={e => { setLevel(e.target.value); setPage(0) }}>
                <option value="">שגיאות ואזהרות</option>
                <option value="error">שגיאה</option>
                <option value="warning">אזהרה</option>
              </select>
            </div>
            <div>
              <label htmlFor="err-source">מקור</label>
              <input id="err-source" type="search" dir="ltr" value={source} onChange={e => setSource(e.target.value)} placeholder="window_error" />
            </div>
            <div>
              <label htmlFor="err-text">חיפוש בהודעה</label>
              <div className="log-search">
                <input id="err-text" type="search" value={text} onChange={e => setText(e.target.value)} />
                <button type="submit">חיפוש</button>
              </div>
            </div>
          </div>
          <div className="actions">
            <button type="button" className="secondary" onClick={reset}>ניקוי הסינון</button>
            {confirm === 'old' ? (
              <>
                <span>למחוק את כל השורות מלפני יותר מ־30 יום? בטוח?</span>
                <button type="button" onClick={() => void removeOld()} disabled={busy}>כן, למחוק</button>
                <button type="button" className="secondary" onClick={() => setConfirm(null)} disabled={busy}>ביטול</button>
              </>
            ) : (
              <button type="button" className="secondary" onClick={() => { setConfirm('old'); setNotice('') }}>ניקוי שורות ישנות</button>
            )}
          </div>
        </form>

        <div role="status" aria-live="polite">{notice && <p className="notice-ok">{notice}</p>}</div>
        {loading && <p role="status">טוענת את היומן…</p>}
        {loadError && (
          <div className="card error" role="alert">
            <p>{loadError}</p>
            {supabase && <button type="button" onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}
        {!loading && !loadError && (
          <p className="small">{total === 0 ? 'אין שגיאות לסינון הזה.' : `מציג ${first}–${last} מתוך ${total} רשומות`}</p>
        )}

        <ul className="olist">
          {!loading && !loadError && rows.map(r => {
            const isOpen = open === r.id
            return (
              <li key={r.id} className="card order">
                <div className="d-head">
                  <div className="d-main">
                    <p className="log-line">
                      <span className="log-time" dir="ltr">{logTime(r.created_at)}</span>
                      <span className={`pill ${r.level === 'error' ? 'ev-orange' : 'ev-gray'}`}>{levelLabel[r.level]}</span>
                      <bdi dir="ltr" className="log-who">{r.source}</bdi>
                    </p>
                    <p className="d-meta"><bdi>{r.error_message.length > 160 ? `${r.error_message.slice(0, 160)}…` : r.error_message}</bdi></p>
                  </div>
                  <button type="button" className="secondary" aria-expanded={isOpen} aria-controls={`err-${r.id}`} onClick={() => { setOpen(isOpen ? null : r.id); setConfirm(null) }}>
                    {isOpen ? 'סגירה' : 'פרטים'}
                  </button>
                </div>
                {isOpen && (
                  <div className="d-body" id={`err-${r.id}`}>
                    <p className="small">מי הייתה מחוברת: {r.user_name_snapshot ?? 'לא ידוע'}</p>
                    <pre dir="ltr" className="log-pre">{[
                      `url: ${r.url ?? '-'}`,
                      `type: ${r.error_type ?? '-'}`,
                      `browser: ${r.user_agent ?? '-'}`,
                      '',
                      r.error_message,
                      '',
                      r.stack_trace ?? '',
                      r.context ? `\ncontext: ${JSON.stringify(r.context, null, 2)}` : '',
                    ].join('\n')}</pre>
                    {confirm === r.id ? (
                      <p className="actions">
                        <span>למחוק את השורה? בטוח?</span>
                        <button type="button" onClick={() => void remove(r)} disabled={busy}>כן, למחוק</button>
                        <button type="button" className="secondary" onClick={() => setConfirm(null)} disabled={busy}>ביטול</button>
                      </p>
                    ) : (
                      <button type="button" className="secondary" onClick={() => { setConfirm(r.id); setNotice('') }}>מחיקת השורה</button>
                    )}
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
