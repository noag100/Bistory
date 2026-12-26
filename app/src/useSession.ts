import { useSyncExternalStore } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { logEvent } from './lib/log-event'
import { setErrorLogUser } from './lib/error-logging/log-error'

/** סימן בלשונית שנשמר לפני המעבר לגוגל, כדי שהכניסה תירשם ביומן פעם אחת ולא בכל רענון */
export const LOGIN_PENDING = 'bistory-login-pending'
const roleWords: Record<string, string> = { pastry_chef: 'קונדיטורית', customer: 'לקוחה', blocked: 'גישה הורדה' }

// מי מחוברת, במקום אחד לכל המסכים הפנימיים (הסקיל google-login).
// בדיקה ראשונה בטעינה (getSession), ואחר כך כל שינוי (onAuthStateChange). הדפים הציבוריים לא משתמשים בזה.
type State = { loading: boolean; session: Session | null }

let state: State = { loading: !!supabase, session: null }
const listeners = new Set<() => void>()
const set = (next: State) => { state = next; listeners.forEach(l => l()) }

let started = false
function start() {
  if (started || !supabase) return
  started = true
  supabase.auth.getSession().then(({ data }) => set({ loading: false, session: data.session }))
  supabase.auth.onAuthStateChange((_event, session) => set({ loading: false, session }))
}

function subscribe(listener: () => void) {
  start()
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useSession(): State {
  return useSyncExternalStore(subscribe, () => state, () => state)
}

// התפקיד של מי שמחוברת (הסקיל permissions): 'pastry_chef' לקונדיטורית, 'customer' לכל חשבון אחר.
// בא מהמסד (my_role), ונקשר למזהה המשתמשת ולא לאובייקט הסשן, שמשתנה בכל רענון של הכניסה.
// מה שמגן על המידע הם הכללים במסד. המסכים רק הולכים אחריהם.
type RoleState = { userId: string | null; role: string | null; loading: boolean; error: boolean }
let roleState: RoleState = { userId: null, role: null, loading: false, error: false }
const roleListeners = new Set<() => void>()
const setRole = (next: RoleState) => { roleState = next; roleListeners.forEach(l => l()) }

export async function loadRole(userId: string | null) {
  if (!supabase || !userId) { setErrorLogUser(null); setRole({ userId: null, role: null, loading: false, error: false }); return }
  setRole({ userId, role: null, loading: true, error: false })
  const { data, error } = await supabase.rpc('my_role')
  if (roleState.userId !== userId) return
  const role = error ? null : (data as string | null)
  setRole({ userId, role, loading: false, error: !!error })
  // יומן השגיאות: מי מחוברת, במילים של התפקיד (בלי שם ובלי מייל)
  setErrorLogUser({ id: userId, name: role ? roleWords[role] ?? role : null })
  // יומן הפעולות: כניסה, פעם אחת לכל כניסה (רק אחרי לחיצה על "כניסה עם Google" בלשונית הזו)
  let pending = false
  try { pending = sessionStorage.getItem(LOGIN_PENDING) === '1' } catch { /* דפדפן שחוסם שמירה */ }
  if (pending && role) {
    try { sessionStorage.removeItem(LOGIN_PENDING) } catch { /* דפדפן שחוסם שמירה */ }
    if (role === 'blocked') void logEvent('permission_denied', { what: 'ניסיון כניסה עם חשבון שהגישה שלו הורדה' })
    else void logEvent('user_login', { what: `כניסה למערכת (${roleWords[role] ?? role})` })
  }
}

function subscribeRole(listener: () => void) {
  roleListeners.add(listener)
  return () => { roleListeners.delete(listener) }
}

/** התפקיד של מי שמחוברת. נטען פעם אחת לכל משתמשת. */
export function useRole(): RoleState & { isChef: boolean } {
  const { session } = useSession()
  const st = useSyncExternalStore(subscribeRole, () => roleState, () => roleState)
  const userId = session?.user.id ?? null
  if (userId !== st.userId && !(userId === null && st.userId === null)) {
    queueMicrotask(() => { if (roleState.userId !== userId) void loadRole(userId) })
    return { userId, role: null, loading: !!userId, error: false, isChef: false }
  }
  return { ...st, isChef: st.role === 'pastry_chef' }
}

/** השם של מי שמחוברת: השם מגוגל, ואם אין, המייל */
export function userName(session: Session) {
  return (session.user.user_metadata?.full_name as string | undefined) || session.user.email || ''
}

/** יציאה. נכשלה, למשל בלי אינטרנט? יציאה מקומית, כדי שתמיד תעבוד בדפדפן הזה. אחר כך מסך הכניסה. */
export async function signOut() {
  if (!supabase) return
  // נרשם לפני היציאה עצמה, כדי שהשורה תירשם בשם מי שיצאה
  if (state.session) await logEvent('user_logout', { what: 'יציאה מהמערכת' })
  setErrorLogUser(null)
  const { error } = await supabase.auth.signOut()
  if (error) await supabase.auth.signOut({ scope: 'local' })
  window.location.hash = '#/login'
}
