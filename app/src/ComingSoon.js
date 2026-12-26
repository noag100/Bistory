import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { CustomerHeader, Footer } from './CustomerHeader';
import AdminLayout from './AdminHeader';
import { findScreen, orderSteps } from './screens';
const notes = {
    '#/checkout': 'שלב בתוך ההזמנה: ברכה, פרטי קשר, מועד איסוף ושליחה. מגיעים אליו מהרכבת המארז.',
    '#/order-confirmed': 'שלב בתוך ההזמנה: מוצג אחרי השליחה, עם מספר ההזמנה והנחיות התשלום.',
};
export function Steps({ hash }) {
    return (_jsx("nav", { "aria-label": "\u05E9\u05DC\u05D1\u05D9 \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4", children: _jsx("ol", { className: "steps", children: orderSteps.map((h, i) => {
                const s = findScreen(h);
                return (_jsx("li", { className: h === hash ? 'current' : i > orderSteps.indexOf(hash) ? 'later' : '', children: i < orderSteps.indexOf(hash)
                        ? _jsxs("a", { href: h, children: [_jsx("span", { className: "step-num", "aria-hidden": "true", children: i + 1 }), s.label] })
                        : _jsxs("span", { className: "step-pill", "aria-current": h === hash ? 'step' : undefined, children: [_jsx("span", { className: "step-num", "aria-hidden": "true", children: i + 1 }), s.label] }) }, h));
            }) }) }));
}
export default function ComingSoon({ hash }) {
    const s = findScreen(hash);
    const admin = hash.startsWith('#/admin');
    const body = (_jsxs("main", { id: "main-content", tabIndex: -1, className: "soon", children: [orderSteps.includes(hash) && _jsx(Steps, { hash: hash }), _jsx("span", { className: "pill", children: "\u05D1\u05E7\u05E8\u05D5\u05D1" }), _jsx("h1", { children: s.label }), _jsx("p", { children: notes[hash] ?? 'המסך הזה עוד בבנייה.' }), _jsx("a", { className: "btn", href: admin ? '#/admin/catalog' : '#/', children: admin ? 'לניהול קולקציה' : 'חזרה לדף הבית' })] }));
    if (admin)
        return _jsx(AdminLayout, { current: hash, children: body });
    return (_jsxs(_Fragment, { children: [_jsx(CustomerHeader, { current: hash }), body, _jsx(Footer, {})] }));
}
