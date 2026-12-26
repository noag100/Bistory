import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import AccessibilityMenu from '../components/AccessibilityMenu';
import { SERVICE_PAGES } from '../content/search-pages';
// דף אודות ציבורי בכתובת /about: של מי המערכת ואיך יוצרים קשר.
// נפתח ישר מהכתובת, בלי כניסה ובלי התפריטים של המערכת. לא מקושר מהמסכים. בתחתית: קישורים לדפים המשפטיים ולהצהרת הנגישות.
const SITE = 'https://bistory-red.vercel.app';
const NAME = 'BISTORY — כל ביס אגדה';
const COMPANY = 'BISTORY';
const DESCRIPTION = 'מערכת להזמנת מארזי קינוחים אישיים: מרכיבים מארז ומזמינים.';
const EMAIL = 'noa94744@gmail.com';
// נתונים מובנים לגוגל: פרטי העסק בצורה מסודרת
const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: COMPANY,
    url: SITE,
    logo: `${SITE}/logo.png`,
    description: DESCRIPTION,
    contactPoint: { '@type': 'ContactPoint', email: EMAIL, contactType: 'customer service' },
};
export default function AboutPage() {
    return (_jsxs("div", { className: "about-page", children: [_jsx("div", { className: "about-tools", children: _jsx(AccessibilityMenu, {}) }), _jsxs("main", { id: "main-content", tabIndex: -1, className: "about", children: [_jsx("img", { src: "/logo.png", alt: "\u05D4\u05DC\u05D5\u05D2\u05D5 \u05E9\u05DC BISTORY \u2014 \u05DB\u05DC \u05D1\u05D9\u05E1 \u05D0\u05D2\u05D3\u05D4", className: "about-logo" }), _jsx("h1", { children: NAME }), _jsx("p", { className: "about-lead", children: DESCRIPTION }), _jsxs("p", { children: [_jsx("bdi", { dir: "ltr", children: COMPANY }), " \u05D4\u05D5\u05D0 \u05DE\u05D5\u05EA\u05D2 \u05DC\u05DE\u05D0\u05E8\u05D6\u05D9 \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD \u05D0\u05D9\u05E9\u05D9\u05D9\u05DD, \u05E2\u05DD \u05DB\u05E8\u05D8\u05D9\u05E1 \u05D1\u05E8\u05DB\u05D4 \u05D3\u05D9\u05D2\u05D9\u05D8\u05DC\u05D9 \u05D5\u05D0\u05E4\u05E9\u05E8\u05D5\u05EA \u05DC\u05D8\u05E2\u05D9\u05DE\u05D4 \u05E1\u05D5\u05D3\u05D9\u05EA."] }), _jsx("h2", { children: "\u05DE\u05D4 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF" }), _jsxs("ul", { className: "about-services", children: [SERVICE_PAGES.map((p) => (_jsx("li", { children: _jsx("a", { href: `/services/${p.slug}`, children: p.name }) }, p.slug))), _jsx("li", { children: _jsx("a", { href: "/faq", children: "\u05E9\u05D0\u05DC\u05D5\u05EA \u05E0\u05E4\u05D5\u05E6\u05D5\u05EA" }) })] }), _jsx("h2", { children: "\u05D9\u05E6\u05D9\u05E8\u05EA \u05E7\u05E9\u05E8" }), _jsx("p", { children: _jsx("a", { href: `mailto:${EMAIL}`, children: _jsx("bdi", { dir: "ltr", children: EMAIL }) }) }), _jsxs("p", { className: "about-links", children: [_jsx("a", { href: "/privacy", children: "\u05DE\u05D3\u05D9\u05E0\u05D9\u05D5\u05EA \u05E4\u05E8\u05D8\u05D9\u05D5\u05EA" }), _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), _jsx("a", { href: "/terms", children: "\u05EA\u05E0\u05D0\u05D9 \u05E9\u05D9\u05DE\u05D5\u05E9" }), _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), _jsx("a", { href: "/#/accessibility", children: "\u05D4\u05E6\u05D4\u05E8\u05EA \u05E0\u05D2\u05D9\u05E9\u05D5\u05EA" })] }), _jsxs("p", { className: "about-copy", children: ["\u00A9 2026 ", _jsx("bdi", { dir: "ltr", children: COMPANY })] })] }), _jsx("script", { type: "application/ld+json", dangerouslySetInnerHTML: { __html: JSON.stringify(structuredData) } })] }));
}
