import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { configError, supabase } from './supabase';
import { CustomerHeader, Footer } from './CustomerHeader';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { money } from './BuildScreen';
import { cardLink } from './OrderConfirmed';
import { TEMPLATES } from './components/GreetingCard';
const statusLabel = { approved: 'אושרה', preparing: 'בהכנה', ready: 'מוכנה לאיסוף', collected: 'נאספה', cancelled: 'בוטלה' };
const flow = ['approved', 'preparing', 'ready', 'collected'];
const dayFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' });
const when = (at) => `${dayFmt.format(new Date(at))} · ${timeFmt.format(new Date(at))}`;
/** שרשרת המצב: אושרה • בהכנה • מוכנה • נאספה */
function StatusChain({ status }) {
    if (status === 'cancelled')
        return _jsx("p", { className: "mo-cancelled", children: _jsx("span", { className: "pill st-cancelled", children: "\u05D1\u05D5\u05D8\u05DC\u05D4" }) });
    const at = flow.indexOf(status);
    return (_jsx("ol", { className: "mo-chain", "aria-label": `מצב ההזמנה: ${statusLabel[status]}`, children: flow.map((s, i) => (_jsxs("li", { className: i < at ? 'done' : i === at ? 'now' : '', "aria-current": i === at ? 'step' : undefined, children: [_jsx("span", { className: "mo-dot", "aria-hidden": "true" }), _jsx("span", { className: "mo-step", children: statusLabel[s] })] }, s))) }));
}
function OrderCard({ o }) {
    const [open, setOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const detailsId = `mo-d-${o.id}`;
    const g = o.greeting;
    const tpl = g ? TEMPLATES.find(t => t.id === g.template) : null;
    useEffect(() => {
        if (!copied)
            return;
        const t = window.setTimeout(() => setCopied(false), 4000);
        return () => window.clearTimeout(t);
    }, [copied]);
    const copy = async () => {
        if (!g?.token)
            return;
        try {
            await navigator.clipboard.writeText(cardLink(g.token));
            setCopied(true);
        }
        catch {
            window.prompt('העתיקי את הקישור:', cardLink(g.token));
        }
    };
    return (_jsxs("li", { className: `card mo-order${o.status === 'cancelled' ? ' off' : ''}`, children: [_jsxs("div", { className: "mo-head", children: [_jsxs("h3", { children: ["\u05D4\u05D6\u05DE\u05E0\u05D4 ", _jsx("bdi", { children: o.id })] }), _jsx("strong", { className: "price", children: money(o.total_price) })] }), _jsxs("p", { className: "mo-when", children: ["\u05D0\u05D9\u05E1\u05D5\u05E3: ", when(o.pickup_at)] }), _jsx(StatusChain, { status: o.status }), o.status !== 'cancelled' && (_jsx("p", { className: "small mo-pay", children: o.payment_status === 'paid'
                    ? _jsx("span", { className: "pill paid", children: "\u05E9\u05D5\u05DC\u05DD" })
                    : _jsxs(_Fragment, { children: ["\u05DC\u05EA\u05E9\u05DC\u05D5\u05DD \u05D1\u05DE\u05D6\u05D5\u05DE\u05DF \u05D1\u05D0\u05D9\u05E1\u05D5\u05E3: ", _jsx("strong", { children: money(o.total_price) })] }) })), g && (_jsxs("div", { className: "mo-greet", children: [_jsxs("p", { className: "small", children: [_jsxs("span", { "aria-hidden": "true", children: [tpl?.mark, " "] }), "\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D1\u05E8\u05DB\u05D4", tpl ? ` · ${tpl.name}` : '', g.recipient_name ? ` · ל${g.recipient_name}` : ''] }), g.token
                        ? (_jsxs("div", { className: "mo-greet-actions", children: [_jsx("button", { type: "button", className: "secondary", onClick: () => void copy(), children: "\u05D4\u05E2\u05EA\u05E7\u05EA \u05D4\u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC\u05DB\u05E8\u05D8\u05D9\u05E1" }), _jsx("a", { className: "link-btn", href: `#/card/${g.token}`, children: "\u05DC\u05E6\u05E4\u05D9\u05D9\u05D4 \u05D1\u05DB\u05E8\u05D8\u05D9\u05E1" }), _jsx("span", { className: "small", role: "status", "aria-live": "polite", children: copied ? 'הקישור הועתק.' : '' })] }))
                        : _jsx("p", { className: "small", children: "\u05D4\u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC\u05DB\u05E8\u05D8\u05D9\u05E1 \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05E4\u05E2\u05D9\u05DC." })] })), _jsx("button", { type: "button", className: "link-btn", "aria-expanded": open, "aria-controls": detailsId, onClick: () => setOpen(!open), children: open ? 'פחות פרטים' : 'פרטי ההזמנה' }), open && (_jsxs("div", { id: detailsId, className: "mo-details", children: [_jsxs("p", { className: "small", children: [o.ready_box_name ? `${o.ready_box_name} · ` : '', "\u05DE\u05D0\u05E8\u05D6 ", o.size, " \u05D9\u05D7\u05D9\u05D3\u05D5\u05EA \u00B7 \u05E0\u05E9\u05DC\u05D7\u05D4 \u05D1\u05BE", dayFmt.format(new Date(o.placed_at))] }), _jsx("ul", { className: "mo-lines", children: (o.items ?? []).map((it, i) => (_jsx("li", { children: _jsxs("span", { children: [it.quantity, " \u00D7 ", it.name] }) }, i))) }), _jsxs("p", { className: "small", children: ["\u05D0\u05D9\u05E1\u05D5\u05E3 \u05E2\u05DC \u05E9\u05DD ", _jsx("bdi", { children: o.pickup_name }), " \u00B7 \u05D8\u05DC\u05E4\u05D5\u05DF ", _jsx("bdi", { dir: "ltr", children: o.pickup_phone })] })] }))] }));
}
export default function MyOrders() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(configError);
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setError(null);
        const { data, error: e } = await supabase.rpc('my_orders');
        if (e) {
            setError(friendlyErrorText(e, { source: 'my_orders', action: 'load', what: 'את ההזמנות שלך' }));
            setLoading(false);
            return;
        }
        setOrders((data ?? []));
        setLoading(false);
    }, []);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    // קרובות: עוד לא נאספו ולא בוטלו. השאר בהיסטוריה
    const active = orders.filter(o => o.status !== 'collected' && o.status !== 'cancelled')
        .sort((a, z) => a.pickup_at.localeCompare(z.pickup_at));
    const past = orders.filter(o => o.status === 'collected' || o.status === 'cancelled');
    return (_jsxs(_Fragment, { children: [_jsx(CustomerHeader, { current: "#/my-orders" }), _jsxs("main", { id: "main-content", tabIndex: -1, className: "build my-orders", children: [_jsx("h1", { children: "\u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E9\u05DC\u05D9" }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA\u2026" }), error && (_jsxs("div", { className: "card error", role: "alert", children: [_jsxs("p", { children: ["\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05D8\u05E2\u05D5\u05DF \u05D0\u05EA \u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA. ", error] }), supabase && _jsx("button", { onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !error && orders.length === 0 && (_jsxs("div", { className: "card mo-empty", children: [_jsx("p", { children: "\u05E2\u05D5\u05D3 \u05D0\u05D9\u05DF \u05DC\u05DA \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA. \u05DB\u05DC \u05E1\u05D9\u05E4\u05D5\u05E8 \u05DE\u05EA\u05D7\u05D9\u05DC \u05D1\u05D1\u05D9\u05E1 \u05D0\u05D7\u05D3." }), _jsx("a", { className: "btn", href: "#/build", children: "\u05DC\u05D4\u05E8\u05DB\u05D1\u05EA \u05DE\u05D0\u05E8\u05D6" })] })), !loading && !error && orders.length > 0 && (_jsxs(_Fragment, { children: [_jsx("p", { className: "sub mo-sub", children: "\u05D0\u05D7\u05E8\u05D9 \u05D4\u05E9\u05DC\u05D9\u05D7\u05D4 \u05D0\u05D9 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05D5 \u05DC\u05D1\u05D8\u05DC \u05D1\u05E2\u05E6\u05DE\u05DA. \u05E6\u05E8\u05D9\u05DA \u05E9\u05D9\u05E0\u05D5\u05D9? \u05E4\u05E0\u05D9 \u05DC\u05E7\u05D5\u05E0\u05D3\u05D9\u05D8\u05D5\u05E8\u05D9\u05EA." }), active.length > 0 && (_jsxs("section", { "aria-labelledby": "mo-active", children: [_jsx("h2", { id: "mo-active", children: "\u05D1\u05D3\u05E8\u05DA \u05D0\u05DC\u05D9\u05D9\u05DA" }), _jsx("ul", { className: "mo-list", children: active.map(o => _jsx(OrderCard, { o: o }, o.id)) })] })), past.length > 0 && (_jsxs("section", { "aria-labelledby": "mo-past", children: [_jsx("h2", { id: "mo-past", children: "\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E7\u05D5\u05D3\u05DE\u05D5\u05EA" }), _jsx("ul", { className: "mo-list", children: past.map(o => _jsx(OrderCard, { o: o }, o.id)) })] }))] }))] }), _jsx(Footer, {})] }));
}
