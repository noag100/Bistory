import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { CustomerHeader, Footer } from './CustomerHeader';
import { signOut, userName, useSession } from './useSession';
// מסך למי שנכנסה, אבל אינה הקונדיטורית, ופתחה מסך ניהול (גם בכתובת ישירה). המסד חוסם את המידע בכל מקרה.
export default function ChefOnly() {
    const { session } = useSession();
    return (_jsxs(_Fragment, { children: [_jsx(CustomerHeader, {}), _jsxs("main", { id: "main-content", tabIndex: -1, className: "soon", children: [_jsx("h1", { children: "\u05D4\u05DE\u05E1\u05DA \u05D4\u05D6\u05D4 \u05E4\u05EA\u05D5\u05D7 \u05E8\u05E7 \u05DC\u05E7\u05D5\u05E0\u05D3\u05D9\u05D8\u05D5\u05E8\u05D9\u05EA" }), _jsxs("p", { children: ["\u05E0\u05DB\u05E0\u05E1\u05EA \u05E2\u05DD ", _jsx("bdi", { children: session ? session.user.email ?? userName(session) : '' }), ". \u05D6\u05D4 \u05D7\u05E9\u05D1\u05D5\u05DF \u05E9\u05DC \u05DC\u05E7\u05D5\u05D7\u05D4."] }), _jsxs("p", { className: "soon-actions", children: [_jsx("a", { className: "btn", href: "#/", children: "\u05DC\u05D3\u05E3 \u05D4\u05D1\u05D9\u05EA" }), ' ', _jsx("button", { type: "button", className: "btn", onClick: signOut, children: "\u05D9\u05E6\u05D9\u05D0\u05D4, \u05D5\u05DB\u05E0\u05D9\u05E1\u05D4 \u05E2\u05DD \u05D7\u05E9\u05D1\u05D5\u05DF \u05D0\u05D7\u05E8" })] })] }), _jsx(Footer, {})] }));
}
