import { useCallback, useEffect, useState } from 'react'
import { configError, supabase } from './supabase'
import AdminLayout from './AdminHeader'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logError } from './lib/error-logging/log-error'
import { logEvent } from './lib/log-event'
import { loadRole, useSession } from './useSession'
import { cleanEmail, isValid, validateUser } from './lib/validation'
import { focusFirstInvalid, useFieldErrors } from './lib/use-field-errors'

// מסך "משתמשות" (הסקיל permissions): רק לקונדיטורית. מוסיפה לפי מייל עם סוג, מורידה גישה ומחזירה. בלי מחיקה.
// מה שמגן על הרשימה הם הכללים במסד (allowed_users): לקוחה לא רואה ולא משנה אותה, גם בלי המסך.
type Role = 'pastry_chef' | 'customer'
type User = { id: number; email: string; full_name: string | null; role: Role; is_active: boolean; created_at: string }

const roleLabel: Record<Role, string> = { pastry_chef: 'קונדיטורית', customer: 'לקוחה' }
const roles: Role[] = ['customer', 'pastry_chef']
const COLS = 'id,email,full_name,role,is_active,created_at'

/** הקישור שהיא שולחת בעצמה: קונדיטורית נכנסת ישר לניהול, לקוחה לדף הבית */
const inviteLink = (role: Role) => `${window.location.origin}/${role === 'pastry_chef' ? '#/admin/orders' : ''}`

/** הודעה בעברית לשגיאה מהמסד */
function dbError(error: { code?: string; message?: string } | null | undefined, op: string) {
  if (!error) return 'לא נשמר. ייתכן שאין לך הרשאה לפעולה הזו.'
  const known = error.message?.includes('last_owner') ? 'צריך להישאר לפחות קונדיטורית פעילה אחת.'
    : error.code === '23505' ? 'המייל הזה כבר ברשימה.'
    : error.code === '42501' ? 'אין לך הרשאה לפעולה הזו.'
    : null
  if (!known) return `לא נשמר. ${friendlyErrorText(error, { source: 'users_screen', action: 'other', context: { op } })}`
  // הודעה ברורה שכבר יש: נשארת, והשגיאה עצמה נרשמת ביומן כאזהרה
  void logError({ source: 'users_screen', level: 'warning', error, context: { op } })
  return known
}

/** איך משתמשת נקראת ביומן הפעולות: השם, ואם אין, המספר שלה ברשימה (בלי המייל) */
const who = (u: { id: number; full_name: string | null }) => u.full_name || `משתמשת #${u.id}`

