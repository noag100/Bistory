import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { configError, supabase } from './supabase';
import { CustomerHeader, Footer } from './CustomerHeader';
import { Steps } from './ComingSoon';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logEvent } from './lib/log-event';
import { useSession, userName } from './useSession';
import { BoxArt, money } from './BuildScreen';
import { finishOrder, loadDraft, requestKey } from './boxDraft';
import GreetingCard, { TEMPLATES } from './components/GreetingCard';
const MAX_MESSAGE = 300;
const MAX_NAME = 40;
const dayFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' });
const slotText = (at) => `${dayFmt.format(new Date(at))} · ${timeFmt.format(new Date(at))}`;
/** טלפון ישראלי: ספרות בלבד, 9 או 10, מתחיל ב־0 (או ב־972+) */
const cleanPhone = (p) => {
    let v = p.replace(/[\s\-()]/g, '');
    if (v.startsWith('+972'))
        v = '0' + v.slice(4);
    return v;
};
const phoneOk = (p) => /^0[2-9]\d{7,8}$/.test(cleanPhone(p));
export default function CheckoutScreen() {
    const { session } = useSession();
    const [draft] = useState(loadDraft);
    const [collection, setCollection] = useState(null);
    const [items, setItems] = useState([]);
    const [boxes, setBoxes] = useState([]);
    const [slots, setSlots] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(configError);
    const [withCard, setWithCard] = useState(false);
    const [template, setTemplate] = useState(null);
    const [sender, setSender] = useState('');
    const [recipient, setRecipient] = useState('');
    const [message, setMessage] = useState('');
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [slotId, setSlotId] = useState(null);
    const [errors, setErrors] = useState({});
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState(null);
    const errorBox = useRef(null);
    const [errorTick, setErrorTick] = useState(0);
    // שגיאה מהמסד: הפוקוס עובר להודעה, כדי שקוראת מסך תשמע אותה מיד (גם כשאותה הודעה חוזרת)
    useEffect(() => { if (errorTick)
        errorBox.current?.focus(); }, [errorTick]);
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setLoadError(null);
        const [c, i, b, p, me] = await Promise.all([
            supabase.rpc('catalog_collections'), supabase.rpc('catalog_items'), supabase.rpc('catalog_boxes'),
            supabase.rpc('catalog_pickups'), supabase.rpc('my_profile'),
        ]);
        const failed = [c, i, b, p].find(r => r.error);
        if (failed?.error) {
            setLoadError(friendlyErrorText(failed.error, { source: 'checkout_screen', action: 'load', what: 'את פרטי ההזמנה' }));
            setLoading(false);
            return;
        }
        const col = (c.data ?? []).sort((a, z) => z.starts_on.localeCompare(a.starts_on))[0] ?? null;
        setCollection(col);
        setItems((i.data ?? []).filter(x => x.collection_id === col?.id));
        setBoxes((b.data ?? []).filter(x => x.collection_id === col?.id));
        const open = (p.data ?? []).filter(x => x.collection_id === col?.id).sort((a, z) => a.pickup_at.localeCompare(z.pickup_at));
        setSlots(open);
        if (open.length === 1)
            setSlotId(open[0].id);
        // מילוי מראש: מההזמנה הקודמת (פרופיל), ואם אין, השם מגוגל
        const prof = (me.data ?? [])[0];
        setName(n => n || prof?.name || (session ? userName(session) : ''));
        setPhone(ph => ph || prof?.phone || '');
        setLoading(false);
    }, [session]);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    const byId = new Map(items.map(i => [i.id, i]));
    const counts = new Map();
    draft.order.forEach(id => counts.set(id, (counts.get(id) ?? 0) + 1));
    const readyBox = draft.readyBoxId ? boxes.find(b => b.id === draft.readyBoxId) ?? null : null;
    const price = readyBox ? Number(readyBox.box_price) : draft.order.reduce((s, id) => s + Number(byId.get(id)?.price ?? 0), 0);
    // המארז מוכן לשליחה רק אם הוא מלא, מהקולקציה הפעילה, וכל הקינוחים בו עוד בתפריט
    const boxOk = !!collection && draft.collectionId === collection.id && draft.order.length === draft.size
        && draft.order.every(id => byId.has(id));
    const validate = () => {
        const e = {};
        if (name.trim().length < 2)
            e.name = 'כתבי שם לאיסוף.';
        if (!phoneOk(phone))
            e.phone = 'מספר הטלפון לא נראה תקין. למשל: 050-1234567';
        if (!slotId)
            e.slot = 'בחרי מועד איסוף.';
        if (withCard && !template)
            e.template = 'בחרי תבנית לכרטיס.';
        return e;
    };
    const focusFirst = (e) => {
        const first = ['template', 'name', 'phone', 'slot'].find(k => e[k]);
        const el = first === 'slot' ? document.querySelector('input[name="slot"]')
            : first === 'template' ? document.querySelector('input[name="template"]')
                : first ? document.getElementById(`co-${first}`) : null;
        el?.focus();
    };
    // לחיצה כפולה לא שולחת פעמיים (בודקים מיד, עוד לפני שהמסך מתעדכן)
    const busy = useRef(false);
    const submit = async (ev) => {
        ev.preventDefault();
        if (!supabase || busy.current || !collection)
            return;
        const e = validate();
        setErrors(e);
        setSendError(null);
        if (Object.keys(e).length) {
            focusFirst(e);
            return;
        }
        busy.current = true;
        setSending(true);
        const args = {
            p_request_key: requestKey(),
            p_collection_id: collection.id,
            p_size: draft.size,
            p_items: [...counts].map(([id, quantity]) => ({ id, quantity })),
            p_ready_box_id: readyBox?.id ?? null,
            p_pickup_slot_id: slotId,
            p_pickup_name: name.trim(),
            p_pickup_phone: cleanPhone(phone),
            p_greeting: withCard && template
                ? { template, sender_name: sender.trim(), recipient_name: recipient.trim(), message: message.trim() }
                : null,
        };
        const send = async () => {
            const { data, error } = await supabase.rpc('place_order', args);
            return { row: (data ?? [])[0], error };
        };
        let { row, error } = await send();
        // תשובה שלא הגיעה או נקטעה בדרך (הודעה לא בעברית, כלומר לא בדיקה של המסד): ייתכן שההזמנה כבר נשמרה.
        // שולחות שוב עם אותו מזהה, והמסד מחזיר את ההזמנה שנשמרה, בלי ליצור שנייה
        // חיבור לחשבון שפג (האישור מגוגל תקף לשעה, ולפעמים החידוש ברקע לא קורה): מחדשות אותו לפני השליחה החוזרת
        const expired = (e) => !!e && (/^PGRST30[123]$/.test(e.code ?? '') || /jwt|token is expired/i.test(e.message ?? ''));
        for (let attempt = 0; attempt < 2 && (!row || error) && !/[\u0590-\u05FF]/.test(error?.message ?? ''); attempt++) {
            if (expired(error))
                await supabase.auth.refreshSession();
            else
                await new Promise(r => window.setTimeout(r, 800 * (attempt + 1)));
            ({ row, error } = await send());
        }
        busy.current = false;
        setSending(false);
        if (error || !row) {
            // הודעה ברורה במסך, והפרטים הטכניים ביומן השגיאות (בלי פרטים אישיים)
            setSendError(friendlyErrorText(error ?? 'place_order: לא חזרה הזמנה מהמסד', { source: 'checkout_screen', action: 'other', context: { op: 'place_order' } }));
            setErrorTick(t => t + 1);
            return;
        }
        void logEvent('record_created', { table: 'orders', record_id: row.order_id, what: `הזמנה חדשה ${row.order_id}: מארז ${draft.size} יחידות, ${Number(row.total_price)} ₪${withCard && template ? ', עם כרטיס ברכה' : ''}` });
        finishOrder({ id: row.order_id, total: Number(row.total_price), pickupAt: row.pickup_at, greetingToken: row.greeting_token });
        window.location.hash = '#/order-confirmed';
    };
    const fieldError = (k) => errors[k] && _jsx("p", { id: `co-${k}-err`, className: "field-error", children: errors[k] });
    return (_jsxs(_Fragment, { children: [_jsx(CustomerHeader, { current: "#/checkout" }), _jsxs("main", { id: "main-content", tabIndex: -1, className: "build checkout", children: [_jsx(Steps, { hash: "#/checkout" }), _jsx("h1", { children: "\u05E2\u05D5\u05D3 \u05E8\u05D2\u05E2, \u05D4\u05DE\u05D0\u05E8\u05D6 \u05E9\u05DC\u05DA" }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA\u2026" }), loadError && (_jsxs("div", { className: "card error", role: "alert", children: [_jsxs("p", { children: ["\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05D8\u05E2\u05D5\u05DF. ", loadError] }), supabase && _jsx("button", { onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !loadError && !boxOk && (_jsxs("div", { className: "card", children: [_jsx("p", { children: draft.order.length === 0 ? 'עוד לא הרכבת מארז.' : 'המארז עוד לא מוכן לשליחה. אולי משהו השתנה בתפריט.' }), _jsx("a", { className: "btn", href: "#/build", children: "\u05DC\u05D4\u05E8\u05DB\u05D1\u05EA \u05D4\u05DE\u05D0\u05E8\u05D6" })] })), !loading && !loadError && boxOk && collection && (_jsxs("form", { className: "bx-layout", onSubmit: submit, noValidate: true, children: [_jsxs("div", { className: "bx-main", children: [_jsx("p", { className: "sub", children: collection.name }), _jsxs("section", { "aria-labelledby": "co-ch4", className: "bx-block", children: [_jsxs("h2", { id: "co-ch4", children: [_jsx("span", { className: "bx-ch", children: "\u05E4\u05E8\u05E7 \u05D3\u05F3" }), " \u05D1\u05E8\u05DB\u05D4 \u05D5\u05D0\u05D9\u05E1\u05D5\u05E3"] }), _jsxs("fieldset", { className: "co-set", children: [_jsx("legend", { children: "\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D1\u05E8\u05DB\u05D4" }), _jsx("p", { className: "small", children: "\u05DC\u05D0 \u05D7\u05D5\u05D1\u05D4. \u05DE\u05E7\u05D1\u05DC\u05D9\u05DD \u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D3\u05D9\u05D2\u05D9\u05D8\u05DC\u05D9 \u05E9\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05DC\u05D5\u05D7 \u05DC\u05DE\u05D9 \u05E9\u05EA\u05E8\u05E6\u05D9, \u05D1\u05DC\u05D9 \u05DE\u05D7\u05D9\u05E8 \u05D5\u05D1\u05DC\u05D9 \u05E4\u05E8\u05D8\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3." }), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: withCard, onChange: e => { setWithCard(e.target.checked); setErrors(x => ({ ...x, template: undefined })); } }), "\u05DC\u05D4\u05D5\u05E1\u05D9\u05E3 \u05DB\u05E8\u05D8\u05D9\u05E1 \u05D1\u05E8\u05DB\u05D4"] }), withCard && (_jsxs("div", { className: "co-card", children: [_jsx("div", { role: "radiogroup", "aria-label": "\u05EA\u05D1\u05E0\u05D9\u05EA \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1", "aria-describedby": errors.template ? 'co-template-err' : undefined, className: "co-tpls", children: TEMPLATES.map(t => (_jsxs("label", { className: `co-tpl gc-${t.id}${template === t.id ? ' on' : ''}`, children: [_jsx("input", { type: "radio", name: "template", value: t.id, checked: template === t.id, onChange: () => { setTemplate(t.id); setErrors(x => ({ ...x, template: undefined })); } }), _jsx("span", { className: "co-tpl-mark", "aria-hidden": "true", children: t.mark }), _jsx("span", { children: t.name })] }, t.id))) }), fieldError('template'), _jsxs("div", { className: "two", children: [_jsxs("div", { children: [_jsxs("label", { htmlFor: "co-recipient", children: ["\u05D0\u05DC ", _jsx("span", { className: "small", children: "(\u05DC\u05D0 \u05D7\u05D5\u05D1\u05D4)" })] }), _jsx("input", { id: "co-recipient", type: "text", value: recipient, maxLength: MAX_NAME, onChange: e => setRecipient(e.target.value), autoComplete: "off" })] }), _jsxs("div", { children: [_jsxs("label", { htmlFor: "co-sender", children: ["\u05DE\u05D0\u05EA ", _jsx("span", { className: "small", children: "(\u05DC\u05D0 \u05D7\u05D5\u05D1\u05D4)" })] }), _jsx("input", { id: "co-sender", type: "text", value: sender, maxLength: MAX_NAME, onChange: e => setSender(e.target.value), autoComplete: "off" })] })] }), _jsxs("label", { htmlFor: "co-message", children: ["\u05D4\u05D1\u05E8\u05DB\u05D4 ", _jsx("span", { className: "small", children: "(\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05E9\u05D0\u05D9\u05E8 \u05E8\u05D9\u05E7)" })] }), _jsx("textarea", { id: "co-message", rows: 4, value: message, maxLength: MAX_MESSAGE, "aria-describedby": "co-message-count", onChange: e => setMessage(e.target.value) }), _jsxs("p", { id: "co-message-count", className: "small", children: [message.length, " \u05DE\u05EA\u05D5\u05DA ", MAX_MESSAGE, " \u05EA\u05D5\u05D5\u05D9\u05DD"] }), _jsx(GreetingCard, { template: template, recipient: recipient, sender: sender, message: message, placeholder: template ? 'הברכה שלך תופיע כאן' : 'בחרי תבנית', label: "\u05EA\u05E6\u05D5\u05D2\u05D4 \u05DE\u05E7\u05D3\u05D9\u05DE\u05D4 \u05E9\u05DC \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1" })] }))] }), _jsxs("fieldset", { className: "co-set", children: [_jsx("legend", { children: "\u05E4\u05E8\u05D8\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3" }), _jsx("p", { className: "small", children: "\u05D0\u05D9\u05E1\u05D5\u05E3 \u05E2\u05E6\u05DE\u05D9. \u05D4\u05D8\u05DC\u05E4\u05D5\u05DF \u05E8\u05E7 \u05DC\u05E7\u05D5\u05E0\u05D3\u05D9\u05D8\u05D5\u05E8\u05D9\u05EA, \u05D0\u05DD \u05D9\u05D4\u05D9\u05D4 \u05E6\u05D5\u05E8\u05DA \u05DC\u05EA\u05D0\u05DD." }), _jsxs("div", { className: "two", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "co-name", children: "\u05E9\u05DD \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3" }), _jsx("input", { id: "co-name", type: "text", value: name, maxLength: 60, autoComplete: "name", "aria-invalid": !!errors.name, "aria-describedby": errors.name ? 'co-name-err' : undefined, onChange: e => { setName(e.target.value); setErrors(x => ({ ...x, name: undefined })); } }), fieldError('name')] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "co-phone", children: "\u05D8\u05DC\u05E4\u05D5\u05DF" }), _jsx("input", { id: "co-phone", type: "tel", dir: "ltr", inputMode: "tel", value: phone, maxLength: 16, autoComplete: "tel", "aria-invalid": !!errors.phone, "aria-describedby": errors.phone ? 'co-phone-err' : undefined, onChange: e => { setPhone(e.target.value); setErrors(x => ({ ...x, phone: undefined })); } }), fieldError('phone')] })] })] }), _jsxs("fieldset", { className: "co-set", "aria-describedby": errors.slot ? 'co-slot-err' : 'co-slot-note', children: [_jsx("legend", { children: "\u05DE\u05D5\u05E2\u05D3 \u05D0\u05D9\u05E1\u05D5\u05E3" }), _jsx("p", { id: "co-slot-note", className: "small", children: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05E2\u05D3 48 \u05E9\u05E2\u05D5\u05EA \u05DC\u05E4\u05E0\u05D9 \u05DE\u05D5\u05E2\u05D3 \u05D4\u05D0\u05D9\u05E1\u05D5\u05E3." }), slots.length === 0
                                                        ? _jsx("p", { className: "notice", children: "\u05D0\u05D9\u05DF \u05DB\u05E8\u05D2\u05E2 \u05DE\u05D5\u05E2\u05D3\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3 \u05E4\u05EA\u05D5\u05D7\u05D9\u05DD. \u05DB\u05D3\u05D0\u05D9 \u05DC\u05D7\u05D6\u05D5\u05E8 \u05DE\u05D0\u05D5\u05D7\u05E8 \u05D9\u05D5\u05EA\u05E8." })
                                                        : (_jsx("ul", { className: "co-slots", children: slots.map(s => (_jsx("li", { children: _jsxs("label", { className: `check co-slot${slotId === s.id ? ' on' : ''}`, children: [_jsx("input", { type: "radio", name: "slot", value: s.id, checked: slotId === s.id, onChange: () => { setSlotId(s.id); setErrors(x => ({ ...x, slot: undefined })); } }), slotText(s.pickup_at)] }) }, s.id))) })), fieldError('slot')] })] }), _jsxs("div", { className: "co-end", children: [_jsxs("p", { className: "co-end-total", children: [_jsx("strong", { children: readyBox ? readyBox.name : `מארז ${draft.size}` }), " \u00B7 ", money(price)] }), _jsx("p", { className: "small", children: "\u05D4\u05EA\u05E9\u05DC\u05D5\u05DD \u05D1\u05DE\u05D6\u05D5\u05DE\u05DF, \u05D1\u05D0\u05D9\u05E1\u05D5\u05E3. \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05DE\u05D0\u05D5\u05E9\u05E8\u05EA \u05DE\u05D9\u05D3, \u05D5\u05D0\u05D7\u05E8\u05D9\u05D4 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05D5 \u05DC\u05D1\u05D8\u05DC \u05E8\u05E7 \u05D1\u05E4\u05E0\u05D9\u05D9\u05D4 \u05DC\u05E7\u05D5\u05E0\u05D3\u05D9\u05D8\u05D5\u05E8\u05D9\u05EA." }), _jsx("button", { type: "submit", className: "co-end-btn", disabled: sending || slots.length === 0, "aria-busy": sending, children: sending ? 'שולחת…' : 'לתשלום' })] })] }), _jsx("aside", { className: "bx-aside", "aria-label": "\u05E1\u05D9\u05DB\u05D5\u05DD \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4", children: _jsxs("div", { className: "card bx-panel co-panel", children: [_jsx("h2", { className: "bx-panel-title", children: "\u05D4\u05DE\u05D0\u05E8\u05D6 \u05E9\u05DC\u05DA" }), _jsx(BoxArt, { size: draft.size, order: draft.order, byId: byId }), _jsx(BoxArt, { size: draft.size, order: draft.order, byId: byId, mini: true }), _jsx("ul", { className: "co-lines", children: [...counts].map(([id, n]) => (_jsx("li", { children: _jsxs("span", { children: [n, " \u00D7 ", byId.get(id)?.name] }) }, id))) }), _jsxs("p", { className: "bx-status", children: [_jsx("strong", { children: readyBox ? readyBox.name : `מארז ${draft.size}` }), _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), money(price)] }), _jsx("p", { className: "small co-pay", children: "\u05D4\u05EA\u05E9\u05DC\u05D5\u05DD \u05D1\u05DE\u05D6\u05D5\u05DE\u05DF, \u05D1\u05D0\u05D9\u05E1\u05D5\u05E3. \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05DE\u05D0\u05D5\u05E9\u05E8\u05EA \u05DE\u05D9\u05D3, \u05D5\u05D0\u05D7\u05E8\u05D9\u05D4 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05D5 \u05DC\u05D1\u05D8\u05DC \u05E8\u05E7 \u05D1\u05E4\u05E0\u05D9\u05D9\u05D4 \u05DC\u05E7\u05D5\u05E0\u05D3\u05D9\u05D8\u05D5\u05E8\u05D9\u05EA." }), _jsx("button", { type: "submit", className: "bx-next", disabled: sending || slots.length === 0, "aria-busy": sending, children: sending ? 'שולחת…' : 'לתשלום' }), _jsx("a", { className: "link-btn co-back", href: "#/build", children: "\u05DC\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05DE\u05D0\u05E8\u05D6" }), sendError && (_jsxs("div", { ref: errorBox, tabIndex: -1, className: "co-send-error", role: "alert", children: [_jsx("p", { children: sendError }), /חזרי להרכבת המארז/.test(sendError) && _jsx("a", { href: "#/build", children: "\u05DC\u05D4\u05E8\u05DB\u05D1\u05EA \u05D4\u05DE\u05D0\u05E8\u05D6" })] }))] }) })] }))] }), _jsx(Footer, {})] }));
}
