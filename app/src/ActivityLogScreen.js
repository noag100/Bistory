import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import AdminLayout from './AdminHeader';
import { configError, supabase } from './supabase';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { cleanSearch, logTime, periodRange, periods } from './lib/log-format';
const PAGE = 25;
const eventTypes = [
    { key: 'user_login', label: 'כניסה', tone: 'ev-blue' },
    { key: 'user_logout', label: 'יציאה', tone: 'ev-blue' },
    { key: 'permission_denied', label: 'ניסיון כניסה בלי הרשאה', tone: 'ev-gray' },
    { key: 'record_created', label: 'הוספה', tone: 'ev-green' },
    { key: 'record_updated', label: 'שינוי', tone: 'ev-yellow' },
    { key: 'record_deleted', label: 'מחיקה', tone: 'ev-orange' },
    { key: 'email_sent', label: 'מייל נשלח', tone: 'ev-purple' },
    { key: 'export_generated', label: 'ייצוא', tone: 'ev-gray' },
    { key: 'admin_action', label: 'פעולת ניהול', tone: 'ev-gray' },
];
const typeOf = (k) => eventTypes.find(t => t.key === k) ?? { key: k, label: k, tone: 'ev-gray' };
const roleWords = { pastry_chef: 'קונדיטורית', customer: 'לקוחה' };
export default function ActivityLogScreen() {
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [people, setPeople] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(configError);
    const [open, setOpen] = useState(null);
    // סינון
    const [type, setType] = useState('');
    const [period, setPeriod] = useState('30');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [who, setWho] = useState('');
    const [whoApplied, setWhoApplied] = useState('');
    const [page, setPage] = useState(0);
    // הרשימה של מי שמורשית: כדי להראות שם או תפקיד במקום מייל
    useEffect(() => {
        if (!supabase)
            return;
        void supabase.from('allowed_users').select('email,full_name,role').then(({ data }) => setPeople((data ?? [])));
    }, []);
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setLoadError(null);
        let q = supabase.from('system_logs').select('id,event_type,created_at,metadata', { count: 'exact' });
        if (type)
            q = q.eq('event_type', type);
        const { gte, lt } = periodRange(period, from, to);
        if (gte)
            q = q.gte('created_at', gte);
        if (lt)
            q = q.lt('created_at', lt);
        const s = cleanSearch(whoApplied);
        if (s) {
            const byName = people.filter(p => (p.full_name ?? '').includes(s)).map(p => `metadata->>email.eq.${p.email}`);
            q = q.or([`metadata->>email.ilike.*${s}*`, ...byName].join(','));
        }
        const { data, error, count } = await q.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
        if (error)
            setLoadError(friendlyErrorText(error, { source: 'activity_log_screen', action: 'load', what: 'את יומן הפעולות' }));
        else {
            setRows((data ?? []));
            setTotal(count ?? 0);
        }
        setLoading(false);
    }, [type, period, from, to, whoApplied, page, people]);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    const reset = () => { setType(''); setPeriod('30'); setFrom(''); setTo(''); setWho(''); setWhoApplied(''); setPage(0); };
    const personOf = (r) => {
        const email = typeof r.metadata?.email === 'string' ? r.metadata.email : '';
        const p = people.find(x => x.email === email);
        if (p)
            return _jsx(_Fragment, { children: p.full_name || roleWords[p.role] || p.role });
        return email ? _jsx("bdi", { dir: "ltr", children: email }) : _jsx(_Fragment, { children: "\u05D1\u05DC\u05D9 \u05DB\u05E0\u05D9\u05E1\u05D4" });
    };
    const what = (r) => {
        const t = typeof r.metadata?.what === 'string' ? r.metadata.what : '';
        return t.length > 80 ? `${t.slice(0, 80)}…` : t;
    };
    const first = total === 0 ? 0 : page * PAGE + 1;
    const last = Math.min(total, page * PAGE + PAGE);
    const pages = Math.max(1, Math.ceil(total / PAGE));
    return (_jsx(AdminLayout, { current: "#/admin/logs", children: _jsxs("main", { id: "main-content", tabIndex: -1, className: "logs", children: [_jsx("h1", { children: "\u05D9\u05D5\u05DE\u05DF \u05E4\u05E2\u05D5\u05DC\u05D5\u05EA" }), _jsx("p", { className: "small", children: "\u05DE\u05D9 \u05E2\u05E9\u05EA\u05D4 \u05DE\u05D4 \u05D5\u05DE\u05EA\u05D9: \u05DB\u05E0\u05D9\u05E1\u05D5\u05EA, \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05D5\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05DE\u05E2\u05E8\u05DB\u05EA. \u05E8\u05E7 \u05D0\u05EA \u05E8\u05D5\u05D0\u05D4 \u05D0\u05EA \u05D4\u05D9\u05D5\u05DE\u05DF \u05D4\u05D6\u05D4." }), _jsxs("form", { className: "card log-filters", onSubmit: e => { e.preventDefault(); setWhoApplied(who); setPage(0); }, "aria-label": "\u05E1\u05D9\u05E0\u05D5\u05DF \u05D4\u05D9\u05D5\u05DE\u05DF", children: [_jsxs("div", { className: "log-filter-grid", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "log-type", children: "\u05E1\u05D5\u05D2" }), _jsxs("select", { className: "u-select", id: "log-type", value: type, onChange: e => { setType(e.target.value); setPage(0); }, children: [_jsx("option", { value: "", children: "\u05DB\u05DC \u05D4\u05E1\u05D5\u05D2\u05D9\u05DD" }), eventTypes.map(t => _jsx("option", { value: t.key, children: t.label }, t.key))] })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "log-who", children: "\u05DE\u05D9 \u05E2\u05E9\u05EA\u05D4" }), _jsxs("div", { className: "log-search", children: [_jsx("input", { id: "log-who", type: "search", value: who, onChange: e => setWho(e.target.value), placeholder: "\u05E9\u05DD \u05D0\u05D5 \u05DE\u05D9\u05D9\u05DC" }), _jsx("button", { type: "submit", children: "\u05D7\u05D9\u05E4\u05D5\u05E9" })] })] })] }), _jsx("div", { className: "tabs", role: "group", "aria-label": "\u05EA\u05D0\u05E8\u05D9\u05DB\u05D9\u05DD", children: periods.map(p => (_jsx("button", { type: "button", className: period === p.key ? '' : 'secondary', "aria-pressed": period === p.key, onClick: () => { setPeriod(p.key); setPage(0); }, children: p.label }, p.key))) }), period === 'custom' && (_jsxs("div", { className: "two", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "log-from", children: "\u05DE\u05EA\u05D0\u05E8\u05D9\u05DA" }), _jsx("input", { id: "log-from", type: "date", value: from, onChange: e => { setFrom(e.target.value); setPage(0); } })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "log-to", children: "\u05E2\u05D3 \u05EA\u05D0\u05E8\u05D9\u05DA" }), _jsx("input", { id: "log-to", type: "date", value: to, min: from || undefined, onChange: e => { setTo(e.target.value); setPage(0); } })] })] })), _jsx("button", { type: "button", className: "secondary", onClick: reset, children: "\u05E0\u05D9\u05E7\u05D5\u05D9 \u05D4\u05E1\u05D9\u05E0\u05D5\u05DF" })] }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05D9\u05D5\u05DE\u05DF\u2026" }), loadError && (_jsxs("div", { className: "card error", role: "alert", children: [_jsx("p", { children: loadError }), supabase && _jsx("button", { type: "button", onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !loadError && (_jsx("p", { className: "small", role: "status", children: total === 0 ? 'אין רשומות לסינון הזה.' : `מציג ${first}–${last} מתוך ${total} רשומות` })), _jsx("ul", { className: "olist", children: !loading && !loadError && rows.map(r => {
                        const t = typeOf(r.event_type);
                        const isOpen = open === r.id;
                        return (_jsxs("li", { className: "card order", children: [_jsxs("div", { className: "d-head", children: [_jsxs("div", { className: "d-main", children: [_jsxs("p", { className: "log-line", children: [_jsx("span", { className: "log-time", dir: "ltr", children: logTime(r.created_at) }), _jsx("span", { className: `pill ${t.tone}`, children: t.label }), _jsx("span", { className: "log-who", children: personOf(r) })] }), _jsx("p", { className: "d-meta", children: what(r) })] }), _jsx("button", { type: "button", className: "secondary", "aria-expanded": isOpen, "aria-controls": `log-${r.id}`, onClick: () => setOpen(isOpen ? null : r.id), children: isOpen ? 'סגירה' : 'פרטים' })] }), isOpen && (_jsx("div", { className: "d-body", id: `log-${r.id}`, children: _jsx("pre", { dir: "ltr", className: "log-pre", children: JSON.stringify(r.metadata, null, 2) }) }))] }, r.id));
                    }) }), total > PAGE && (_jsxs("nav", { className: "log-pages", "aria-label": "\u05E2\u05DE\u05D5\u05D3\u05D9\u05DD", children: [_jsx("button", { type: "button", className: "secondary", disabled: page === 0 || loading, onClick: () => setPage(p => p - 1), children: "\u05D4\u05E7\u05D5\u05D3\u05DD" }), _jsxs("span", { children: ["\u05E2\u05DE\u05D5\u05D3 ", page + 1, " \u05DE\u05EA\u05D5\u05DA ", pages] }), _jsx("button", { type: "button", className: "secondary", disabled: page + 1 >= pages || loading, onClick: () => setPage(p => p + 1), children: "\u05D4\u05D1\u05D0" })] }))] }) }));
}
