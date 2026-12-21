import { useSyncExternalStore } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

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

/** השם של מי שמחוברת: השם מגוגל, ואם אין, המייל */
export function userName(session: Session) {
  return (session.user.user_metadata?.full_name as string | undefined) || session.user.email || ''
}

/** יציאה. נכשלה, למשל בלי אינטרנט? יציאה מקומית, כדי שתמיד תעבוד בדפדפן הזה. אחר כך מסך הכניסה. */
export async function signOut() {
  if (!supabase) return
  const { error } = await supabase.auth.signOut()
  if (error) await supabase.auth.signOut({ scope: 'local' })
  window.location.hash = '#/login'
}
