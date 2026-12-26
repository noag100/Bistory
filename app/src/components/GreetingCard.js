import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export const TEMPLATES = [
    { id: 'flowers', name: 'פרחים', mark: '✿ ✿ ✿' },
    { id: 'celebration', name: 'חגיגה', mark: '✦ ✧ ✦' },
    { id: 'sweet_moment', name: 'רגע מתוק', mark: '★ ★ ★' },
];
export default function GreetingCard({ template, recipient, sender, message, placeholder, big = false, label }) {
    const tpl = TEMPLATES.find(t => t.id === template);
    const to = recipient?.trim();
    const from = sender?.trim();
    const text = message?.trim();
    return (_jsxs("div", { className: `gc-preview gc-${template ?? 'none'}${big ? ' gc-big' : ''}`, role: "group", "aria-label": label, children: [_jsx("span", { className: "gc-mark", "aria-hidden": "true", children: tpl?.mark ?? '★ ★ ★' }), to && _jsxs("p", { className: "gc-to", children: ["\u05DC", to] }), (text || placeholder) && _jsx("p", { className: "gc-msg", children: text || placeholder }), from && _jsxs("p", { className: "gc-from", children: ["\u05D1\u05D0\u05D4\u05D1\u05D4, ", from] }), _jsx("p", { className: "gc-foot", "aria-hidden": "true", children: "BISTORY \u00B7 \u05DB\u05DC \u05D1\u05D9\u05E1 \u05D0\u05D2\u05D3\u05D4" })] }));
}
