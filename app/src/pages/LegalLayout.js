import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import AccessibilityMenu from '../components/AccessibilityMenu';
// מסגרת משותפת לדפים הפתוחים (/privacy, /terms): בלי התפריטים של המערכת, כמו דף האודות.
export const BUSINESS = 'BISTORY';
export const SYSTEM_NAME = 'BISTORY — כל ביס אגדה';
export const EMAIL = 'noa94744@gmail.com';
export const UPDATED = '22.12.2026';
/** מייל כקישור, בכיוון שמאל לימין בתוך טקסט עברי */
export function Email() {
    return _jsx("a", { href: `mailto:${EMAIL}`, children: _jsx("bdi", { dir: "ltr", children: EMAIL }) });
}
/** מקום שעוד צריך להשלים מול בעלת העסק */
export function Todo({ children }) {
    return _jsxs("span", { className: "todo", children: ["\u05DC\u05D4\u05E9\u05DC\u05DE\u05D4", children ? _jsxs(_Fragment, { children: [" (", children, ")"] }) : null] });
}
/** שם העסק באנגלית, בכיוון הנכון בתוך טקסט עברי */
export function Biz() {
    return _jsx("bdi", { dir: "ltr", children: BUSINESS });
}
export default function LegalLayout({ title, children }) {
    return (_jsxs("div", { className: "legal-page", children: [_jsxs("div", { className: "legal-top", children: [_jsx("a", { href: "/about", className: "legal-home", children: _jsx("img", { src: "/logo.png", alt: "BISTORY \u2014 \u05DB\u05DC \u05D1\u05D9\u05E1 \u05D0\u05D2\u05D3\u05D4, \u05DC\u05D3\u05E3 \u05D4\u05D0\u05D5\u05D3\u05D5\u05EA", className: "legal-logo" }) }), _jsx(AccessibilityMenu, {})] }), _jsxs("main", { id: "main-content", tabIndex: -1, className: "statement legal", children: [_jsx("h1", { children: title }), _jsxs("p", { className: "small", children: ["\u05E2\u05D5\u05D3\u05DB\u05DF \u05DC\u05D0\u05D7\u05E8\u05D5\u05E0\u05D4: ", _jsx("bdi", { children: UPDATED })] }), children, _jsxs("p", { className: "legal-links", children: [_jsx("a", { href: "/about", children: "\u05D0\u05D5\u05D3\u05D5\u05EA" }), _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), _jsx("a", { href: "/privacy", children: "\u05DE\u05D3\u05D9\u05E0\u05D9\u05D5\u05EA \u05E4\u05E8\u05D8\u05D9\u05D5\u05EA" }), _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), _jsx("a", { href: "/terms", children: "\u05EA\u05E0\u05D0\u05D9 \u05E9\u05D9\u05DE\u05D5\u05E9" }), _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), _jsx("a", { href: "/#/accessibility", children: "\u05D4\u05E6\u05D4\u05E8\u05EA \u05E0\u05D2\u05D9\u05E9\u05D5\u05EA" })] }), _jsxs("p", { className: "about-copy", children: ["\u00A9 2026 ", _jsx(Biz, {})] })] })] }));
}
