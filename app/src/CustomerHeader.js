import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import AccessibilityMenu from './components/AccessibilityMenu';
import { customerScreens } from './screens';
import { useDisclosure } from './useDisclosure';
import { signOut, userName, useRole, useSession } from './useSession';
const menu = customerScreens.filter(s => s.kind === 'menu' && s.hash !== '#/login');
const login = customerScreens.find(s => s.hash === '#/login');
export function Soon() {
    return _jsx("span", { className: "soon-tag", children: "\u05D1\u05E7\u05E8\u05D5\u05D1" });
}
/** תפריט עליון ללקוחות. ברוחב צר מתקפל לכפתור "תפריט". */
export function CustomerHeader({ current = '' }) {
    const { open, setOpen, btnRef, panelRef } = useDisclosure();
    return (_jsxs("header", { className: "top cust-top", children: [_jsx("a", { href: "#/", "aria-label": "BISTORY \u2014 \u05DC\u05D3\u05E3 \u05D4\u05D1\u05D9\u05EA", children: _jsx("img", { src: "/logo.svg", alt: "BISTORY \u2014 \u05DB\u05DC \u05D1\u05D9\u05E1 \u05D0\u05D2\u05D3\u05D4", className: "logo" }) }), _jsxs("button", { ref: btnRef, type: "button", className: "menu-btn", "aria-expanded": open, "aria-controls": "cust-nav", onClick: () => setOpen(!open), children: [_jsx("span", { "aria-hidden": "true", children: "\u2630" }), " \u05EA\u05E4\u05E8\u05D9\u05D8"] }), _jsx("nav", { id: "cust-nav", ref: panelRef, "aria-label": "\u05EA\u05E4\u05E8\u05D9\u05D8 \u05E8\u05D0\u05E9\u05D9", className: `cust-nav${open ? ' open' : ''}`, children: _jsxs("ul", { children: [menu.map(s => (_jsx("li", { children: _jsxs("a", { className: `nav-link${current === s.hash ? ' current' : ''}`, href: s.hash, "aria-current": current === s.hash ? 'page' : undefined, children: [s.label, !s.built && _jsxs(_Fragment, { children: [' ', _jsx(Soon, {})] })] }) }, s.hash))), _jsx("li", { className: "login-item", children: _jsx(UserItem, { current: current }) })] }) }), _jsx(AccessibilityMenu, {})] }));
}
/** בתפריט: מי שמחוברת, עם יציאה. בלי כניסה: קישור למסך הכניסה. */
export function UserItem({ current = '' }) {
    const { session } = useSession();
    if (session) {
        return (_jsxs("span", { className: "user-item", children: [_jsx("span", { className: "user-name", children: _jsx("bdi", { children: userName(session) }) }), _jsx("button", { type: "button", className: "nav-link login", onClick: signOut, children: "\u05D9\u05E6\u05D9\u05D0\u05D4" })] }));
    }
    return (_jsx("a", { className: `nav-link login${current === login.hash ? ' current' : ''}`, href: login.hash, "aria-current": current === login.hash ? 'page' : undefined, children: login.label }));
}
/** מסך בלי תפריט ("אין לך גישה"): רק הלוגו, בלי קישור, ותפריט הנגישות */
export function BareHeader() {
    return (_jsxs("header", { className: "top cust-top", children: [_jsx("img", { src: "/logo.svg", alt: "BISTORY \u2014 \u05DB\u05DC \u05D1\u05D9\u05E1 \u05D0\u05D2\u05D3\u05D4", className: "logo" }), _jsx(AccessibilityMenu, {})] }));
}
export function Footer({ admin = false, bare = false }) {
    const { isChef } = useRole();
    return (_jsx("footer", { className: "foot", children: _jsxs("div", { className: "foot-row", children: [_jsxs("span", { children: [_jsx("b", { dir: "ltr", children: "BISTORY" }), " \u00B7 \u05DB\u05DC \u05D1\u05D9\u05E1 \u05D0\u05D2\u05D3\u05D4 \u00B7 \u05D0\u05D9\u05E1\u05D5\u05E3 \u05E2\u05E6\u05DE\u05D9 \u05D1\u05EA\u05D9\u05D0\u05D5\u05DD \u05DE\u05E8\u05D0\u05E9"] }), _jsxs("span", { className: "foot-links", children: [_jsx("a", { href: "/privacy", children: "\u05DE\u05D3\u05D9\u05E0\u05D9\u05D5\u05EA \u05E4\u05E8\u05D8\u05D9\u05D5\u05EA" }), _jsx("a", { href: "/terms", children: "\u05EA\u05E0\u05D0\u05D9 \u05E9\u05D9\u05DE\u05D5\u05E9" }), _jsx("a", { href: "#/accessibility", children: "\u05D4\u05E6\u05D4\u05E8\u05EA \u05E0\u05D2\u05D9\u05E9\u05D5\u05EA" }), bare ? null : admin ? _jsx("a", { href: "#/", children: "\u05DC\u05D3\u05E3 \u05D4\u05D1\u05D9\u05EA" }) : isChef && _jsx("a", { href: "#/admin/catalog", children: "\u05DC\u05E0\u05D9\u05D4\u05D5\u05DC \u05D4\u05E2\u05E1\u05E7" })] })] }) }));
}
