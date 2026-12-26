import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import AdminLayout from './AdminHeader';
import { CustomerHeader, Footer } from './CustomerHeader';
import { supabase, configError } from './supabase';
import { LOGIN_PENDING } from './useSession';
import { logError } from './lib/error-logging/log-error';
// מסך הכניסה: כניסה עם גוגל בלבד, לפי התכנון. מופיע ב־#/login, ובכל מסך שדורש כניסה כשאין סשן.
// גוגל חוזרת תמיד לדף הבית (כתובת קבועה בקוד). את המסך שממנו נכנסו שומרים ב־sessionStorage,
// ו־App מחזיר אליו אחרי הכניסה (returnAfterLogin). גוגל מציגה תמיד את רשימת החשבונות.
const RETURN_KEY = 'bistory-return';
export function returnAfterLogin() {
    const h = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return h && /^#\/[a-z0-9/-]*$/.test(h) && h !== '#/login' ? h : null;
}
function GoogleMark() {
    return (_jsxs("svg", { "aria-hidden": "true", width: "20", height: "20", viewBox: "0 0 48 48", className: "g-mark", children: [_jsx("path", { fill: "#EA4335", d: "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" }), _jsx("path", { fill: "#4285F4", d: "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" }), _jsx("path", { fill: "#FBBC05", d: "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" }), _jsx("path", { fill: "#34A853", d: "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" })] }));
}
export default function LoginScreen({ hash = '#/login' }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(configError);
    const signIn = async () => {
        if (!supabase)
            return;
        setBusy(true);
        setError(null);
        if (hash !== '#/login')
            sessionStorage.setItem(RETURN_KEY, hash);
        // סימן בלשונית: הכניסה נרשמת ביומן הפעולות פעם אחת, כשהמערכת חוזרת מגוגל ובודקת את התפקיד
        try {
            sessionStorage.setItem(LOGIN_PENDING, '1');
        }
        catch { /* דפדפן שחוסם שמירה: הכניסה פשוט לא תירשם */ }
        const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } },
        });
        if (error) {
            void logError({ source: 'login_screen', error });
            setBusy(false);
            setError('הכניסה לא הצליחה. נסי שוב בעוד רגע.');
        }
    };
    const body = (_jsxs("main", { id: "main-content", tabIndex: -1, className: "login-screen", children: [_jsx("h1", { children: "\u05DB\u05E0\u05D9\u05E1\u05D4" }), _jsx("p", { children: hash === '#/login' ? 'נכנסים עם חשבון Google, כדי לשלוח הזמנה ולראות את ההזמנות שלך.' : 'המסך הזה פתוח רק אחרי כניסה. נכנסים עם חשבון Google.' }), _jsxs("button", { type: "button", className: "google-btn", onClick: signIn, disabled: busy || !supabase, "aria-busy": busy, children: [_jsx(GoogleMark, {}), busy ? 'עוברים לגוגל…' : 'כניסה עם Google'] }), error && _jsx("p", { role: "alert", className: "login-error", children: error })] }));
    if (hash.startsWith('#/admin'))
        return _jsx(AdminLayout, { current: hash, children: body });
    return (_jsxs(_Fragment, { children: [_jsx(CustomerHeader, { current: "#/login" }), body, _jsx(Footer, {})] }));
}
