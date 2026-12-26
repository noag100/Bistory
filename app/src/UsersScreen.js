import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { configError, supabase } from './supabase';
import AdminLayout from './AdminHeader';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logError } from './lib/error-logging/log-error';
import { logEvent } from './lib/log-event';
import { loadRole, useSession } from './useSession';
const roleLabel = { pastry_chef: 'קונדיטורית', customer: 'לקוחה' };
const roles = ['customer', 'pastry_chef'];
const COLS = 'id,email,full_name,role,is_active,created_at';
const emailOk = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
/** הקישור שהיא שולחת בעצמה: קונדיטורית נכנסת ישר לניהול, לקוחה לדף הבית */
const inviteLink = (role) => `${window.location.origin}/${role === 'pastry_chef' ? '#/admin/orders' : ''}`;
/** הודעה בעברית לשגיאה מהמסד */
function dbError(error, op) {
    if (!error)
        return 'לא נשמר. ייתכן שאין לך הרשאה לפעולה הזו.';
    const known = error.message?.includes('last_owner') ? 'צריך להישאר לפחות קונדיטורית פעילה אחת.'
        : error.code === '23505' ? 'המייל הזה כבר ברשימה.'
            : error.code === '42501' ? 'אין לך הרשאה לפעולה הזו.'
                : null;
    if (!known)
        return `לא נשמר. ${friendlyErrorText(error, { source: 'users_screen', action: 'other', context: { op } })}`;
    // הודעה ברורה שכבר יש: נשארת, והשגיאה עצמה נרשמת ביומן כאזהרה
    void logError({ source: 'users_screen', level: 'warning', error, context: { op } });
    return known;
}
/** איך משתמשת נקראת ביומן הפעולות: השם, ואם אין, המספר שלה ברשימה (בלי המייל) */
const who = (u) => u.full_name || `משתמשת #${u.id}`;
export default function UsersScreen() {
    const { session } = useSession();
    const myEmail = (session?.user.email ?? '').toLowerCase();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(configError);
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setLoadError(null);
        const { data, error } = await supabase.from('allowed_users').select(COLS).order('id');
        if (error)
            setLoadError(friendlyErrorText(error, { source: 'users_screen', action: 'load', what: 'את רשימת המשתמשות' }));
        else
            setUsers((data ?? []));
        setLoading(false);
    }, []);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    // הוספה
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [role, setRole] = useState('customer');
    const [tried, setTried] = useState(false);
    const [adding, setAdding] = useState(false);
    const [addError, setAddError] = useState('');
    const [invite, setInvite] = useState(null);
    const [copied, setCopied] = useState(false);
    const clean = email.trim().toLowerCase();
    const emailErr = !clean ? 'צריך למלא מייל.' : !emailOk(clean) ? 'כתובת המייל לא תקינה.' : null;
    const existing = users.find(u => u.email === clean);
    const add = async () => {
        setTried(true);
        setAddError('');
        if (emailErr || existing || !supabase)
            return;
        setAdding(true);
        const { data, error } = await supabase.from('allowed_users')
            .insert({ email: clean, full_name: name.trim() || null, role }).select(COLS).single();
        setAdding(false);
        if (error || !data) {
            setAddError(dbError(error, 'add'));
            return;
        }
        const u = data;
        void logEvent('admin_action', { table: 'allowed_users', record_id: u.id, what: `נוספה משתמשת: ${who(u)}, ${roleLabel[u.role]}` });
        setUsers(list => [...list, u]);
        setEmail('');
        setName('');
        setRole('customer');
        setTried(false);
        setInvite(u);
        setCopied(false);
        window.setTimeout(() => document.getElementById('invite-box')?.focus(), 0);
    };
    const copy = async (link) => {
        try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
        }
        catch {
            // בלי הרשאה להעתקה: מסמנים את הקישור, והיא מעתיקה ב־Ctrl+C
            const el = document.getElementById('invite-link');
            el?.focus();
            el?.select();
        }
    };
    // שינוי בשורה: סוג, הורדת גישה והחזרה
    const [roleDraft, setRoleDraft] = useState({});
    const [busy, setBusy] = useState(null);
    const [confirmOff, setConfirmOff] = useState(null);
    const [msg, setMsg] = useState({});
    const change = async (u, patch, okText) => {
        if (!supabase)
            return;
        setBusy(u.id);
        setMsg(m => ({ ...m, [u.id]: { ok: true, text: '' } }));
        const { data, error } = await supabase.from('allowed_users').update(patch).eq('id', u.id).select(COLS);
        setBusy(null);
        const row = (data ?? [])[0];
        // שינוי שהכללים מסתירים לא מחזיר שגיאה, אלא אפס שורות
        if (error || !row) {
            setMsg(m => ({ ...m, [u.id]: { ok: false, text: dbError(error, 'change') } }));
            return;
        }
        void logEvent('admin_action', {
            table: 'allowed_users', record_id: row.id, fields: Object.keys(patch),
            what: patch.is_active === false ? `הגישה הורדה: ${who(row)}` : patch.is_active ? `הגישה הוחזרה: ${who(row)}` : `הסוג עודכן: ${who(row)}, ${roleLabel[row.role]}`,
        });
        setUsers(list => list.map(x => (x.id === row.id ? row : x)));
        setRoleDraft(d => { const n = { ...d }; delete n[row.id]; return n; });
        setConfirmOff(null);
        setMsg(m => ({ ...m, [u.id]: { ok: true, text: okText } }));
        // שינוי שלה עצמה: בודקים שוב את התפקיד שלה
        if (row.email === myEmail)
            void loadRole(session?.user.id ?? null);
    };
    const active = users.filter(u => u.is_active).length;
    return (_jsx(AdminLayout, { current: "#/admin/users", children: _jsxs("main", { id: "main-content", tabIndex: -1, children: [_jsx("h1", { children: "\u05DE\u05E9\u05EA\u05DE\u05E9\u05D5\u05EA" }), _jsx("p", { className: "notice", role: "note", children: "\u05D4\u05DE\u05E1\u05DA \u05E4\u05EA\u05D5\u05D7 \u05E8\u05E7 \u05DC\u05E7\u05D5\u05E0\u05D3\u05D9\u05D8\u05D5\u05E8\u05D9\u05EA. \u05DC\u05E7\u05D5\u05D7\u05D4 \u05E9\u05DC\u05D0 \u05D1\u05E8\u05E9\u05D9\u05DE\u05D4 \u05E0\u05DB\u05E0\u05E1\u05EA \u05DB\u05E8\u05D2\u05D9\u05DC \u05E2\u05DD Google. \u05DB\u05D0\u05DF \u05DE\u05D6\u05DE\u05D9\u05E0\u05D9\u05DD, \u05E7\u05D5\u05D1\u05E2\u05D9\u05DD \u05E1\u05D5\u05D2, \u05D5\u05DE\u05D5\u05E8\u05D9\u05D3\u05D9\u05DD \u05D2\u05D9\u05E9\u05D4." }), _jsx("p", { className: "small", children: "\u05E7\u05D5\u05E0\u05D3\u05D9\u05D8\u05D5\u05E8\u05D9\u05EA \u05E8\u05D5\u05D0\u05D4 \u05D0\u05EA \u05DB\u05DC \u05DE\u05E1\u05DB\u05D9 \u05D4\u05E0\u05D9\u05D4\u05D5\u05DC. \u05DC\u05E7\u05D5\u05D7\u05D4 \u05E9\u05D4\u05D5\u05E8\u05D3\u05D4 \u05DC\u05D4 \u05D4\u05D2\u05D9\u05E9\u05D4 \u05E8\u05D5\u05D0\u05D4 \"\u05D0\u05D9\u05DF \u05DC\u05DA \u05D2\u05D9\u05E9\u05D4 \u05DC\u05DE\u05E2\u05E8\u05DB\u05EA \u05D4\u05D6\u05D5\". \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05E4\u05D5\u05E2\u05DC \u05DE\u05D4\u05E4\u05E2\u05DD \u05D4\u05D1\u05D0\u05D4 \u05E9\u05D4\u05D9\u05D0 \u05E4\u05D5\u05E0\u05D4 \u05DC\u05DE\u05E2\u05E8\u05DB\u05EA. \u05DE\u05E9\u05EA\u05DE\u05E9\u05D5\u05EA \u05DC\u05D0 \u05E0\u05DE\u05D7\u05E7\u05D5\u05EA: \u05DE\u05D5\u05E8\u05D9\u05D3\u05D9\u05DD \u05D2\u05D9\u05E9\u05D4, \u05D5\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D7\u05D6\u05D9\u05E8." }), _jsxs("section", { className: "card add-card", "aria-labelledby": "add-user-title", children: [_jsx("h2", { id: "add-user-title", children: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05DE\u05E9\u05EA\u05DE\u05E9\u05EA" }), _jsxs("label", { htmlFor: "u-email", children: ["\u05DE\u05D9\u05D9\u05DC", _jsx("span", { "aria-hidden": "true", children: " *" })] }), _jsx("input", { id: "u-email", type: "email", dir: "ltr", autoComplete: "off", value: email, required: true, "aria-invalid": tried && (emailErr || existing) ? true : undefined, "aria-describedby": "u-email-err", onChange: e => { setEmail(e.target.value); setAddError(''); } }), _jsxs("p", { id: "u-email-err", className: "field-error", "aria-live": "polite", children: [tried && emailErr, !emailErr && existing && _jsxs(_Fragment, { children: ["\u05D4\u05DE\u05D9\u05D9\u05DC \u05D4\u05D6\u05D4 \u05DB\u05D1\u05E8 \u05D1\u05E8\u05E9\u05D9\u05DE\u05D4", existing.is_active ? '.' : ', והגישה שלה הורדה. '] }), !emailErr && existing && !existing.is_active && (_jsx("button", { type: "button", className: "link-btn", disabled: busy === existing.id, onClick: () => void change(existing, { is_active: true }, 'הגישה הוחזרה.'), children: "\u05DC\u05D4\u05D7\u05D6\u05D9\u05E8 \u05DC\u05D4 \u05D2\u05D9\u05E9\u05D4" }))] }), _jsxs("div", { className: "two", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "u-name", children: "\u05E9\u05DD (\u05DC\u05D0 \u05D7\u05D5\u05D1\u05D4)" }), _jsx("input", { id: "u-name", type: "text", value: name, onChange: e => setName(e.target.value) })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "u-role", children: "\u05E1\u05D5\u05D2" }), _jsx("select", { id: "u-role", className: "u-select", value: role, onChange: e => setRole(e.target.value), children: roles.map(r => _jsx("option", { value: r, children: roleLabel[r] }, r)) })] })] }), _jsx("div", { className: "actions", children: _jsx("button", { type: "button", onClick: () => void add(), disabled: adding, children: adding ? 'מוסיפה…' : 'הוספה' }) }), addError && _jsx("p", { className: "field-error", role: "alert", children: addError })] }), invite && (_jsxs("section", { id: "invite-box", tabIndex: -1, className: "card add-card notice-ok", "aria-labelledby": "invite-title", children: [_jsxs("h2", { id: "invite-title", children: ["\u05E0\u05D5\u05E1\u05E4\u05D4: ", _jsx("bdi", { dir: "ltr", children: invite.email })] }), _jsx("p", { children: "\u05E9\u05DC\u05D7\u05D9 \u05DC\u05D4 \u05D0\u05EA \u05D4\u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC\u05DE\u05E2\u05E8\u05DB\u05EA. \u05D4\u05D9\u05D0 \u05E0\u05DB\u05E0\u05E1\u05EA \u05E2\u05DD \u05D7\u05E9\u05D1\u05D5\u05DF Google \u05E9\u05DC \u05D4\u05DE\u05D9\u05D9\u05DC \u05D4\u05D6\u05D4." }), _jsx("label", { htmlFor: "invite-link", children: "\u05D4\u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC\u05DE\u05E2\u05E8\u05DB\u05EA" }), _jsxs("div", { className: "row", children: [_jsx("input", { id: "invite-link", type: "text", dir: "ltr", readOnly: true, value: inviteLink(invite.role), onFocus: e => e.target.select() }), _jsx("button", { type: "button", onClick: () => void copy(inviteLink(invite.role)), children: "\u05D4\u05E2\u05EA\u05E7\u05D4" })] }), _jsx("p", { className: "small", role: "status", children: copied ? 'הקישור הועתק.' : '' }), _jsx("p", { className: "small", children: "\u05DB\u05E9\u05E0\u05D7\u05D1\u05E8 \u05E9\u05D9\u05E8\u05D5\u05EA \u05DE\u05D9\u05D9\u05DC\u05D9\u05DD, \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05EA\u05E6\u05D0 \u05D1\u05DE\u05D9\u05D9\u05DC." }), _jsx("button", { type: "button", className: "secondary", onClick: () => setInvite(null), children: "\u05E1\u05D2\u05D9\u05E8\u05D4" })] })), _jsxs("h2", { children: ["\u05D1\u05E8\u05E9\u05D9\u05DE\u05D4 (", users.length, ") \u00B7 \u05E4\u05E2\u05D9\u05DC\u05D5\u05EA: ", active] }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05E8\u05E9\u05D9\u05DE\u05D4 \u05DE\u05D4\u05DE\u05E1\u05D3\u2026" }), loadError && (_jsxs("div", { className: "card error", role: "alert", children: [_jsx("p", { children: loadError }), supabase && _jsx("button", { onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !loadError && users.length === 0 && _jsx("p", { className: "card", children: "\u05D0\u05D9\u05DF \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05E9\u05EA\u05DE\u05E9\u05D5\u05EA \u05D1\u05E8\u05E9\u05D9\u05DE\u05D4." }), _jsx("ul", { className: "olist", children: users.map(u => {
                        const draft = roleDraft[u.id] ?? u.role;
                        const m = msg[u.id];
                        const me = u.email === myEmail;
                        return (_jsxs("li", { className: `card order${u.is_active ? '' : ' hidden-item'}`, children: [_jsx("div", { className: "d-head", children: _jsxs("div", { className: "d-main", children: [_jsxs("h3", { className: "u-title", children: [_jsx("bdi", { dir: "ltr", children: u.email }), me && _jsx("span", { className: "small", children: " (\u05D0\u05EA)" })] }), _jsxs("p", { className: "d-meta", children: [u.full_name && _jsxs(_Fragment, { children: [u.full_name, _jsx("span", { "aria-hidden": "true", children: " \u00B7 " })] }), roleLabel[u.role], _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), _jsx("span", { className: `pill${u.is_active ? ' paid' : ' sold'}`, children: u.is_active ? 'פעילה' : 'הגישה הורדה' })] })] }) }), _jsx("label", { htmlFor: `role-${u.id}`, children: "\u05E1\u05D5\u05D2" }), _jsxs("div", { className: "row", children: [_jsx("select", { id: `role-${u.id}`, value: draft, onChange: e => setRoleDraft(d => ({ ...d, [u.id]: e.target.value })), children: roles.map(r => _jsx("option", { value: r, children: roleLabel[r] }, r)) }), _jsx("button", { disabled: busy === u.id || draft === u.role, onClick: () => void change(u, { role: draft }, `הסוג עודכן: ${roleLabel[draft]}.`), children: busy === u.id ? 'שומרת…' : 'עדכון סוג' })] }), _jsx("div", { className: "actions", children: u.is_active ? (confirmOff !== u.id && (_jsx("button", { className: "secondary danger", "data-off": u.id, disabled: busy === u.id, onClick: () => { setConfirmOff(u.id); window.setTimeout(() => document.querySelector(`[data-confirm-off="${u.id}"]`)?.focus(), 0); }, children: "\u05D4\u05D5\u05E8\u05D3\u05EA \u05D2\u05D9\u05E9\u05D4" }))) : (_jsx("button", { className: "secondary", disabled: busy === u.id, onClick: () => void change(u, { is_active: true }, 'הגישה הוחזרה.'), children: busy === u.id ? 'שומרת…' : 'החזרת גישה' })) }), confirmOff === u.id && (_jsxs("div", { className: "warn-box confirm", role: "alertdialog", "aria-labelledby": `off-${u.id}`, children: [_jsxs("p", { id: `off-${u.id}`, children: [_jsxs("strong", { children: ["\u05DC\u05D4\u05D5\u05E8\u05D9\u05D3 \u05D0\u05EA \u05D4\u05D2\u05D9\u05E9\u05D4 \u05E9\u05DC ", _jsx("bdi", { dir: "ltr", children: u.email }), "?"] }), ' ', me
                                                    ? 'זה החשבון שלך: מיד אחרי זה לא תוכלי להיכנס לניהול.'
                                                    : u.role === 'pastry_chef' ? 'היא לא תוכל להיכנס לניהול.' : 'היא תראה "אין לך גישה למערכת הזו".', ' ', "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D7\u05D6\u05D9\u05E8 \u05D0\u05D7\u05E8 \u05DB\u05DA."] }), _jsxs("div", { className: "actions", children: [_jsx("button", { className: "danger-solid", "data-confirm-off": u.id, disabled: busy === u.id, onClick: () => void change(u, { is_active: false }, 'הגישה הורדה.'), children: busy === u.id ? 'שומרת…' : 'כן, להוריד' }), _jsx("button", { className: "secondary", onClick: () => { setConfirmOff(null); window.setTimeout(() => document.querySelector(`[data-off="${u.id}"]`)?.focus(), 0); }, children: "\u05D7\u05D6\u05E8\u05D4" })] })] })), _jsx("p", { className: "save-status", role: "status", children: m?.text && _jsx("span", { className: m.ok ? '' : 'field-error', children: m.text }) })] }, u.id));
                    }) })] }) }));
}
