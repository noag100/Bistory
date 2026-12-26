import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { CustomerHeader, Footer } from './CustomerHeader';
import { Steps } from './ComingSoon';
import { money } from './BuildScreen';
import { loadLastOrder } from './boxDraft';
// אישור הזמנה (#/order-confirmed): רגע הסיום מהתכנון, "הסיפור שלך נשמר" עם חותמת, מספר ההזמנה, ומתחת הנחיות התשלום.
// התשלום רק במזומן, באיסוף (החלטת המשתמשת, 22.12.2026). הפרטים באים מהשליחה (sessionStorage).
// הקישור לכרטיס הברכה קבוע, ואפשר להעתיק אותו שוב מ"ההזמנות שלי".
const dayFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' });
export const cardLink = (token) => `${window.location.origin}/#/card/${token}`;
export default function OrderConfirmed() {
    const [order] = useState(loadLastOrder);
    const [copied, setCopied] = useState(null);
    const linkRef = useRef(null);
    useEffect(() => {
        if (!copied)
            return;
        const t = window.setTimeout(() => setCopied(null), 4000);
        return () => window.clearTimeout(t);
    }, [copied]);
    const copy = async () => {
        if (!order?.greetingToken)
            return;
        try {
            await navigator.clipboard.writeText(cardLink(order.greetingToken));
            setCopied('ok');
        }
        catch {
            // בלי הרשאה להעתקה: מסמנים את הקישור, ואפשר להעתיק ידנית
            linkRef.current?.select();
            setCopied('fail');
        }
    };
    return (_jsxs(_Fragment, { children: [_jsx(CustomerHeader, { current: "#/order-confirmed" }), _jsxs("main", { id: "main-content", tabIndex: -1, className: "build confirmed", children: [_jsx(Steps, { hash: "#/order-confirmed" }), !order ? (_jsxs(_Fragment, { children: [_jsx("h1", { children: "\u05D0\u05D9\u05E9\u05D5\u05E8 \u05D4\u05D6\u05DE\u05E0\u05D4" }), _jsxs("div", { className: "card", children: [_jsx("p", { children: "\u05DC\u05D0 \u05DE\u05E6\u05D0\u05E0\u05D5 \u05DB\u05D0\u05DF \u05D4\u05D6\u05DE\u05E0\u05D4 \u05E9\u05E0\u05E9\u05DC\u05D7\u05D4 \u05E2\u05DB\u05E9\u05D9\u05D5. \u05DB\u05DC \u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E9\u05DC\u05DA \u05E0\u05DE\u05E6\u05D0\u05D5\u05EA \u05D1\"\u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E9\u05DC\u05D9\"." }), _jsx("a", { className: "btn", href: "#/my-orders", children: "\u05DC\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E9\u05DC\u05D9" })] })] })) : (_jsxs("div", { className: "ok-wrap", children: [_jsxs("div", { className: "ok-stamp", "aria-hidden": "true", children: [_jsx("span", { className: "ok-stars", children: "\u2605 \u2605 \u2605" }), _jsx("span", { className: "ok-stamp-text", children: "\u05E0\u05E9\u05DE\u05E8" })] }), _jsx("h1", { children: "\u05D4\u05E1\u05D9\u05E4\u05D5\u05E8 \u05E9\u05DC\u05DA \u05E0\u05E9\u05DE\u05E8" }), _jsxs("p", { className: "ok-num", children: ["\u05D4\u05D6\u05DE\u05E0\u05D4 \u05DE\u05E1\u05E4\u05E8 ", _jsx("bdi", { children: order.id })] }), _jsx("p", { className: "sub", children: "\u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D0\u05D5\u05E9\u05E8\u05D4, \u05D5\u05D4\u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD \u05E9\u05DE\u05D5\u05E8\u05D9\u05DD \u05D1\u05E9\u05D1\u05D9\u05DC\u05DA." }), _jsxs("dl", { className: "card ok-facts", children: [_jsxs("div", { children: [_jsx("dt", { children: "\u05D0\u05D9\u05E1\u05D5\u05E3" }), _jsxs("dd", { children: [dayFmt.format(new Date(order.pickupAt)), " \u00B7 ", timeFmt.format(new Date(order.pickupAt))] })] }), _jsxs("div", { children: [_jsx("dt", { children: "\u05DC\u05EA\u05E9\u05DC\u05D5\u05DD" }), _jsx("dd", { children: money(order.total) })] })] }), _jsxs("section", { className: "card ok-pay", "aria-labelledby": "ok-pay-title", children: [_jsx("h2", { id: "ok-pay-title", children: "\u05D0\u05D9\u05DA \u05DE\u05E9\u05DC\u05DE\u05D9\u05DD?" }), _jsx("p", { children: "\u05D1\u05DE\u05D6\u05D5\u05DE\u05DF, \u05D1\u05D0\u05D9\u05E1\u05D5\u05E3. \u05D0\u05D9\u05DF \u05EA\u05E9\u05DC\u05D5\u05DD \u05D1\u05D0\u05EA\u05E8." }), _jsxs("p", { className: "small", children: ["\u05DB\u05D3\u05D0\u05D9 \u05DC\u05D4\u05D1\u05D9\u05D0 \u05E1\u05DB\u05D5\u05DD \u05DE\u05D3\u05D5\u05D9\u05E7: ", money(order.total), "."] })] }), order.greetingToken && (_jsxs("section", { className: "card ok-card", "aria-labelledby": "ok-card-title", children: [_jsx("h2", { id: "ok-card-title", children: "\u05D4\u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D4\u05D1\u05E8\u05DB\u05D4" }), _jsx("p", { className: "small", children: "\u05E9\u05DC\u05D7\u05D9 \u05D0\u05D5\u05EA\u05D5 \u05DC\u05DE\u05D9 \u05E9\u05EA\u05E8\u05E6\u05D9. \u05D1\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D0\u05D9\u05DF \u05DE\u05D7\u05D9\u05E8, \u05D8\u05DC\u05E4\u05D5\u05DF \u05D0\u05D5 \u05E4\u05E8\u05D8\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05E2\u05EA\u05D9\u05E7 \u05D0\u05D5\u05EA\u05D5 \u05E9\u05D5\u05D1 \u05D1\u05DB\u05DC \u05D6\u05DE\u05DF \u05DE\"\u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E9\u05DC\u05D9\"." }), _jsx("label", { htmlFor: "ok-link", className: "sr-only", children: "\u05D4\u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D4\u05D1\u05E8\u05DB\u05D4" }), _jsxs("div", { className: "ok-link-row", children: [_jsx("input", { id: "ok-link", ref: linkRef, type: "text", dir: "ltr", readOnly: true, value: cardLink(order.greetingToken), onFocus: e => e.target.select() }), _jsx("button", { type: "button", onClick: () => void copy(), children: "\u05D4\u05E2\u05EA\u05E7\u05EA \u05D4\u05E7\u05D9\u05E9\u05D5\u05E8" })] }), _jsx("p", { className: "small", role: "status", "aria-live": "polite", children: copied === 'ok' ? 'הקישור הועתק.' : copied === 'fail' ? 'סימנו את הקישור. אפשר להעתיק אותו עם Ctrl+C.' : '' })] })), _jsx("p", { className: "small ok-note", children: "\u05D0\u05D7\u05E8\u05D9 \u05D4\u05E9\u05DC\u05D9\u05D7\u05D4 \u05D0\u05D9 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05D5 \u05DC\u05D1\u05D8\u05DC \u05D1\u05E2\u05E6\u05DE\u05DA. \u05E6\u05E8\u05D9\u05DA \u05E9\u05D9\u05E0\u05D5\u05D9? \u05E4\u05E0\u05D9 \u05DC\u05E7\u05D5\u05E0\u05D3\u05D9\u05D8\u05D5\u05E8\u05D9\u05EA." }), _jsxs("div", { className: "ok-actions", children: [_jsx("a", { className: "btn", href: "#/my-orders", children: "\u05DC\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E9\u05DC\u05D9" }), _jsx("a", { className: "btn secondary-btn", href: "#/", children: "\u05DC\u05D3\u05E3 \u05D4\u05D1\u05D9\u05EA" })] })] }))] }), _jsx(Footer, {})] }));
}
