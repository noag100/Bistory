import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { configError, supabase } from './supabase';
import { CustomerHeader, Footer } from './CustomerHeader';
import { Steps } from './ComingSoon';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { emptyDraft, loadDraft, saveDraft } from './boxDraft';
export const money = (n) => `${Number(n).toLocaleString('he-IL')} ₪`;
const FILL_MS = 130;
// תנועה רק כשמותר: לא כש"עצירת אנימציות" ברכיב הנגישות פועלת, ולא כשהמחשב מבקש פחות תנועה
const motionOff = () => document.documentElement.classList.contains('a11y-motion') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** שם קצר לתא במארז: המילה הראשונה */
const short = (it) => (!it ? '' : it.is_secret ? '★' : it.name.split(' ')[0]);
/** ציור המארז מלמעלה: תא לכל יחידה, והקינוחים נכנסים לפי סדר הבחירה */
export function BoxArt({ size, order, byId, mini = false }) {
    return (_jsx("div", { className: `bx-art s${size}${mini ? ' mini' : ''}`, "aria-hidden": "true", children: Array.from({ length: size }, (_, i) => {
            const id = order[i];
            const it = id != null ? byId.get(id) : undefined;
            return (_jsx("span", { className: `bx-cell${it ? ' full land' : ''}${it?.is_secret ? ' secret' : ''}`, children: !mini && short(it) }, id != null ? `${i}-${id}` : `e${i}`));
        }) }));
}
export default function BuildScreen() {
    const [collection, setCollection] = useState(null);
    const [items, setItems] = useState([]);
    const [boxes, setBoxes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(configError);
    const [draft, setDraft] = useState(loadDraft);
    const [open, setOpen] = useState(null);
    const [note, setNote] = useState('');
    const [filling, setFilling] = useState(false);
    const timers = useRef([]);
    const stopFill = () => { timers.current.forEach(t => window.clearTimeout(t)); timers.current = []; setFilling(false); };
    useEffect(() => stopFill, []);
    // מעבר אוטומטי (החלטת המשתמשת, 22.12.2026): כשהמארז מתמלא בפעולה שלה, עוברים לבד לברכה ולאיסוף,
    // אחרי רגע קצר שבו רואים את הקינוח האחרון נוחת. מארז שכבר היה מלא בכניסה למסך לא מעביר.
    const goTimer = useRef(null);
    const goNext = () => {
        if (goTimer.current)
            window.clearTimeout(goTimer.current);
        setNote('המארז מלא! עוברות לברכה ולאיסוף.');
        goTimer.current = window.setTimeout(() => { window.location.hash = '#/checkout'; }, motionOff() ? 300 : 800);
    };
    const cancelGo = () => { if (goTimer.current) {
        window.clearTimeout(goTimer.current);
        goTimer.current = null;
    } };
    useEffect(() => cancelGo, []);
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setError(null);
        const [c, i, b] = await Promise.all([supabase.rpc('catalog_collections'), supabase.rpc('catalog_items'), supabase.rpc('catalog_boxes')]);
        const failed = [c, i, b].find(r => r.error);
        if (failed?.error) {
            setError(friendlyErrorText(failed.error, { source: 'build_screen', action: 'load', what: 'את התפריט' }));
            setLoading(false);
            return;
        }
        // הקולקציה הפעילה: האחרונה שפורסמה, כמו בדף הבית
        const col = (c.data ?? []).sort((a, z) => z.starts_on.localeCompare(a.starts_on))[0] ?? null;
        const its = (i.data ?? []).filter(x => x.collection_id === col?.id);
        setCollection(col);
        setItems(its);
        setBoxes((b.data ?? []).filter(x => x.collection_id === col?.id));
        // מארז שנשמר מקולקציה אחרת, או עם יותר מהמלאי: מתאימים אותו למה שיש עכשיו
        setDraft(d => {
            if (!col)
                return d;
            if (d.collectionId !== col.id)
                return { ...emptyDraft(d.size), collectionId: col.id };
            const stock = new Map(its.map(x => [x.id, x]));
            const used = new Map();
            const order = d.order.filter(id => {
                const it = stock.get(id);
                const n = (used.get(id) ?? 0) + 1;
                if (!it || n > it.available_quantity || (it.is_secret && n > 1))
                    return false;
                used.set(id, n);
                return true;
            }).slice(0, d.size);
            return order.length === d.order.length ? d : { ...d, order, readyBoxId: null };
        });
        setLoading(false);
    }, []);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    useEffect(() => { saveDraft(draft); }, [draft]);
    const byId = new Map(items.map(i => [i.id, i]));
    const count = (id) => draft.order.filter(x => x === id).length;
    const total = draft.order.length;
    const left = draft.size - total;
    const readyBox = draft.readyBoxId ? boxes.find(b => b.id === draft.readyBoxId) ?? null : null;
    const price = readyBox ? Number(readyBox.box_price) : draft.order.reduce((s, id) => s + Number(byId.get(id)?.price ?? 0), 0);
    const regular = items.filter(i => !i.is_secret);
    const secret = items.find(i => i.is_secret) ?? null;
    const canAdd = (it) => !filling && left > 0 && count(it.id) < it.available_quantity && !(it.is_secret && count(it.id) >= 1);
    const change = (order, text) => {
        if (readyBox)
            text = `${text} המארז שונה מ"${readyBox.name}", ולכן המחיר מחושב עכשיו לפי הקינוחים.`;
        setDraft(d => ({ ...d, order, readyBoxId: null }));
        setNote(text);
    };
    const add = (it) => {
        if (!canAdd(it))
            return;
        change([...draft.order, it.id], `נוסף: ${it.name}.`);
        if (draft.order.length + 1 === draft.size)
            goNext();
    };
    const remove = (it) => {
        const i = draft.order.lastIndexOf(it.id);
        if (i < 0 || filling)
            return;
        cancelGo();
        change(draft.order.filter((_, k) => k !== i), `הוסר: ${it.name}.`);
    };
    const pickSize = (size) => {
        if (size === draft.size || filling)
            return;
        cancelGo();
        const extra = Math.max(0, total - size);
        setDraft(d => ({ ...d, size, order: d.order.slice(0, size), readyBoxId: null }));
        setNote(extra > 0 ? `עברת למארז של ${size}. הורדנו את ${extra} הקינוחים האחרונים.` : `מארז של ${size} יחידות.`);
    };
    const boxAvailable = (b) => (b.items ?? []).every(x => (byId.get(x.collection_item_id)?.available_quantity ?? 0) >= x.quantity);
    // מארז מוכן: הקינוחים נוחתים בתאים אחד אחרי השני
    const pickBox = (b) => {
        if (!boxAvailable(b))
            return;
        stopFill();
        const seq = (b.items ?? []).flatMap(x => Array(x.quantity).fill(x.collection_item_id));
        const size = b.size === 12 ? 12 : 6;
        setNote(`נבחר המארז "${b.name}": ${b.size} יחידות, ${money(b.box_price)}.`);
        if (motionOff()) {
            setDraft(d => ({ ...d, size, order: seq, readyBoxId: b.id }));
            if (seq.length === size)
                goNext();
            return;
        }
        setDraft(d => ({ ...d, size, order: [], readyBoxId: b.id }));
        setFilling(true);
        seq.forEach((id, k) => {
            timers.current.push(window.setTimeout(() => {
                setDraft(d => ({ ...d, order: [...d.order, id] }));
                if (k === seq.length - 1) {
                    setFilling(false);
                    if (seq.length === size)
                        goNext();
                }
            }, FILL_MS * (k + 1)));
        });
    };
    const clearBox = () => { stopFill(); cancelGo(); setDraft(d => ({ ...d, order: [], readyBoxId: null })); setNote('המארז רוקן.'); };
    const status = left === 0 ? 'המארז מלא' : `נבחרו ${total} מתוך ${draft.size}`;
    const ready = left === 0 && !filling;
    const next = (_jsx("button", { type: "button", className: "bx-next", disabled: !ready, onClick: () => { window.location.hash = '#/checkout'; }, children: "\u05DC\u05D1\u05E8\u05DB\u05D4 \u05D5\u05E1\u05D9\u05D5\u05DD \u05D4\u05D6\u05DE\u05E0\u05D4" }));
    const card = (it) => {
        const n = count(it.id);
        const out = it.available_quantity === 0;
        const detailsId = `bx-d-${it.id}`;
        return (_jsxs("li", { className: `card bx-item${out ? ' out' : ''}${n ? ' chosen' : ''}${it.is_secret ? ' bx-secret' : ''}`, children: [it.is_secret && _jsx("span", { className: "bx-seal", "aria-hidden": "true", children: "\u2605\u2605\u2605" }), _jsxs("div", { className: "menu-head", children: [_jsx("h3", { children: it.name }), _jsxs("strong", { className: "price", children: [money(it.price), " ", _jsx("span", { className: "small", children: "\u05DC\u05D9\u05D7\u05D9\u05D3\u05D4" })] })] }), it.description && open !== it.id && _jsx("p", { className: "bx-line", children: it.description }), _jsx("p", { className: "small bx-stock", children: out ? _jsx("span", { className: "pill sold", children: "\u05D0\u05D6\u05DC \u05DE\u05D4\u05DE\u05DC\u05D0\u05D9" })
                        : it.is_secret ? 'יחידה אחת לכל היותר. מה מסתתר בה? תגלי כשתטעמי.'
                            : it.available_quantity <= 5 ? _jsxs("span", { className: "pill", children: ["\u05E0\u05E9\u05D0\u05E8\u05D5 ", it.available_quantity] }) : null }), _jsxs("div", { className: "bx-row", children: [!it.is_secret && (it.description || it.ingredients) && (_jsx("button", { type: "button", className: "link-btn", "aria-expanded": open === it.id, "aria-controls": detailsId, onClick: () => setOpen(open === it.id ? null : it.id), children: open === it.id ? 'פחות פרטים' : 'פרטים' })), _jsxs("div", { className: "stepper", role: "group", "aria-label": `כמות ${it.name}`, children: [_jsx("button", { type: "button", className: "secondary", onClick: () => remove(it), disabled: n === 0 || filling, "aria-label": `פחות ${it.name}`, children: "\u2212" }), _jsx("output", { children: n }), _jsx("button", { type: "button", className: "secondary", onClick: () => add(it), disabled: !canAdd(it), "aria-label": `עוד ${it.name}`, children: "+" })] })] }), open === it.id && (_jsxs("div", { id: detailsId, className: "bx-details", children: [it.description && _jsx("p", { children: it.description }), it.ingredients && _jsxs("p", { className: "small", children: ["\u05E8\u05DB\u05D9\u05D1\u05D9\u05DD: ", it.ingredients] })] }))] }, it.id));
    };
    return (_jsxs(_Fragment, { children: [_jsx(CustomerHeader, { current: "#/build" }), _jsxs("main", { id: "main-content", tabIndex: -1, className: "build", children: [_jsx(Steps, { hash: "#/build" }), _jsx("h1", { children: "\u05D4\u05D1\u05D9\u05E1\u05D9\u05DD \u05E9\u05DC\u05DA" }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4\u2026" }), error && (_jsxs("div", { className: "card error", role: "alert", children: [_jsxs("p", { children: ["\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05D8\u05E2\u05D5\u05DF \u05D0\u05EA \u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4. ", error] }), supabase && _jsx("button", { onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !error && (!collection || items.length === 0) && (_jsxs("div", { className: "card", children: [_jsx("p", { children: "\u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05E9\u05DC \u05D4\u05E9\u05D1\u05D5\u05E2 \u05EA\u05E2\u05DC\u05D4 \u05D1\u05E7\u05E8\u05D5\u05D1. \u05D0\u05D6 \u05D0\u05E4\u05E9\u05E8 \u05D9\u05D4\u05D9\u05D4 \u05DC\u05D4\u05E8\u05DB\u05D9\u05D1 \u05DB\u05D0\u05DF \u05DE\u05D0\u05E8\u05D6." }), _jsx("a", { className: "btn", href: "#/", children: "\u05DC\u05D3\u05E3 \u05D4\u05D1\u05D9\u05EA" })] })), !loading && !error && collection && items.length > 0 && (_jsxs("div", { className: "bx-layout", children: [_jsxs("div", { className: "bx-main", children: [_jsx("p", { className: "sub", children: collection.name }), boxes.length > 0 && (_jsxs("section", { "aria-labelledby": "bx-ready", className: "bx-block", children: [_jsx("h2", { id: "bx-ready", children: "\u05E8\u05D5\u05E6\u05D4 \u05E9\u05E0\u05D1\u05D7\u05E8 \u05D1\u05E9\u05D1\u05D9\u05DC\u05DA?" }), _jsx("p", { className: "small", children: "\u05DE\u05D0\u05E8\u05D6 \u05DE\u05D5\u05DB\u05DF \u05D1\u05D4\u05E8\u05DB\u05D1 \u05E7\u05D1\u05D5\u05E2 \u05D5\u05D1\u05DE\u05D7\u05D9\u05E8 \u05D0\u05D7\u05D3. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05D5\u05EA\u05D5 \u05D0\u05D7\u05E8\u05D9 \u05E9\u05D1\u05D5\u05D7\u05E8\u05D9\u05DD, \u05D5\u05D0\u05D6 \u05D4\u05DE\u05D7\u05D9\u05E8 \u05DE\u05D7\u05D5\u05E9\u05D1 \u05DC\u05E4\u05D9 \u05D4\u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD." }), _jsx("ul", { className: "bx-ready", children: boxes.map(b => {
                                                    const ok = boxAvailable(b);
                                                    const on = draft.readyBoxId === b.id;
                                                    return (_jsxs("li", { className: `card bx-rb${on ? ' on' : ''}${ok ? '' : ' out'}`, children: [_jsxs("div", { className: "menu-head", children: [_jsxs("h3", { children: [b.name, " ", _jsxs("span", { className: "pill", children: [b.size, " \u05D9\u05D7\u05D9\u05D3\u05D5\u05EA"] })] }), _jsx("strong", { className: "price", children: money(b.box_price) })] }), b.description && _jsx("p", { className: "bx-line", children: b.description }), _jsx("p", { className: "small", children: (b.items ?? []).map(x => `${x.quantity} ${x.name}`).join(' · ') }), ok
                                                                ? _jsx("button", { type: "button", className: on ? '' : 'secondary', onClick: () => pickBox(b), "aria-pressed": on, disabled: filling, children: on ? 'נבחר' : 'בחירת המארז' })
                                                                : _jsx("span", { className: "pill sold", children: "\u05DC\u05D0 \u05D6\u05DE\u05D9\u05DF \u05DB\u05E8\u05D2\u05E2" })] }, b.id));
                                                }) })] })), _jsxs("section", { "aria-labelledby": "bx-ch1", className: "bx-block", children: [_jsxs("h2", { id: "bx-ch1", children: [_jsx("span", { className: "bx-ch", children: "\u05E4\u05E8\u05E7 \u05D0\u05F3" }), " \u05D1\u05D5\u05D7\u05E8\u05D5\u05EA \u05D2\u05D5\u05D3\u05DC"] }), _jsx("div", { className: "bx-sizes", role: "radiogroup", "aria-label": "\u05D2\u05D5\u05D3\u05DC \u05D4\u05DE\u05D0\u05E8\u05D6", children: [6, 12].map(s => (_jsxs("button", { type: "button", role: "radio", "aria-checked": draft.size === s, className: `bx-size${draft.size === s ? ' on' : ''}`, onClick: () => pickSize(s), disabled: filling, children: [_jsx("strong", { children: s }), " \u05D9\u05D7\u05D9\u05D3\u05D5\u05EA"] }, s))) })] }), _jsxs("section", { "aria-labelledby": "bx-ch2", className: "bx-block", children: [_jsxs("h2", { id: "bx-ch2", children: [_jsx("span", { className: "bx-ch", children: "\u05E4\u05E8\u05E7 \u05D1\u05F3" }), " \u05DE\u05DE\u05DC\u05D0\u05D5\u05EA \u05D0\u05EA \u05D4\u05DE\u05D0\u05E8\u05D6"] }), _jsx("p", { className: "small", children: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05DC\u05D1 \u05E1\u05D5\u05D2\u05D9\u05DD, \u05D0\u05D5 \u05DC\u05D1\u05D7\u05D5\u05E8 \u05DB\u05DE\u05D4 \u05DE\u05D0\u05D5\u05EA\u05D5 \u05E7\u05D9\u05E0\u05D5\u05D7." }), _jsx("ul", { className: "menu bx-list", children: regular.map(card) })] }), secret && (_jsxs("section", { "aria-labelledby": "bx-ch3", className: "bx-block", children: [_jsxs("h2", { id: "bx-ch3", children: [_jsx("span", { className: "bx-ch", children: "\u05E4\u05E8\u05E7 \u05D2\u05F3" }), " \u05D8\u05E2\u05D9\u05DE\u05D4 \u05E1\u05D5\u05D3\u05D9\u05EA"] }), _jsx("p", { className: "small", children: "\u05DC\u05D0 \u05D7\u05D5\u05D1\u05D4. \u05D4\u05D9\u05D0 \u05EA\u05D5\u05E4\u05E1\u05EA \u05DE\u05E7\u05D5\u05DD \u05D0\u05D7\u05D3 \u05D1\u05DE\u05D0\u05E8\u05D6." }), _jsx("ul", { className: "menu bx-list", children: card(secret) })] }))] }), _jsx("aside", { className: "bx-aside", "aria-label": "\u05D4\u05DE\u05D0\u05E8\u05D6 \u05E9\u05DC\u05DA", children: _jsxs("div", { className: "card bx-panel", children: [_jsx("h2", { className: "bx-panel-title", children: "\u05D4\u05DE\u05D0\u05E8\u05D6 \u05E9\u05DC\u05DA" }), _jsx(BoxArt, { size: draft.size, order: draft.order, byId: byId }), _jsx(BoxArt, { size: draft.size, order: draft.order, byId: byId, mini: true }), _jsxs("p", { className: "bx-status", role: "status", "aria-live": "polite", children: [_jsx("strong", { children: status }), _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), readyBox ? `${readyBox.name} · ` : '', money(price)] }), left > 0 && !filling && _jsx("p", { className: "small", children: left === 1 ? 'נשאר מקום אחד.' : `נשארו ${left} מקומות.` }), next, total > 0 && _jsx("button", { type: "button", className: "link-btn", onClick: clearBox, disabled: filling, children: "\u05DC\u05E8\u05D5\u05E7\u05DF \u05D0\u05EA \u05D4\u05DE\u05D0\u05E8\u05D6" }), _jsx("p", { className: "sr-only", "aria-live": "polite", children: note })] }) })] }))] }), _jsx(Footer, {})] }));
}
