import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import HomeScreen from './HomeScreen';
import BuildScreen from './BuildScreen';
import CheckoutScreen from './CheckoutScreen';
import OrderConfirmed from './OrderConfirmed';
import CardScreen from './CardScreen';
import MyOrders from './MyOrders';
import CollectionScreen from './CollectionScreen';
import ComingSoon from './ComingSoon';
import OrdersScreen from './OrdersScreen';
import WorkDayScreen from './WorkDayScreen';
import UsersScreen from './UsersScreen';
import NoAccess from './NoAccess';
import AccessibilityStatement from './AccessibilityStatement';
import { findScreen, needsLogin } from './screens';
import LoginScreen, { returnAfterLogin } from './LoginScreen';
import { loadRole, useRole, useSession } from './useSession';
import ChefOnly from './ChefOnly';
import { findPublicPage } from './public-pages';
import CookieNotice from './components/CookieNotice';
import ActivityLogScreen from './ActivityLogScreen';
import ErrorLogScreen from './ErrorLogScreen';
import AdminLayout from './AdminHeader';
import { CustomerHeader, Footer } from './CustomerHeader';
import { ErrorBoundary } from './lib/error-logging/error-boundary';
import { installGlobalErrorHandlers } from './lib/error-logging/install-global-handlers';
// ניתוב פשוט לפי הכתובת (#/...), בלי ספרייה נוספת. רשימת המסכים: screens.ts
export const routes = {
    home: '#/',
    catalog: '#/admin/catalog',
    orders: '#/admin/orders',
    work: '#/admin/work',
    users: '#/admin/users',
    logs: '#/admin/logs',
    errors: '#/admin/errors',
    accessibility: '#/accessibility',
    login: '#/login',
    build: '#/build',
    checkout: '#/checkout',
    confirmed: '#/order-confirmed',
    myOrders: '#/my-orders',
};
const current = () => (window.location.hash && window.location.hash !== '#' ? window.location.hash : routes.home);
// הדפים הציבוריים (/about, /privacy, /terms) מהרשימה ב־public-pages.tsx, ברמה העליונה: לפני כל בדיקת כניסה
// ומחוץ לתפריטים של המערכת, כדי שייפתחו ישר מהכתובת גם אחרי שתתווסף כניסה עם גוגל.
// השם בלשונית והתיאור שלהם מגיעים מהקובץ המוכן מראש (scripts/prerender.mjs).
const openPage = () => findPublicPage(window.location.pathname)?.element ?? null;
export default function App() {
    // יומן השגיאות: שגיאות שאף מסך לא תפס (הסקיל logs-and-errors)
    useEffect(() => { installGlobalErrorHandlers(); }, []);
    return (_jsxs(_Fragment, { children: [_jsx("a", { className: "skip-link", href: "#main-content", onClick: e => {
                    e.preventDefault();
                    const main = document.getElementById('main-content');
                    main?.focus({ preventScroll: true });
                    main?.scrollIntoView();
                }, children: "\u05D3\u05D9\u05DC\u05D5\u05D2 \u05DC\u05EA\u05D5\u05DB\u05DF" }), openPage() ?? _jsx(Screens, {}), _jsx(CookieNotice, {})] }));
}
function Screens() {
    const [hash, setHash] = useState(current);
    useEffect(() => {
        const on = () => {
            setHash(current());
            window.scrollTo(0, 0);
            // אחרי מעבר מסך, הפוקוס עובר לתוכן החדש (קוראי מסך יודעים שהמסך התחלף)
            window.setTimeout(() => document.getElementById('main-content')?.focus({ preventScroll: true }), 0);
        };
        window.addEventListener('hashchange', on);
        return () => window.removeEventListener('hashchange', on);
    }, []);
    const { loading, session } = useSession();
    const role = useRole();
    // אחרי הכניסה: חוזרים למסך שממנו נכנסו. ממסך הכניסה עצמו: לדף הבית
    useEffect(() => {
        if (!session)
            return;
        const back = returnAfterLogin();
        if (back)
            window.location.hash = back;
        else if (hash === routes.login)
            window.location.hash = routes.home;
    }, [session, hash]);
    useEffect(() => {
        const title = hash === routes.home ? 'כל ביס אגדה' : hash.startsWith('#/card') ? 'כרטיס ברכה' : hash === routes.accessibility ? 'הצהרת נגישות' : findScreen(hash)?.label ?? 'כל ביס אגדה';
        document.title = `BISTORY — ${title}`;
    }, [hash]);
    // עד שהבדיקה הראשונה של הכניסה מסתיימת, מסך שדורש כניסה מראה טעינה, ולא את מסך הכניסה
    if (needsLogin(hash) || hash === routes.login) {
        if (loading)
            return _jsx("main", { id: "main-content", tabIndex: -1, className: "soon", "aria-busy": "true", children: _jsx("p", { children: "\u05D8\u05D5\u05E2\u05DF\u2026" }) });
        if (!session)
            return _jsx(LoginScreen, { hash: hash });
    }
    // מי שהורדה לה הגישה (מסך "משתמשות"): "אין לך גישה" בכל מסך פנימי
    if (session && role.role === 'blocked' && hash !== routes.accessibility && !hash.startsWith('#/card'))
        return _jsx(NoAccess, {});
    // מסכי הניהול: רק לקונדיטורית, לפי התפקיד מהמסד
    if (hash.startsWith('#/admin')) {
        if (role.loading)
            return _jsx("main", { id: "main-content", tabIndex: -1, className: "soon", "aria-busy": "true", children: _jsx("p", { children: "\u05D8\u05D5\u05E2\u05DF\u2026" }) });
        if (role.error) {
            return (_jsxs("main", { id: "main-content", tabIndex: -1, className: "soon", children: [_jsx("p", { role: "alert", children: "\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05D0\u05EA \u05D4\u05D4\u05E8\u05E9\u05D0\u05D4. \u05D1\u05D3\u05E7\u05D9 \u05D0\u05EA \u05D4\u05D7\u05D9\u05D1\u05D5\u05E8 \u05DC\u05D0\u05D9\u05E0\u05D8\u05E8\u05E0\u05D8." }), _jsx("button", { type: "button", className: "btn", onClick: () => void loadRole(session?.user.id ?? null), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] }));
        }
        if (!role.isChef)
            return _jsx(ChefOnly, {});
    }
    // רשת ביטחון: מסך שנתקע מוחלף בהודעה, עם אותו פס עליון ותפריט. key לפי הכתובת: מעבר מסך מחזיר מסך רגיל
    const frame = (content) => hash.startsWith('#/admin')
        ? _jsx(AdminLayout, { current: hash, children: content })
        : _jsxs(_Fragment, { children: [_jsx(CustomerHeader, { current: hash }), content, _jsx(Footer, {})] });
    return _jsx(ErrorBoundary, { source: "app_shell", frame: frame, children: screen(hash) }, hash);
}
function screen(hash) {
    // כרטיס ברכה מקישור: פתוח בלי כניסה
    if (hash === '#/card' || hash.startsWith('#/card/'))
        return _jsx(CardScreen, { hash: hash });
    if (hash === routes.build)
        return _jsx(BuildScreen, {});
    if (hash === routes.checkout)
        return _jsx(CheckoutScreen, {});
    if (hash === routes.confirmed)
        return _jsx(OrderConfirmed, {});
    if (hash === routes.myOrders)
        return _jsx(MyOrders, {});
    if (hash === routes.catalog)
        return _jsx(CollectionScreen, {});
    if (hash === routes.orders)
        return _jsx(OrdersScreen, {});
    if (hash === routes.work)
        return _jsx(WorkDayScreen, {});
    if (hash === routes.users)
        return _jsx(UsersScreen, {});
    if (hash === routes.logs)
        return _jsx(ActivityLogScreen, {});
    if (hash === routes.errors)
        return _jsx(ErrorLogScreen, {});
    if (hash === routes.accessibility)
        return _jsx(AccessibilityStatement, {});
    const s = findScreen(hash);
    if (s && !s.built)
        return _jsx(ComingSoon, { hash: hash });
    return _jsx(HomeScreen, {});
}
