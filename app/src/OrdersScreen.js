import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { configError, supabase } from './supabase';
import AdminLayout from './AdminHeader';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logEvent } from './lib/log-event';
const statusLabel = {
    approved: 'אושרה',
    preparing: 'בהכנה',
    ready: 'מוכנה',
    collected: 'נאספה',
    cancelled: 'בוטלה',
};
const flow = ['approved', 'preparing', 'ready', 'collected'];
const filters = [
    { key: 'active', label: 'פעילות', test: o => o.status !== 'collected' && o.status !== 'cancelled' },
    { key: 'collected', label: 'נאספו', test: o => o.status === 'collected' },
    { key: 'cancelled', label: 'בוטלו', test: o => o.status === 'cancelled' },
    { key: 'all', label: 'הכול', test: () => true },
];
const TZ = 'Asia/Jerusalem';
const money = (n) => `${Number(n).toLocaleString('he-IL')} ₪`;
const when = (iso) => {
    const d = new Date(iso);
    return `${d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: TZ })} · ${d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: TZ })}`;
};
export default function OrdersScreen() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(configError);
    const [filter, setFilter] = useState('active');
    const [open, setOpen] = useState(null);
    const [statusDraft, setStatusDraft] = useState({});
    const [busy, setBusy] = useState(null);
    const [confirmCancel, setConfirmCancel] = useState(null);
    const [msg, setMsg] = useState({});
    const [flash, setFlash] = useState('');
    // אחרי שינוי במסך, הפוקוס עובר למקום הגיוני ולא חוזר לראש הדף
    const focusLater = (selector) => window.setTimeout(() => document.querySelector(selector)?.focus(), 0);
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setLoadError(null);
        const { data, error } = await supabase.rpc('chef_orders');
        if (error)
            setLoadError(friendlyErrorText(error, { source: 'orders_screen', action: 'load', what: 'את ההזמנות' }));
        else
            setOrders((data ?? []));
        setLoading(false);
    }, []);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    const run = async (o, fn, args, okText) => {
        if (!supabase)
            return;
        setBusy(o.id);
        setMsg(m => ({ ...m, [o.id]: { ok: true, text: '' } }));
        const { data, error } = await supabase.rpc(fn, args);
        const row = (Array.isArray(data) ? data[0] : data);
        setBusy(null);
        if (error || !row) {
            setMsg(m => ({ ...m, [o.id]: { ok: false, text: `לא נשמר. ${error ? friendlyErrorText(error, { source: 'orders_screen', action: 'other', context: { op: fn, order: o.id } }) : 'נסי שוב בעוד רגע.'}` } }));
            return;
        }
        void logEvent('record_updated', {
            table: 'orders', record_id: row.id,
            fields: fn === 'chef_set_order_paid' ? ['payment_status'] : ['status'],
            what: `הזמנה ${row.id}: ${okText(row)}`,
        });
        setOrders(list => list.map(x => (x.id === row.id ? row : x)));
        setStatusDraft(d => { const n = { ...d }; delete n[row.id]; return n; });
        setConfirmCancel(null);
        setOpen(null);
        setMsg(m => ({ ...m, [o.id]: { ok: true, text: okText(row) } }));
        // הודעה קבועה מעל הרשימה: נשארת גם כשההזמנה עוברת לרשימה אחרת (למשל נאספה או בוטלה)
        const stillShown = current.test(row);
        const moved = filters.find(f => f.key !== 'all' && f.test(row));
        setFlash(`הזמנה #${row.id} (${row.pickup_name}): ${okText(row)}${stillShown || !moved ? '' : ` ההזמנה עברה לרשימה "${moved.label}".`}`);
        focusLater(stillShown ? `[data-details="${row.id}"]` : '#orders-flash');
    };
    const current = filters.find(f => f.key === filter);
    const shown = orders.filter(current.test);
    const unpaid = orders.filter(o => o.status !== 'cancelled' && o.payment_status === 'unpaid').length;
    return (_jsx(_Fragment, { children: _jsx(AdminLayout, { current: "#/admin/orders", children: _jsxs("main", { id: "main-content", tabIndex: -1, children: [_jsx("h1", { children: "\u05E0\u05D9\u05D4\u05D5\u05DC \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA" }), _jsx("p", { className: "small", children: "\u05DB\u05DC \u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05DE\u05D0\u05D5\u05E9\u05E8\u05D5\u05EA \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05EA \u05D1\u05E9\u05DC\u05D9\u05D7\u05D4. \u05DB\u05D0\u05DF \u05DE\u05E2\u05D3\u05DB\u05E0\u05D9\u05DD \u05DE\u05E6\u05D1 \u05E2\u05D3 \u05D4\u05D0\u05D9\u05E1\u05D5\u05E3, \u05DE\u05E1\u05DE\u05E0\u05D9\u05DD \u05EA\u05E9\u05DC\u05D5\u05DD \u05D5\u05DE\u05D1\u05D8\u05DC\u05D9\u05DD \u05DC\u05D0\u05D7\u05E8 \u05E4\u05E0\u05D9\u05D9\u05D4 \u05E9\u05DC \u05DC\u05E7\u05D5\u05D7\u05D4. \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05DC\u05D0 \u05E0\u05DE\u05D7\u05E7\u05D5\u05EA: \u05D4\u05D6\u05DE\u05E0\u05D4 \u05E9\u05D1\u05D5\u05D8\u05DC\u05D4 \u05E0\u05E9\u05D0\u05E8\u05EA \u05D1\u05D4\u05D9\u05E1\u05D8\u05D5\u05E8\u05D9\u05D4." }), _jsx("div", { className: "tabs", role: "group", "aria-label": "\u05E1\u05D9\u05E0\u05D5\u05DF \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA", children: filters.map(f => (_jsxs("button", { className: filter === f.key ? '' : 'secondary', "aria-pressed": filter === f.key, onClick: () => { setFilter(f.key); setOpen(null); setFlash(''); }, children: [f.label, " (", orders.filter(f.test).length, ")"] }, f.key))) }), !loading && !loadError && _jsxs("p", { className: "small", children: ["\u05DC\u05D0 \u05E9\u05D5\u05DC\u05DE\u05D5: ", unpaid] }), _jsx("div", { role: "status", "aria-live": "polite", children: flash && _jsx("p", { id: "orders-flash", tabIndex: -1, className: "notice-ok", children: flash }) }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05DE\u05D4\u05DE\u05E1\u05D3\u2026" }), loadError && (_jsxs("div", { className: "card error", role: "alert", children: [_jsx("p", { children: loadError }), supabase && _jsx("button", { onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !loadError && shown.length === 0 && _jsx("p", { className: "card", children: "\u05D0\u05D9\u05DF \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05D1\u05E8\u05E9\u05D9\u05DE\u05D4 \u05D4\u05D6\u05D5." }), _jsx("ul", { className: "olist", children: shown.map(o => {
                            const isOpen = open === o.id;
                            const draft = statusDraft[o.id] ?? (o.status === 'cancelled' ? 'approved' : o.status);
                            const m = msg[o.id];
                            const closed = o.status === 'cancelled';
                            return (_jsxs("li", { className: `card order${closed ? ' hidden-item' : ''}`, children: [_jsxs("div", { className: "d-head", children: [_jsxs("div", { className: "d-main", children: [_jsxs("h2", { children: [_jsxs("span", { children: [_jsxs("bdi", { dir: "ltr", children: ["#", o.id] }), " \u00B7 ", o.pickup_name] }), _jsx("span", { className: `pill st-${o.status}`, children: statusLabel[o.status] }), !closed && _jsx("span", { className: `pill${o.payment_status === 'paid' ? ' paid' : ' sold'}`, children: o.payment_status === 'paid' ? 'שולם' : 'לא שולם' })] }), _jsxs("p", { className: "d-meta", children: ["\u05D0\u05D9\u05E1\u05D5\u05E3: ", when(o.pickup_at), _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), o.ready_box_name ? `${o.ready_box_name} (${o.size})` : `${o.size} יחידות`, _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), money(o.total_price)] })] }), _jsx("button", { className: "secondary", "aria-expanded": isOpen, "aria-controls": `order-${o.id}`, "aria-label": `${isOpen ? 'סגירת' : 'פרטי'} הזמנה ${o.id}`, "data-details": o.id, onClick: () => { setOpen(isOpen ? null : o.id); setConfirmCancel(null); setMsg(x => { const n = { ...x }; delete n[o.id]; return n; }); }, children: isOpen ? 'סגירה' : 'פרטים' })] }), !isOpen && m?.ok && m.text && _jsx("p", { className: "notice-ok row-msg", children: m.text }), isOpen && (_jsxs("div", { className: "d-body", id: `order-${o.id}`, children: [_jsx("ul", { className: "items", children: o.items.map(i => (_jsxs("li", { children: [i.quantity, " \u00D7 ", i.name, " ", _jsxs("span", { className: "small", children: ["(", money(i.unit_price), " \u05DC\u05D9\u05D7\u05D9\u05D3\u05D4)"] })] }, i.name))) }), _jsxs("p", { className: "small", children: ["\u05DC\u05E7\u05D5\u05D7\u05D4: ", o.customer_name, " \u00B7 ", _jsx("span", { dir: "ltr", children: o.customer_email }), o.pickup_phone && _jsxs(_Fragment, { children: [" \u00B7 \u05D8\u05DC\u05E4\u05D5\u05DF \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3: ", _jsx("span", { dir: "ltr", children: o.pickup_phone })] }), _jsx("br", {}), "\u05E0\u05E9\u05DC\u05D7\u05D4: ", when(o.placed_at)] }), closed ? (_jsxs("p", { className: "warn-box", children: ["\u05D1\u05D5\u05D8\u05DC\u05D4 ", o.cancelled_at ? `ב${when(o.cancelled_at)}` : '', ".", ' ', o.inventory_returned ? 'הכמויות חזרו למלאי.' : 'המלאי לא הוחזר אוטומטית, כי המארז כבר הוכן.'] })) : (_jsxs(_Fragment, { children: [_jsx("label", { htmlFor: `st-${o.id}`, children: "\u05DE\u05E6\u05D1 \u05D4\u05D6\u05DE\u05E0\u05D4" }), _jsxs("div", { className: "row", children: [_jsx("select", { id: `st-${o.id}`, value: draft, onChange: e => setStatusDraft(d => ({ ...d, [o.id]: e.target.value })), children: flow.map(s => _jsx("option", { value: s, children: statusLabel[s] }, s)) }), _jsx("button", { onClick: () => void run(o, 'chef_set_order_status', { p_id: o.id, p_status: draft }, r => `המצב עודכן: ${statusLabel[r.status]}`), disabled: busy === o.id || draft === o.status, children: busy === o.id ? 'שומרת…' : 'עדכון מצב' })] }), _jsxs("div", { className: "actions", children: [_jsx("button", { className: "secondary", disabled: busy === o.id, onClick: () => void run(o, 'chef_set_order_paid', { p_id: o.id, p_paid: o.payment_status !== 'paid' }, r => (r.payment_status === 'paid' ? 'סומן: שולם' : 'סומן: לא שולם')), children: o.payment_status === 'paid' ? 'סימון לא שולם' : 'סימון שולם' }), o.status !== 'collected' && confirmCancel !== o.id && (_jsx("button", { className: "secondary danger", "data-cancel": o.id, disabled: busy === o.id, onClick: () => { setConfirmCancel(o.id); focusLater(`[data-confirm="${o.id}"]`); }, children: "\u05D1\u05D9\u05D8\u05D5\u05DC \u05D4\u05D6\u05DE\u05E0\u05D4" }))] }), confirmCancel === o.id && (_jsxs("div", { className: "warn-box confirm", role: "alertdialog", "aria-labelledby": `cc-${o.id}`, children: [_jsxs("p", { id: `cc-${o.id}`, children: [_jsxs("strong", { children: ["\u05DC\u05D1\u05D8\u05DC \u05D0\u05EA \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05E9\u05DC ", o.pickup_name, " (", _jsxs("bdi", { dir: "ltr", children: ["#", o.id] }), ")?"] }), ' ', o.prepared_at
                                                                        ? 'המארז כבר הוכן, ולכן המלאי לא יחזור אוטומטית. אפשר להחזיר כמויות ידנית בניהול קולקציה.'
                                                                        : 'הכמויות שבהזמנה יחזרו למלאי.', ' ', "\u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05EA\u05D9\u05E9\u05D0\u05E8 \u05D1\u05D4\u05D9\u05E1\u05D8\u05D5\u05E8\u05D9\u05D4, \u05D5\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D4\u05D1\u05E8\u05DB\u05D4 \u05E9\u05DC\u05D4 \u05D9\u05D9\u05E1\u05D2\u05E8."] }), _jsxs("div", { className: "actions", children: [_jsx("button", { className: "danger-solid", "data-confirm": o.id, disabled: busy === o.id, onClick: () => void run(o, 'chef_cancel_order', { p_id: o.id }, r => (r.inventory_returned ? 'ההזמנה בוטלה והכמויות חזרו למלאי.' : 'ההזמנה בוטלה. המלאי לא הוחזר.')), children: busy === o.id ? 'מבטלת…' : 'כן, לבטל' }), _jsx("button", { className: "secondary", onClick: () => { setConfirmCancel(null); focusLater(`[data-cancel="${o.id}"]`); }, children: "\u05D7\u05D6\u05E8\u05D4" })] })] })), o.status === 'collected' && _jsx("p", { className: "small", children: "\u05D4\u05D6\u05DE\u05E0\u05D4 \u05E9\u05E0\u05D0\u05E1\u05E4\u05D4 \u05DC\u05D0 \u05DE\u05D1\u05D5\u05D8\u05DC\u05EA." }), _jsx("p", { className: "small", children: "\u05E2\u05E8\u05D9\u05DB\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4 \u05DC\u05D0\u05D7\u05E8 \u05E4\u05E0\u05D9\u05D9\u05D4 (\u05D4\u05D7\u05DC\u05E4\u05EA \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD): \u05D1\u05E7\u05E8\u05D5\u05D1." })] })), _jsx("p", { className: "save-status", role: "status", children: m?.text && _jsx("span", { className: m.ok ? '' : 'field-error', children: m.text }) })] }))] }, o.id));
                        }) }), !loading && !loadError && (_jsx("p", { className: "small", children: "\u05E8\u05D5\u05E6\u05D4 \u05DC\u05D5\u05D5\u05D3\u05D0 \u05E9\u05D6\u05D4 \u05D1\u05D0\u05DE\u05EA \u05D1\u05DE\u05E1\u05D3? \u05DE\u05E9\u05E0\u05D9\u05DD, \u05D5\u05DE\u05E8\u05E2\u05E0\u05E0\u05D9\u05DD \u05D0\u05EA \u05D4\u05D3\u05E3 (F5). \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05E0\u05D8\u05E2\u05E0\u05D9\u05DD \u05DE\u05D7\u05D3\u05E9 \u05DE\u05BESupabase." }))] }) }) }));
}