export default function UsersScreen() {
  const { session } = useSession()
  const myEmail = (session?.user.email ?? '').toLowerCase()
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(configError)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setLoadError(null)
    const { data, error } = await supabase.from('allowed_users').select(COLS).order('id')
    if (error) setLoadError(friendlyErrorText(error, { source: 'users_screen', action: 'load', what: 'את רשימת המשתמשות' }))
    else setUsers((data ?? []) as User[])
    setLoading(false)
  }, [])
  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])

  // הוספה
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('customer')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  const [invite, setInvite] = useState<User | null>(null)
  const [copied, setCopied] = useState(false)

  const clean = cleanEmail(email)
  const errs = validateUser({ email, name }, users.map(u => u.email))
  const { show, leave, showAll, reset } = useFieldErrors(errs)
  const existing = users.find(u => u.email === clean)
  // מייל שכבר ברשימה: אומרים מיד, עם הצעה להחזיר גישה
  const emailErr = existing ? errs.email : show('email')

  const add = async () => {
    showAll()
    setAddError('')
    if (!isValid(errs)) { focusFirstInvalid(document.getElementById('add-user')); return }
    if (!supabase) return
    setAdding(true)
    const { data, error } = await supabase.from('allowed_users')
      .insert({ email: clean, full_name: name.trim() || null, role }).select(COLS).single()
    setAdding(false)
    if (error || !data) { setAddError(dbError(error, 'add')); return }
    const u = data as User
    void logEvent('admin_action', { table: 'allowed_users', record_id: u.id, what: `נוספה משתמשת: ${who(u)}, ${roleLabel[u.role]}` })
    setUsers(list => [...list, u])
    setEmail(''); setName(''); setRole('customer'); reset()
    setInvite(u); setCopied(false)
    window.setTimeout(() => document.getElementById('invite-box')?.focus(), 0)
  }

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      // בלי הרשאה להעתקה: מסמנים את הקישור, והיא מעתיקה ב־Ctrl+C
      const el = document.getElementById('invite-link') as HTMLInputElement | null
      el?.focus(); el?.select()
    }
  }

  // שינוי בשורה: סוג, הורדת גישה והחזרה
  const [roleDraft, setRoleDraft] = useState<Record<number, Role>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const [confirmOff, setConfirmOff] = useState<number | null>(null)
  const [msg, setMsg] = useState<Record<number, { ok: boolean; text: string }>>({})

  const change = async (u: User, patch: Partial<Pick<User, 'role' | 'is_active'>>, okText: string) => {
    if (!supabase) return
    setBusy(u.id)
    setMsg(m => ({ ...m, [u.id]: { ok: true, text: '' } }))
    const { data, error } = await supabase.from('allowed_users').update(patch).eq('id', u.id).select(COLS)
    setBusy(null)
    const row = (data ?? [])[0] as User | undefined
    // שינוי שהכללים מסתירים לא מחזיר שגיאה, אלא אפס שורות
    if (error || !row) { setMsg(m => ({ ...m, [u.id]: { ok: false, text: dbError(error, 'change') } })); return }
    void logEvent('admin_action', {
      table: 'allowed_users', record_id: row.id, fields: Object.keys(patch),
      what: patch.is_active === false ? `הגישה הורדה: ${who(row)}` : patch.is_active ? `הגישה הוחזרה: ${who(row)}` : `הסוג עודכן: ${who(row)}, ${roleLabel[row.role]}`,
    })
    setUsers(list => list.map(x => (x.id === row.id ? row : x)))
    setRoleDraft(d => { const n = { ...d }; delete n[row.id]; return n })
    setConfirmOff(null)
    setMsg(m => ({ ...m, [u.id]: { ok: true, text: okText } }))
    // שינוי שלה עצמה: בודקים שוב את התפקיד שלה
    if (row.email === myEmail) void loadRole(session?.user.id ?? null)
  }

  const active = users.filter(u => u.is_active).length

  return (
    <AdminLayout current="#/admin/users">
      <main id="main-content" tabIndex={-1}>
        <h1>משתמשות</h1>
        <p className="notice" role="note">
          המסך פתוח רק לקונדיטורית. לקוחה שלא ברשימה נכנסת כרגיל עם Google. כאן מזמינים, קובעים סוג, ומורידים גישה.
        </p>
        <p className="small">
          קונדיטורית רואה את כל מסכי הניהול. לקוחה שהורדה לה הגישה רואה "אין לך גישה למערכת הזו".
          השינוי פועל מהפעם הבאה שהיא פונה למערכת. משתמשות לא נמחקות: מורידים גישה, ואפשר להחזיר.
        </p>

        <section id="add-user" className="card add-card" aria-labelledby="add-user-title">
          <h2 id="add-user-title">הוספת משתמשת</h2>
          <label htmlFor="u-email">מייל<span aria-hidden="true"> *</span></label>
          <input
            id="u-email" type="email" dir="ltr" autoComplete="off" value={email} required
            aria-invalid={emailErr ? true : undefined}
            onBlur={() => leave('email')}
            aria-describedby="u-email-err"
            onChange={e => { setEmail(e.target.value); setAddError('') }}
          />
          <p id="u-email-err" className="field-error" aria-live="polite">
            {emailErr}
            {existing && !existing.is_active && ' הגישה שלה הורדה. '}
            {existing && !existing.is_active && (
              <button type="button" className="link-btn" disabled={busy === existing.id}
                onClick={() => void change(existing, { is_active: true }, 'הגישה הוחזרה.')}>
                להחזיר לה גישה
              </button>
            )}
          </p>
          <div className="two">
            <div>
              <label htmlFor="u-name">שם (לא חובה)</label>
              <input id="u-name" type="text" value={name} onChange={e => setName(e.target.value)} onBlur={() => leave('name')}
                aria-invalid={show('name') ? true : undefined} aria-describedby={show('name') ? 'u-name-err' : undefined} />
              {show('name') && <p id="u-name-err" className="field-error">{show('name')}</p>}
            </div>
            <div>
              <label htmlFor="u-role">סוג</label>
              <select id="u-role" className="u-select" value={role} onChange={e => setRole(e.target.value as Role)}>
                {roles.map(r => <option key={r} value={r}>{roleLabel[r]}</option>)}
              </select>
            </div>
          </div>
          <div className="actions">
            <button type="button" onClick={() => void add()} disabled={adding}>{adding ? 'מוסיפה…' : 'הוספה'}</button>
          </div>
          {addError && <p className="field-error" role="alert">{addError}</p>}
        </section>

        {invite && (
          <section id="invite-box" tabIndex={-1} className="card add-card notice-ok" aria-labelledby="invite-title">
            <h2 id="invite-title">נוספה: <bdi dir="ltr">{invite.email}</bdi></h2>
            <p>שלחי לה את הקישור למערכת. היא נכנסת עם חשבון Google של המייל הזה.</p>
            <label htmlFor="invite-link">הקישור למערכת</label>
            <div className="row">
              <input id="invite-link" type="text" dir="ltr" readOnly value={inviteLink(invite.role)} onFocus={e => e.target.select()} />
              <button type="button" onClick={() => void copy(inviteLink(invite.role))}>העתקה</button>
            </div>
            <p className="small" role="status">{copied ? 'הקישור הועתק.' : ''}</p>
            <p className="small">כשנחבר שירות מיילים, ההזמנה תצא במייל.</p>
            <button type="button" className="secondary" onClick={() => setInvite(null)}>סגירה</button>
          </section>
        )}

        <h2>ברשימה ({users.length}) · פעילות: {active}</h2>
        {loading && <p role="status">טוענת את הרשימה מהמסד…</p>}
        {loadError && (
          <div className="card error" role="alert">
            <p>{loadError}</p>
            {supabase && <button onClick={() => void load()}>לנסות שוב</button>}
          </div>
        )}
        {!loading && !loadError && users.length === 0 && <p className="card">אין עדיין משתמשות ברשימה.</p>}

        <ul className="olist">
          {users.map(u => {
            const draft = roleDraft[u.id] ?? u.role
            const m = msg[u.id]
            const me = u.email === myEmail
            return (
              <li key={u.id} className={`card order${u.is_active ? '' : ' hidden-item'}`}>
                <div className="d-head">
                  <div className="d-main">
                    <h3 className="u-title">
                      <bdi dir="ltr">{u.email}</bdi>
                      {me && <span className="small"> (את)</span>}
                    </h3>
                    <p className="d-meta">
                      {u.full_name && <>{u.full_name}<span aria-hidden="true"> · </span></>}
                      {roleLabel[u.role]}
                      <span aria-hidden="true"> · </span>
                      <span className={`pill${u.is_active ? ' paid' : ' sold'}`}>{u.is_active ? 'פעילה' : 'הגישה הורדה'}</span>
                    </p>
                  </div>
                </div>

                <label htmlFor={`role-${u.id}`}>סוג</label>
                <div className="row">
                  <select id={`role-${u.id}`} value={draft} onChange={e => setRoleDraft(d => ({ ...d, [u.id]: e.target.value as Role }))}>
                    {roles.map(r => <option key={r} value={r}>{roleLabel[r]}</option>)}
                  </select>
                  <button
                    disabled={busy === u.id || draft === u.role}
                    onClick={() => void change(u, { role: draft }, `הסוג עודכן: ${roleLabel[draft]}.`)}
                  >
                    {busy === u.id ? 'שומרת…' : 'עדכון סוג'}
                  </button>
                </div>

                <div className="actions">
                  {u.is_active ? (
                    confirmOff !== u.id && (
                      <button className="secondary danger" data-off={u.id} disabled={busy === u.id}
                        onClick={() => { setConfirmOff(u.id); window.setTimeout(() => document.querySelector<HTMLElement>(`[data-confirm-off="${u.id}"]`)?.focus(), 0) }}>
                        הורדת גישה
                      </button>
                    )
                  ) : (
                    <button className="secondary" disabled={busy === u.id}
                      onClick={() => void change(u, { is_active: true }, 'הגישה הוחזרה.')}>
                      {busy === u.id ? 'שומרת…' : 'החזרת גישה'}
                    </button>
                  )}
                </div>

                {confirmOff === u.id && (
                  <div className="warn-box confirm" role="alertdialog" aria-labelledby={`off-${u.id}`}>
                    <p id={`off-${u.id}`}>
                      <strong>להוריד את הגישה של <bdi dir="ltr">{u.email}</bdi>?</strong>{' '}
                      {me
                        ? 'זה החשבון שלך: מיד אחרי זה לא תוכלי להיכנס לניהול.'
                        : u.role === 'pastry_chef' ? 'היא לא תוכל להיכנס לניהול.' : 'היא תראה "אין לך גישה למערכת הזו".'}{' '}
                      אפשר להחזיר אחר כך.
                    </p>
                    <div className="actions">
                      <button className="danger-solid" data-confirm-off={u.id} disabled={busy === u.id}
                        onClick={() => void change(u, { is_active: false }, 'הגישה הורדה.')}>
                        {busy === u.id ? 'שומרת…' : 'כן, להוריד'}
                      </button>
                      <button className="secondary" onClick={() => { setConfirmOff(null); window.setTimeout(() => document.querySelector<HTMLElement>(`[data-off="${u.id}"]`)?.focus(), 0) }}>חזרה</button>
                    </div>
                  </div>
                )}
                <p className="save-status" role="status">
                  {m?.text && <span className={m.ok ? '' : 'field-error'}>{m.text}</span>}
                </p>
              </li>
            )
          })}
        </ul>
      </main>
    </AdminLayout>
  )
}
