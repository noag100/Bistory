import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import AdminLayout from './AdminHeader';
import { configError, supabase } from './supabase';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logEvent } from './lib/log-event';
import { cleanSearch, logTime, periodRange, periods } from './lib/log-format';
const PAGE = 50;
const levelLabel = { error: 'שגיאה', warning: 'אזהרה' };
export default function ErrorLogScreen() {
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(configError);
    const [open, setOpen] = useState(null);
    const [notice, setNotice] = useState('');
    const [confirm, setConfirm] = useState(null);
    const [busy, setBusy] = useState(false);
    const [period, setPeriod] = useState('30');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [level, setLevel] = useState('');
    const [source, setSource] = useState('');
    const [text, setText] = useState('');
    const [applied, setApplied] = useState({ source: '', text: '' });
    const [page, setPage] = useState(0);
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setLoadError(null);
        let q = supabase.from('error_log').select('*', { count: 'exact' });
        const { gte, lt } = periodRange(period, from, to);
        if (gte)
            q = q.gte('created_at', gte);
        if (lt)
            q = q.lt('created_at', lt);
        if (level)
            q = q.eq('level', level);
        const src = cleanSearch(applied.source);
        if (src)
            q = q.ilike('source', `%${src}%`);
        const t = cleanSearch(applied.text);
        if (t)
            q = q.ilike('error_message', `%${t}%`);
        const { data, error, count } = await q.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
        if (error)
            setLoadError(friendlyErrorText(error, { source: 'error_log_screen', action: 'load', what: 'את יומן השגיאות' }));
        else {
            setRows((data ?? []));
            setTotal(count ?? 0);
        }
        setLoading(false);
    }, [period, from, to, level, applied, page]);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    const reset = () => { setPeriod('30'); setFrom(''); setTo(''); setLevel(''); setSource(''); setText(''); setApplied({ source: '', text: '' }); setPage(0); };
    const remove = async (r) => {
        if (!supabase)
            return;
        setBusy(true);
        const { data, error } = await supabase.from('error_log').delete().eq('id', r.id).select('id');
        setBusy(false);
        setConfirm(null);
        if (error || !data?.length) {
            setNotice(error ? `לא נמחק. ${friendlyErrorText(error, { source: 'error_log_screen', action: 'other', context: { op: 'delete' } })}` : 'לא נמחק. נסי שוב בעוד רגע.');
            return;
        }
        void logEvent('admin_action', { table: 'error_log', record_id: r.id, what: `נמחקה שורה מיומן השגיאות: ${r.source}` });
        setNotice('השורה נמחקה.');
        void load();
    };
    const removeOld = async () => {
        if (!supabase)
            return;
        setBusy(true);
        const before = new Date(Date.now() - 30 * 86400_000).toISOString();
        const { data, error } = await supabase.from('error_log').delete().lt('created_at', before).select('id');
        setBusy(false);
        setConfirm(null);
        if (error) {
            setNotice(`לא נמחק. ${friendlyErrorText(error, { source: 'error_log_screen', action: 'other', context: { op: 'delete_old' } })}`);
            return;
        }
        const n = data?.length ?? 0;
        if (n > 0)
            void logEvent('admin_action', { table: 'error_log', what: `ניקוי יומן השגיאות: נמחקו ${n} שורות מלפני יותר מ־30 יום` });
        setNotice(n > 0 ? `נמחקו ${n} שורות ישנות.` : 'אין שורות מלפני יותר מ־30 יום.');
        setPage(0);
        void load();
    };
    const first = total === 0 ? 0 : page * PAGE + 1;
    const last = Math.min(total, page * PAGE + PAGE);
    const pages = Math.max(1, Math.ceil(total / PAGE));
    return (_jsx(AdminLayout, { current: "#/admin/errors", children: _jsxs("main", { id: "main-content", tabIndex: -1, className: "logs", children: [_jsx("h1", { children: "\u05D9\u05D5\u05DE\u05DF \u05E9\u05D2\u05D9\u05D0\u05D5\u05EA" }), _jsx("p", { className: "small", children: "\u05DE\u05D4 \u05E0\u05DB\u05E9\u05DC \u05D1\u05DE\u05E2\u05E8\u05DB\u05EA, \u05D0\u05D9\u05E4\u05D4 \u05D5\u05DE\u05EA\u05D9, \u05D2\u05DD \u05DB\u05E9\u05D0\u05E3 \u05D0\u05D7\u05EA \u05DC\u05D0 \u05E8\u05D0\u05EA\u05D4. \u05E0\u05E8\u05E9\u05DE\u05D5\u05EA \u05E8\u05E7 \u05E9\u05D2\u05D9\u05D0\u05D5\u05EA \u05DE\u05D4\u05D0\u05EA\u05E8 \u05D1\u05D0\u05D5\u05D5\u05D9\u05E8. \u05D4\u05DE\u05E1\u05DA \u05D4\u05D6\u05D4 \u05DC\u05D0 \u05D1\u05EA\u05E4\u05E8\u05D9\u05D8, \u05D1\u05DB\u05D5\u05D5\u05E0\u05D4." }), _jsxs("form", { className: "card log-filters", onSubmit: e => { e.preventDefault(); setApplied({ source, text }); setPage(0); }, "aria-label": "\u05E1\u05D9\u05E0\u05D5\u05DF \u05D4\u05D9\u05D5\u05DE\u05DF", children: [_jsx("div", { className: "tabs", role: "group", "aria-label": "\u05EA\u05D0\u05E8\u05D9\u05DB\u05D9\u05DD", children: periods.map(p => (_jsx("button", { type: "button", className: period === p.key ? '' : 'secondary', "aria-pressed": period === p.key, onClick: () => { setPeriod(p.key); setPage(0); }, children: p.label }, p.key))) }), period === 'custom' && (_jsxs("div", { className: "two", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "err-from", children: "\u05DE\u05EA\u05D0\u05E8\u05D9\u05DA" }), _jsx("input", { id: "err-from", type: "date", value: from, onChange: e => { setFrom(e.target.value); setPage(0); } })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "err-to", children: "\u05E2\u05D3 \u05EA\u05D0\u05E8\u05D9\u05DA" }), _jsx("input", { id: "err-to", type: "date", value: to, min: from || undefined, onChange: e => { setTo(e.target.value); setPage(0); } })] })] })), _jsxs("div", { className: "log-filter-grid", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "err-level", children: "\u05E8\u05DE\u05D4" }), _jsxs("select", { className: "u-select", id: "err-level", value: level, onChange: e => { setLevel(e.target.value); setPage(0); }, children: [_jsx("option", { value: "", children: "\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA \u05D5\u05D0\u05D6\u05D4\u05E8\u05D5\u05EA" }), _jsx("option", { value: "error", children: "\u05E9\u05D2\u05D9\u05D0\u05D4" }), _jsx("option", { value: "warning", children: "\u05D0\u05D6\u05D4\u05E8\u05D4" })] })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "err-source", children: "\u05DE\u05E7\u05D5\u05E8" }), _jsx("input", { id: "err-source", type: "search", dir: "ltr", value: source, onChange: e => setSource(e.target.value), placeholder: "window_error" })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "err-text", children: "\u05D7\u05D9\u05E4\u05D5\u05E9 \u05D1\u05D4\u05D5\u05D3\u05E2\u05D4" }), _jsxs("div", { className: "log-search", children: [_jsx("input", { id: "err-text", type: "search", value: text, onChange: e => setText(e.target.value) }), _jsx("button", { type: "submit", children: "\u05D7\u05D9\u05E4\u05D5\u05E9" })] })] })] }), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "button", className: "secondary", onClick: reset, children: "\u05E0\u05D9\u05E7\u05D5\u05D9 \u05D4\u05E1\u05D9\u05E0\u05D5\u05DF" }), confirm === 'old' ? (_jsxs(_Fragment, { children: [_jsx("span", { children: "\u05DC\u05DE\u05D7\u05D5\u05E7 \u05D0\u05EA \u05DB\u05DC \u05D4\u05E9\u05D5\u05E8\u05D5\u05EA \u05DE\u05DC\u05E4\u05E0\u05D9 \u05D9\u05D5\u05EA\u05E8 \u05DE\u05BE30 \u05D9\u05D5\u05DD? \u05D1\u05D8\u05D5\u05D7?" }), _jsx("button", { type: "button", onClick: () => void removeOld(), disabled: busy, children: "\u05DB\u05DF, \u05DC\u05DE\u05D7\u05D5\u05E7" }), _jsx("button", { type: "button", className: "secondary", onClick: () => setConfirm(null), disabled: busy, children: "\u05D1\u05D9\u05D8\u05D5\u05DC" })] })) : (_jsx("button", { type: "button", className: "secondary", onClick: () => { setConfirm('old'); setNotice(''); }, children: "\u05E0\u05D9\u05E7\u05D5\u05D9 \u05E9\u05D5\u05E8\u05D5\u05EA \u05D9\u05E9\u05E0\u05D5\u05EA" }))] })] }), _jsx("div", { role: "status", "aria-live": "polite", children: notice && _jsx("p", { className: "notice-ok", children: notice }) }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05D9\u05D5\u05DE\u05DF\u2026" }), loadError && (_jsxs("div", { className: "card error", role: "alert", children: [_jsx("p", { children: loadError }), supabase && _jsx("button", { type: "button", onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !loadError && (_jsx("p", { className: "small", children: total === 0 ? 'אין שגיאות לסינון הזה.' : `מציג ${first}–${last} מתוך ${total} רשומות` })), _jsx("ul", { className: "olist", children: !loading && !loadError && rows.map(r => {
                        const isOpen = open === r.id;
                        return (_jsxs("li", { className: "card order", children: [_jsxs("div", { className: "d-head", children: [_jsxs("div", { className: "d-main", children: [_jsxs("p", { className: "log-line", children: [_jsx("span", { className: "log-time", dir: "ltr", children: logTime(r.created_at) }), _jsx("span", { className: `pill ${r.level === 'error' ? 'ev-orange' : 'ev-gray'}`, children: levelLabel[r.level] }), _jsx("bdi", { dir: "ltr", className: "log-who", children: r.source })] }), _jsx("p", { className: "d-meta", children: _jsx("bdi", { children: r.error_message.length > 160 ? `${r.error_message.slice(0, 160)}…` : r.error_message }) })] }), _jsx("button", { type: "button", className: "secondary", "aria-expanded": isOpen, "aria-controls": `err-${r.id}`, onClick: () => { setOpen(isOpen ? null : r.id); setConfirm(null); }, children: isOpen ? 'סגירה' : 'פרטים' })] }), isOpen && (_jsxs("div", { className: "d-body", id: `err-${r.id}`, children: [_jsxs("p", { className: "small", children: ["\u05DE\u05D9 \u05D4\u05D9\u05D9\u05EA\u05D4 \u05DE\u05D7\u05D5\u05D1\u05E8\u05EA: ", r.user_name_snapshot ?? 'לא ידוע'] }), _jsx("pre", { dir: "ltr", className: "log-pre", children: [
                                                `url: ${r.url ?? '-'}`,
                                                `type: ${r.error_type ?? '-'}`,
                                                `browser: ${r.user_agent ?? '-'}`,
                                                '',
                                                r.error_message,
                                                '',
                                                r.stack_trace ?? '',
                                                r.context ? `\ncontext: ${JSON.stringify(r.context, null, 2)}` : '',
                                            ].join('\n') }), confirm === r.id ? (_jsxs("p", { className: "actions", children: [_jsx("span", { children: "\u05DC\u05DE\u05D7\u05D5\u05E7 \u05D0\u05EA \u05D4\u05E9\u05D5\u05E8\u05D4? \u05D1\u05D8\u05D5\u05D7?" }), _jsx("button", { type: "button", onClick: () => void remove(r), disabled: busy, children: "\u05DB\u05DF, \u05DC\u05DE\u05D7\u05D5\u05E7" }), _jsx("button", { type: "button", className: "secondary", onClick: () => setConfirm(null), disabled: busy, children: "\u05D1\u05D9\u05D8\u05D5\u05DC" })] })) : (_jsx("button", { type: "button", className: "secondary", onClick: () => { setConfirm(r.id); setNotice(''); }, children: "\u05DE\u05D7\u05D9\u05E7\u05EA \u05D4\u05E9\u05D5\u05E8\u05D4" }))] }))] }, r.id));
                    }) }), total > PAGE && (_jsxs("nav", { className: "log-pages", "aria-label": "\u05E2\u05DE\u05D5\u05D3\u05D9\u05DD", children: [_jsx("button", { type: "button", className: "secondary", disabled: page === 0 || loading, onClick: () => setPage(p => p - 1), children: "\u05D4\u05E7\u05D5\u05D3\u05DD" }), _jsxs("span", { children: ["\u05E2\u05DE\u05D5\u05D3 ", page + 1, " \u05DE\u05EA\u05D5\u05DA ", pages] }), _jsx("button", { type: "button", className: "secondary", disabled: page + 1 >= pages || loading, onClick: () => setPage(p => p + 1), children: "\u05D4\u05D1\u05D0" })] }))] }) }));
}
