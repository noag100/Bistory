import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import AccessibilityMenu from '../components/AccessibilityMenu';
import { BUSINESS_NAME, SERVICE_PAGES } from '../content/search-pages';
// מסגרת משותפת לדפים שעוזרים לחיפוש (/services/<slug>, /faq): כמו הדפים המשפטיים, בלי התפריטים של המערכת.
// כל הקישורים והתמונות מ־/, כי חלק מהדפים בכתובת עם שתי רמות.
export const SITE = 'https://bistory-red.vercel.app';
/** מספרים, שעות ומילים באנגלית בכיוון הנכון בתוך טקסט עברי */
export function Txt({ children }) {
    return (_jsx(_Fragment, { children: children.split(/(\d[\d:]*|[A-Za-z]+)/).map((part, i) => (i % 2 ? _jsx("bdi", { children: part }, i) : part)) }));
}
export default function SearchLayout({ current, children }) {
    const links = [
        ...SERVICE_PAGES.map((p) => ({ href: `/services/${p.slug}`, label: p.name })),
        { href: '/faq', label: 'שאלות נפוצות' },
        { href: '/about', label: `אודות ${BUSINESS_NAME}` },
    ].filter((l) => l.href !== current);
    return (_jsxs("div", { className: "legal-page", children: [_jsxs("div", { className: "legal-top", children: [_jsx("a", { href: "/about", className: "legal-home", children: _jsx("img", { src: "/logo.png", alt: "BISTORY \u2014 \u05DB\u05DC \u05D1\u05D9\u05E1 \u05D0\u05D2\u05D3\u05D4, \u05DC\u05D3\u05E3 \u05D4\u05D0\u05D5\u05D3\u05D5\u05EA", className: "legal-logo" }) }), _jsx(AccessibilityMenu, {})] }), _jsxs("main", { id: "main-content", tabIndex: -1, className: "statement legal", children: [children, _jsx("p", { className: "search-start", children: _jsx("a", { href: "/#/", children: "\u05DC\u05D4\u05E8\u05DB\u05D1\u05EA \u05DE\u05D0\u05E8\u05D6 \u05D1\u05D0\u05EA\u05E8" }) }), _jsx("nav", { "aria-label": "\u05E2\u05D5\u05D3 \u05D1\u05D0\u05EA\u05E8", className: "legal-links", children: links.map((l, i) => (_jsxs("span", { children: [i > 0 && _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), _jsx("a", { href: l.href, children: l.label })] }, l.href))) }), _jsxs("p", { className: "about-copy", children: ["\u00A9 2026 ", _jsx("bdi", { dir: "ltr", children: BUSINESS_NAME })] })] })] }));
}
