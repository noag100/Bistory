import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { configError, supabase } from './supabase';
import AdminLayout from './AdminHeader';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logEvent } from './lib/log-event';
import { israelDate } from './PickupSlots';
const TZ = 'Asia/Jerusalem';
const money = (n) => `${Number(n).toLocaleString('he-IL')} ₪`;
const time = (iso) => new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dayTitle = (iso) => new Date(iso).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: TZ });
const addDays = (day, n) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const statusLabel = { approved: 'אושרה', preparing: 'בהכנה', ready: 'מוכנה', collected: 'נאספה', cancelled: 'בוטלה' };
const periods = [
    { key: 'today', label: 'היום', lead: 'היום' },
    { key: 'tomorrow', label: 'מחר', lead: 'מחר' },
    { key: 'week', label: 'כל השבוע', lead: 'בשבוע הקרוב' },
];
const toPrepare = (o) => o.status === 'approved' || o.status === 'preparing';
/** סיכום כמויות לפי שם הקינוח, מהגדול לקטן */
function totals(list) {
    const m = new Map();
    for (const o of list)
        for (const it of o.items)
            m.set(it.name, (m.get(it.name) ?? 0) + it.quantity);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'he'));
}
function QtyTable({ id, title, rows, empty }) {
    const sum = rows.reduce((a, [, n]) => a + n, 0);
    return (_jsxs("section", { className: "card wd-sum", "aria-labelledby": id, children: [_jsx("h2", { id: id, children: title }), rows.length === 0 ? _jsx("p", { className: "small", children: empty }) : (_jsxs("table", { className: "wd-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "\u05E7\u05D9\u05E0\u05D5\u05D7" }), _jsx("th", { scope: "col", children: "\u05D9\u05D7\u05D9\u05D3\u05D5\u05EA" })] }) }), _jsx("tbody", { children: rows.map(([name, n]) => _jsxs("tr", { children: [_jsx("td", { children: name }), _jsx("td", { children: n })] }, name)) }), _jsx("tfoot", { children: _jsxs("tr", { children: [_jsx("th", { scope: "row", children: "\u05E1\u05DA \u05D4\u05DB\u05D5\u05DC" }), _jsx("td", { children: sum })] }) })] }))] }));
}
/** כרטיס אריזה: מה נכנס למארז, ולמי. משמש גם להדפסה */
function PackingCard({ o }) {
    return (_jsxs("div", { className: "wd-pack", children: [_jsxs("p", { className: "wd-pack-head", children: [_jsxs("strong", { children: ["\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D0\u05E8\u05D9\u05D6\u05D4 ", _jsxs("bdi", { dir: "ltr", children: ["#", o.id] })] }), " \u00B7 ", _jsx("bdi", { children: o.pickup_name }), " \u00B7 ", dayTitle(o.pickup_at), " ", time(o.pickup_at)] }), _jsxs("p", { className: "small", children: ["\u05DE\u05D0\u05E8\u05D6 ", o.size, o.ready_box_name ? ` · מארז מוכן: ${o.ready_box_name}` : ''] }), _jsx("ul", { className: "wd-items", children: o.items.map(it => _jsxs("li", { children: [_jsxs("strong", { dir: "ltr", children: [it.quantity, " \u00D7"] }), " ", it.name] }, it.name)) }), _jsxs("p", { className: "small", children: [o.pickup_phone && _jsxs(_Fragment, { children: ["\u05D8\u05DC\u05E4\u05D5\u05DF: ", _jsx("bdi", { dir: "ltr", children: o.pickup_phone }), " \u00B7 "] }), money(o.total_price), " \u00B7 ", o.payment_status === 'paid' ? 'שולם' : 'לתשלום במזומן באיסוף'] })] }));
}
export default function WorkDayScreen() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(configError);
    const [period, setPeriod] = useState('today');
    const [open, setOpen] = useState(null);
    const [busy, setBusy] = useState(null);
    const [msg, setMsg] = useState({});
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setLoadError(null);
        const { data, error } = await supabase.rpc('chef_orders');
        if (error)
            setLoadError(friendlyErrorText(error, { source: 'work_day', action: 'load', what: 'את ההזמנות' }));
        else
            setOrders((data ?? []));
        setLoading(false);
    }, []);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    const markReady = async (o) => {
        if (!supabase)
            return;
        setBusy(o.id);
        setMsg(m => ({ ...m, [o.id]: { ok: true, text: '' } }));
        const { data, error } = await supabase.rpc('chef_set_order_status', { p_id: o.id, p_status: 'ready' });
        const row = (Array.isArray(data) ? data[0] : data);
        setBusy(null);
        if (error || !row) {
            setMsg(m => ({ ...m, [o.id]: { ok: false, text: `לא נשמר. ${error ? friendlyErrorText(error, { source: 'work_day', action: 'other', context: { op: 'mark_ready', order: o.id } }) : 'נסי שוב בעוד רגע.'}` } }));
            return;
        }
        void logEvent('record_updated', { table: 'orders', record_id: row.id, fields: ['status'], what: `הזמנה ${row.id} סומנה כמוכנה (יום העבודה)` });
        setOrders(list => list.map(x => (x.id === row.id ? row : x)));
        setMsg(m => ({ ...m, [o.id]: { ok: true, text: 'סומנה כמוכנה. הכמויות עברו ל"מוכן לאיסוף".' } }));
        window.setTimeout(() => document.querySelector(`[data-pack="${o.id}"]`)?.focus(), 0);
    };
    const today = israelDate(new Date());
    const range = { today: [today, today], tomorrow: [addDays(today, 1), addDays(today, 1)], week: [today, addDays(today, 6)] };
    const [from, to] = range[period];
    const live = orders.filter(o => o.status !== 'cancelled' && o.status !== 'collected');
    const shown = live.filter(o => { const d = israelDate(new Date(o.pickup_at)); return d >= from && d <= to; });
    const overdue = live.filter(o => israelDate(new Date(o.pickup_at)) < today);
    const prep = shown.filter(toPrepare);
    const ready = shown.filter(o => o.status === 'ready');
    const prepUnits = prep.reduce((a, o) => a + o.items.reduce((s, it) => s + it.quantity, 0), 0);
    const unpaid = shown.filter(o => o.payment_status === 'unpaid').length;
    const lead = periods.find(p => p.key === period).lead;
    // קיבוץ לפי יום (בתצוגת השבוע) ולפי מועד האיסוף
    const days = new Map();
    for (const o of [...shown].sort((a, b) => a.pickup_at.localeCompare(b.pickup_at) || a.id - b.id)) {
        const d = israelDate(new Date(o.pickup_at));
        days.set(d, [...(days.get(d) ?? []), o]);
    }
    return (_jsx(AdminLayout, { current: "#/admin/work", children: _jsxs("main", { id: "main-content", tabIndex: -1, children: [_jsxs("div", { className: "wd-screen", children: [_jsx("h1", { children: "\u05D9\u05D5\u05DD \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4" }), _jsxs("div", { className: "wd-filter", role: "group", "aria-label": "\u05EA\u05E7\u05D5\u05E4\u05D4", children: [periods.map(p => (_jsx("button", { type: "button", className: period === p.key ? '' : 'secondary', "aria-pressed": period === p.key, onClick: () => { setPeriod(p.key); setOpen(null); }, children: p.label }, p.key))), shown.length > 0 && _jsx("button", { type: "button", className: "secondary wd-print-btn", onClick: () => window.print(), children: "\u05D4\u05D3\u05E4\u05E1\u05EA \u05DB\u05E8\u05D8\u05D9\u05E1\u05D9 \u05D0\u05E8\u05D9\u05D6\u05D4" })] }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA\u2026" }), loadError && (_jsxs("div", { className: "card error", role: "alert", children: [_jsx("p", { children: loadError }), supabase && _jsx("button", { onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !loadError && (_jsxs(_Fragment, { children: [_jsxs("p", { className: "wd-lead", "aria-live": "polite", children: [_jsxs("strong", { children: [lead, ":"] }), " ", shown.length === 0 ? 'אין איסופים.' : _jsxs(_Fragment, { children: [shown.length === 1 ? 'איסוף אחד' : `${shown.length} איסופים`, " \u00B7 ", unpaid === 0 ? 'הכול שולם' : `${unpaid} לא שולמו`, " \u00B7 ", prepUnits === 0 ? 'אין מה להכין' : `להכין ${prepUnits} יחידות`] })] }), overdue.length > 0 && (_jsxs("p", { className: "card wd-warn", children: [overdue.length === 1 ? 'הזמנה אחת' : `${overdue.length} הזמנות`, " \u05DE\u05DE\u05D5\u05E2\u05D3 \u05E9\u05DB\u05D1\u05E8 \u05E2\u05D1\u05E8 \u05E2\u05D3\u05D9\u05D9\u05DF \u05DC\u05D0 \u05E1\u05D5\u05DE\u05E0\u05D5 \u05DB\u05E0\u05D0\u05E1\u05E4\u05D5. ", _jsx("a", { href: "#/admin/orders", children: "\u05DC\u05E0\u05D9\u05D4\u05D5\u05DC \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA" })] })), _jsxs("div", { className: "wd-grid", children: [_jsxs("div", { className: "wd-side", children: [_jsx(QtyTable, { id: "wd-prep", title: "\u05E0\u05D5\u05EA\u05E8 \u05DC\u05D4\u05DB\u05D9\u05DF", rows: totals(prep), empty: "\u05D0\u05D9\u05DF \u05DE\u05D4 \u05DC\u05D4\u05DB\u05D9\u05DF \u05D1\u05EA\u05E7\u05D5\u05E4\u05D4 \u05D4\u05D6\u05D5." }), _jsx(QtyTable, { id: "wd-ready", title: "\u05DE\u05D5\u05DB\u05DF \u05D5\u05DE\u05DE\u05EA\u05D9\u05DF \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3", rows: totals(ready), empty: "\u05D0\u05D9\u05DF \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05DE\u05D5\u05DB\u05E0\u05D5\u05EA." })] }), _jsxs("section", { className: "wd-list", "aria-labelledby": "wd-list-title", children: [_jsx("h2", { id: "wd-list-title", children: "\u05D0\u05D9\u05E1\u05D5\u05E4\u05D9\u05DD" }), shown.length === 0 && _jsxs("p", { className: "card", children: ["\u05D0\u05D9\u05DF \u05D0\u05D9\u05E1\u05D5\u05E4\u05D9\u05DD ", lead, "."] }), [...days.entries()].map(([day, list]) => (_jsxs("div", { className: "wd-day", children: [period === 'week' && _jsx("h3", { children: dayTitle(list[0].pickup_at) }), _jsx("ul", { className: "wd-orders", children: list.map(o => {
                                                                const m = msg[o.id];
                                                                const units = o.items.reduce((s, it) => s + it.quantity, 0);
                                                                return (_jsxs("li", { className: `card wd-order${open === o.id ? ' open' : ''}`, children: [_jsxs("div", { className: "wd-row", children: [_jsx("span", { className: "wd-time", children: time(o.pickup_at) }), _jsxs("span", { className: "wd-who", children: [_jsx("strong", { children: _jsx("bdi", { children: o.pickup_name }) }), " ", _jsxs("bdi", { dir: "ltr", children: ["#", o.id] }), " \u00B7 ", units, " \u05D9\u05D7\u05D9\u05D3\u05D5\u05EA"] }), _jsxs("span", { className: "wd-pills", children: [_jsx("span", { className: `pill st-${o.status}`, children: statusLabel[o.status] }), o.payment_status === 'paid' ? _jsx("span", { className: "pill paid", children: "\u05E9\u05D5\u05DC\u05DD" }) : _jsx("span", { className: "pill sold", children: "\u05DC\u05D0 \u05E9\u05D5\u05DC\u05DD" })] }), _jsx("button", { type: "button", className: "secondary", "data-pack": o.id, "aria-expanded": open === o.id, "aria-controls": `pack-${o.id}`, "aria-label": `כרטיס אריזה: ${o.pickup_name} #${o.id}`, onClick: () => setOpen(open === o.id ? null : o.id), children: open === o.id ? 'סגירה' : 'כרטיס אריזה' })] }), open === o.id && (_jsxs("div", { id: `pack-${o.id}`, className: "wd-body", children: [_jsx(PackingCard, { o: o }), _jsxs("div", { className: "actions", children: [toPrepare(o) && (_jsx("button", { type: "button", onClick: () => void markReady(o), disabled: busy === o.id, children: busy === o.id ? 'שומרת…' : 'סימון כמוכנה' })), _jsx("a", { className: "link-btn", href: "#/admin/orders", children: "\u05DC\u05E0\u05D9\u05D4\u05D5\u05DC \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4" })] })] })), _jsx("p", { className: "save-status", role: "status", children: m?.text && _jsx("span", { className: m.ok ? '' : 'field-error', children: m.text }) })] }, o.id));
                                                            }) })] }, day)))] })] })] }))] }), shown.length > 0 && (_jsx("div", { className: "wd-print", "aria-hidden": "true", children: [...shown].sort((a, b) => a.pickup_at.localeCompare(b.pickup_at) || a.id - b.id).map(o => _jsx(PackingCard, { o: o }, o.id)) }))] }) }));
}
