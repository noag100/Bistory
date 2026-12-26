import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { logEvent } from './lib/log-event';
import { setErrorLogUser } from './lib/error-logging/log-error';
/** סימן בלשונית שנשמר לפני המעבר לגוגל, כדי שהכניסה תירשם ביומן פעם אחת ולא בכל רענון */
export const LOGIN_PENDING = 'bistory-login-pending';
const roleWords = { pastry_chef: 'קונדיטורית', customer: 'לקוחה', blocked: 'גישה הורדה' };
let state = { loading: !!supabase, session: null };
const listeners = new Set();
const set = (next) => { state = next; listeners.forEach(l => l()); };
let started = false;
function start() {
    if (started || !supabase)
        return;
    started = true;
    supabase.auth.getSession().then(({ data }) => set({ loading: false, session: data.session }));
    supabase.auth.onAuthStateChange((_event, session) => set({ loading: false, session }));
}
function subscribe(listener) {
    start();
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
export function useSession() {
    return useSyncExternalStore(subscribe, () => state, () => state);
}
let roleState = { userId: null, role: null, loading: false, error: false };
const roleListeners = new Set();
const setRole = (next) => { roleState = next; roleListeners.forEach(l => l()); };
export async function loadRole(userId) {
    if (!supabase || !userId) {
        setErrorLogUser(null);
        setRole({ userId: null, role: null, loading: false, error: false });
        return;
    }
    setRole({ userId, role: null, loading: true, error: false });
    const { data, error } = await supabase.rpc('my_role');
    if (roleState.userId !== userId)
        return;
    const role = error ? null : data;
    setRole({ userId, role, loading: false, error: !!error });
    // יומן השגיאות: מי מחוברת, במילים של התפקיד (בלי שם ובלי מייל)
    setErrorLogUser({ id: userId, name: role ? roleWords[role] ?? role : null });
    // יומן הפעולות: כניסה, פעם אחת לכל כניסה (רק אחרי לחיצה על "כניסה עם Google" בלשונית הזו)
    let pending = false;
    try {
        pending = sessionStorage.getItem(LOGIN_PENDING) === '1';
    }
    catch { /* דפדפן שחוסם שמירה */ }
    if (pending && role) {
        try {
            sessionStorage.removeItem(LOGIN_PENDING);
        }
        catch { /* דפדפן שחוסם שמירה */ }
        if (role === 'blocked')
            void logEvent('permission_denied', { what: 'ניסיון כניסה עם חשבון שהגישה שלו הורדה' });
        else
            void logEvent('user_login', { what: `כניסה למערכת (${roleWords[role] ?? role})` });
    }
}
function subscribeRole(listener) {
    roleListeners.add(listener);
    return () => { roleListeners.delete(listener); };
}
/** התפקיד של מי שמחוברת. נטען פעם אחת לכל משתמשת. */
export function useRole() {
    const { session } = useSession();
    const st = useSyncExternalStore(subscribeRole, () => roleState, () => roleState);
    const userId = session?.user.id ?? null;
    if (userId !== st.userId && !(userId === null && st.userId === null)) {
        queueMicrotask(() => { if (roleState.userId !== userId)
            void loadRole(userId); });
        return { userId, role: null, loading: !!userId, error: false, isChef: false };
    }
    return { ...st, isChef: st.role === 'pastry_chef' };
}
/** השם של מי שמחוברת: השם מגוגל, ואם אין, המייל */
export function userName(session) {
    return session.user.user_metadata?.full_name || session.user.email || '';
}
/** יציאה. נכשלה, למשל בלי אינטרנט? יציאה מקומית, כדי שתמיד תעבוד בדפדפן הזה. אחר כך מסך הכניסה. */
export async function signOut() {
    if (!supabase)
        return;
    // נרשם לפני היציאה עצמה, כדי שהשורה תירשם בשם מי שיצאה
    if (state.session)
        await logEvent('user_logout', { what: 'יציאה מהמערכת' });
    setErrorLogUser(null);
    const { error } = await supabase.auth.signOut();
    if (error)
        await supabase.auth.signOut({ scope: 'local' });
    window.location.hash = '#/login';
}
