import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logEvent } from './lib/log-event';
const TZ = 'Asia/Jerusalem';
const fmtDay = (iso) => new Date(iso).toLocaleDateString('he-IL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric' });
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const HOURS_48 = 48 * 60 * 60 * 1000;
const DAYS_AHEAD = 60;
const FRIDAY_LAST = '13:00'; // שבת נכנסת ביום שישי: מועד אחרון ביום שישי
const ALL_TIMES = Array.from({ length: 31 }, (_, i) => {
    const m = 7 * 60 + i * 30; // 07:00 עד 22:00, כל חצי שעה
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});
const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
// תאריך בלוח השנה (YYYY-MM-DD) לפי שעון ישראל
export const israelDate = (at) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
const ymd = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const weekday = (day) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = ראשון ... 6 = שבת
};
const addDays = (day, n) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const timesFor = (day) => (weekday(day) === 5 ? ALL_TIMES.filter(t => t <= FRIDAY_LAST) : weekday(day) === 6 ? [] : ALL_TIMES);
const dayLabel = (day) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('he-IL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'numeric' });
};
// מחזיר את הרגע המדויק של תאריך ושעה בשעון ישראל, בלי קשר לאזור הזמן של המחשב.
export function israelTime(day, time) {
    const [y, mo, d] = day.split('-').map(Number);
    const [h, mi] = time.split(':').map(Number);
    const guess = Date.UTC(y, mo - 1, d, h, mi);
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(new Date(guess))
        .map(p => [p.type, p.value]));
    const asIsrael = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
    return new Date(guess - (asIsrael - guess));
}
// מספר בגימטריה (1–999), למשל 17 ← י״ז, 787 ← תשפ״ז
function gematria(n) {
    const vals = [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'], [30, 'ל'], [20, 'כ'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']];
    let out = '';
    let rest = n;
    for (const [v, ch] of vals) {
        while (rest >= v) {
            if (rest === 15) {
                out += 'טו';
                rest = 0;
                break;
            }
            if (rest === 16) {
                out += 'טז';
                rest = 0;
                break;
            }
            out += ch;
            rest -= v;
        }
    }
    return out.length === 1 ? `${out}׳` : `${out.slice(0, -1)}״${out.slice(-1)}`;
}
// תאריך עברי של יום בלוח: יום בגימטריה, חודש ושנה
function hebrewDate(day) {
    const [y, m, d] = day.split('-').map(Number);
    const parts = Object.fromEntries(new Intl.DateTimeFormat('he-IL-u-ca-hebrew', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
        .formatToParts(new Date(Date.UTC(y, m - 1, d, 12)))
        .map(p => [p.type, p.value]));
    const dayNum = Number(parts.day);
    return { day: gematria(dayNum), dayNum, month: parts.month, year: gematria(Number(parts.year) % 1000) };
}
const hebrewFull = (day) => { const h = hebrewDate(day); return `${h.day} ב${h.month} ${h.year}`; };
export default function PickupSlots({ collection }) {
    const [slots, setSlots] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [rows, setRows] = useState({});
    const [newDay, setNewDay] = useState('');
    const [newTime, setNewTime] = useState('');
    // אפשר לבחור רק ימים בתוך תאריכי הקולקציה, מהיום והלאה, ועד DAYS_AHEAD ימים קדימה
    const realToday = israelDate(new Date());
    const today = collection.starts_on > realToday ? collection.starts_on : realToday;
    const maxDay = addDays(realToday, DAYS_AHEAD - 1);
    const lastDay = collection.ends_on < maxDay ? collection.ends_on : maxDay;
    const canAdd = lastDay >= today;
    const [open, setOpen] = useState(false);
    const popRef = useRef(null);
    const fieldRef = useRef(null);
    const [view, setView] = useState(() => { const [y, m] = today.split('-').map(Number); return { y, m: m - 1 }; });
    const [adding, setAdding] = useState(false);
    const [focusDay, setFocusDay] = useState('');
    const wantFocus = useRef(false);
    const [addMsg, setAddMsg] = useState(null);
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setLoadError(null);
        const { data, error } = await supabase.rpc('chef_pickup_slots', { p_collection_id: collection.id });
        if (error)
            setLoadError(friendlyErrorText(error, { source: 'pickup_slots', action: 'load', what: 'את מועדי האיסוף' }));
        else
            setSlots((data ?? []));
        setLoading(false);
    }, [collection.id]);
    useEffect(() => {
        if (supabase)
            void load();
        else
            setLoading(false);
    }, [load]);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e) => { if (e.key === 'Escape') {
            setOpen(false);
            fieldRef.current?.focus();
        } };
        const onClick = (e) => {
            const t = e.target;
            if (!popRef.current?.contains(t) && !fieldRef.current?.contains(t))
                setOpen(false);
        };
        document.addEventListener('keydown', onKey);
        document.addEventListener('mousedown', onClick);
        // פוקוס ליום שנבחר, ואם אין: ליום הפנוי הראשון (גם כשהיום עצמו חסום, למשל בשבת)
        wantFocus.current = true;
        setFocusDay(newDay || nextEnabled(today, 1) || '');
        // הלוח כולו בתוך החלון, גם בחלון נמוך או בהגדלה (אז גוללים בתוך הלוח)
        popRef.current?.scrollIntoView({ block: 'nearest' });
        return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
    }, [open]);
    // הלוח עובד במקלדת: Tab אחד נכנס ליום, והחיצים עוברים בין ימים פנויים
    useEffect(() => {
        if (!open || !focusDay || !wantFocus.current)
            return;
        const [y, m] = focusDay.split('-').map(Number);
        if (y !== view.y || m - 1 !== view.m) {
            setView({ y, m: m - 1 });
            return;
        }
        wantFocus.current = false;
        popRef.current?.querySelector(`[data-day="${focusDay}"]`)?.focus({ preventScroll: true });
    }, [focusDay, open, view]);
    const picked = newDay && newTime ? israelTime(newDay, newTime) : null;
    const slotDays = new Map();
    for (const sl of slots) {
        const k = israelDate(new Date(sl.pickup_at));
        slotDays.set(k, (slotDays.get(k) ?? 0) + 1);
    }
    const takenTimes = new Set(slots.filter(sl => israelDate(new Date(sl.pickup_at)) === newDay).map(sl => fmtTime(sl.pickup_at)));
    const dayTimes = newDay ? timesFor(newDay).filter(t => israelTime(newDay, t).getTime() > Date.now()) : [];
    const dayEnabled = (day) => day >= today && day <= lastDay && weekday(day) !== 6 && timesFor(day).some(t => israelTime(day, t).getTime() > Date.now());
    function nextEnabled(from, step) {
        for (let d = from, i = 0; i < DAYS_AHEAD + 7; i++, d = addDays(d, step)) {
            if (d < today || d > lastDay) {
                if ((step > 0 && d > lastDay) || (step < 0 && d < today))
                    return null;
                continue;
            }
            if (dayEnabled(d))
                return d;
        }
        return null;
    }
    const onDayKey = (e, day) => {
        // בעברית הלוח מימין לשמאל: חץ שמאלה הוא היום הבא
        const steps = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 };
        const step = steps[e.key];
        if (!step)
            return;
        e.preventDefault();
        let target = addDays(day, step);
        if (!dayEnabled(target))
            target = nextEnabled(target, Math.sign(step));
        if (target) {
            wantFocus.current = true;
            setFocusDay(target);
        }
    };
    // ימי החודש המוצג, מסודרים בשבועות שמתחילים ביום ראשון
    const firstDow = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
    const cells = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => ymd(view.y, view.m, i + 1))];
    while (cells.length % 7)
        cells.push(null);
    const monthStart = ymd(view.y, view.m, 1);
    const canPrev = monthStart > today;
    const canNext = ymd(view.y, view.m, daysInMonth) < lastDay;
    const hebStart = hebrewDate(monthStart);
    const hebEnd = hebrewDate(ymd(view.y, view.m, daysInMonth));
    const hebMonths = hebStart.month === hebEnd.month ? `${hebStart.month} ${hebStart.year}` : `${hebStart.month}–${hebEnd.month} ${hebEnd.year}`;
    const inView = (day) => day.slice(0, 7) === monthStart.slice(0, 7);
    const tabDay = focusDay && inView(focusDay) ? focusDay : cells.find(d => d && dayEnabled(d)) ?? '';
    const moveMonth = (n) => setView(v => { const d = new Date(Date.UTC(v.y, v.m + n, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
    const addError = !picked
        ? null
        : picked.getTime() <= Date.now()
            ? 'השעה הזו כבר עברה היום. צריך לבחור שעה מאוחרת יותר.'
            : weekday(newDay) === 6
                ? 'בשבת אין מועדי איסוף.'
                : weekday(newDay) === 5 && newTime > FRIDAY_LAST
                    ? `ביום שישי אפשר לקבוע מועד עד ${FRIDAY_LAST}.`
                    : slots.some(s => new Date(s.pickup_at).getTime() === picked.getTime())
                        ? 'המועד הזה כבר קיים ברשימה.'
                        : null;
    const fieldText = picked && !addError
        ? `${dayLabel(newDay)} · ${hebrewFull(newDay)} · ${newTime}`
        : newDay
            ? `${dayLabel(newDay)} · ${hebrewFull(newDay)} · בחירת שעה`
            : '';
    const lessThan48 = picked && !addError && picked.getTime() - Date.now() < HOURS_48;
    const add = async () => {
        if (!supabase || !picked || addError)
            return;
        setAdding(true);
        setAddMsg(null);
        const { data, error } = await supabase.rpc('chef_add_pickup_slot', { p_collection_id: collection.id, p_pickup_at: picked.toISOString() });
        const row = (Array.isArray(data) ? data[0] : data);
        if (error || !row) {
            setAddMsg({ ok: false, text: `המועד לא נוסף. ${error ? friendlyErrorText(error, { source: 'pickup_slots', action: 'other', context: { op: 'add' } }) : 'נסי שוב בעוד רגע.'}` });
        }
        else {
            void logEvent('record_created', { table: 'pickup_slots', record_id: row.id, what: `מועד איסוף חדש: ${fmtDay(row.pickup_at)} ${fmtTime(row.pickup_at)}, בקולקציה ${collection.name}` });
            setSlots(list => [...list, row].sort((a, b) => a.pickup_at.localeCompare(b.pickup_at)));
            setAddMsg({ ok: true, text: `נוסף מועד: ${fmtDay(row.pickup_at)} ${fmtTime(row.pickup_at)}` });
            setNewDay('');
            setNewTime('');
            setOpen(false);
        }
        setAdding(false);
    };
    const toggle = async (slot) => {
        if (!supabase)
            return;
        setRows(r => ({ ...r, [slot.id]: { kind: 'saving' } }));
        const { data, error } = await supabase.rpc('chef_set_pickup_open', { p_id: slot.id, p_is_open: !slot.is_open });
        const row = (Array.isArray(data) ? data[0] : data);
        if (error || !row) {
            setRows(r => ({ ...r, [slot.id]: { kind: 'error', message: error ? friendlyErrorText(error, { source: 'pickup_slots', action: 'other', context: { op: 'toggle' } }) : 'השינוי לא נשמר.' } }));
            return;
        }
        void logEvent('record_updated', { table: 'pickup_slots', record_id: row.id, fields: ['is_open'], what: `מועד איסוף ${fmtDay(row.pickup_at)} ${fmtTime(row.pickup_at)} ${row.is_open ? 'נפתח' : 'נסגר'}` });
        setSlots(list => list.map(s => (s.id === row.id ? row : s)));
        setRows(r => ({ ...r, [slot.id]: { kind: 'idle' } }));
    };
    return (_jsxs("section", { className: "card slots", "aria-labelledby": "slots-title", children: [_jsx("h2", { id: "slots-title", children: "\u05DE\u05D5\u05E2\u05D3\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3" }), _jsx("p", { className: "small", children: "\u05DE\u05D5\u05E2\u05D3 \u05E1\u05D2\u05D5\u05E8 \u05DC\u05D0 \u05DE\u05D5\u05E6\u05D2 \u05DC\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA, \u05D0\u05D1\u05DC \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E9\u05DB\u05D1\u05E8 \u05E0\u05D1\u05D7\u05E8 \u05D1\u05D4\u05DF \u05E0\u05E9\u05D0\u05E8\u05D5\u05EA. \u05DE\u05D5\u05E2\u05D3\u05D9\u05DD \u05DC\u05D0 \u05E0\u05DE\u05D7\u05E7\u05D9\u05DD. \u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05D9\u05DB\u05D5\u05DC\u05D5\u05EA \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05E2\u05D3 48 \u05E9\u05E2\u05D5\u05EA \u05DC\u05E4\u05E0\u05D9 \u05D4\u05DE\u05D5\u05E2\u05D3." }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05DE\u05D5\u05E2\u05D3\u05D9 \u05D4\u05D0\u05D9\u05E1\u05D5\u05E3\u2026" }), loadError && (_jsxs("div", { role: "alert", children: [_jsx("p", { className: "field-error", children: loadError }), _jsx("button", { onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !loadError && slots.length === 0 && _jsx("p", { children: "\u05D0\u05D9\u05DF \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05D5\u05E2\u05D3\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3." }), slots.length > 0 && (_jsx("ul", { className: "slot-list", children: slots.map(slot => {
                    const past = new Date(slot.pickup_at).getTime() < Date.now();
                    const st = rows[slot.id] ?? { kind: 'idle' };
                    return (_jsxs("li", { className: slot.is_open && !past ? '' : 'muted', children: [_jsxs("div", { className: "slot-when", children: [_jsx("strong", { children: fmtDay(slot.pickup_at) }), _jsx("span", { dir: "ltr", children: fmtTime(slot.pickup_at) })] }), _jsxs("div", { className: "slot-meta", children: [_jsx("span", { className: `pill${slot.is_open ? '' : ' sold'}`, children: slot.is_open ? 'פתוח לבחירה' : 'סגור' }), past && _jsx("span", { className: "pill sold", children: "\u05E2\u05D1\u05E8" }), _jsxs("span", { className: "small", children: ["\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA: ", slot.active_orders] })] }), _jsx("button", { className: "secondary", onClick: () => void toggle(slot), disabled: st.kind === 'saving', "aria-label": `${slot.is_open ? 'סגירה' : 'פתיחה'} של המועד ${fmtDay(slot.pickup_at)} ${fmtTime(slot.pickup_at)}`, children: st.kind === 'saving' ? 'שומרת…' : slot.is_open ? 'סגירה לבחירה' : 'פתיחה לבחירה' }), st.kind === 'error' && _jsxs("p", { className: "field-error slot-err", children: ["\u05DC\u05D0 \u05E0\u05E9\u05DE\u05E8: ", st.message] })] }, slot.id));
                }) })), _jsx("h3", { children: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05DE\u05D5\u05E2\u05D3" }), !canAdd ? _jsx("p", { className: "small", children: "\u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05D4\u05E1\u05EA\u05D9\u05D9\u05DE\u05D4, \u05D5\u05DC\u05DB\u05DF \u05D0\u05D9 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D5\u05E1\u05D9\u05E3 \u05DC\u05D4 \u05DE\u05D5\u05E2\u05D3\u05D9\u05DD." }) : _jsxs(_Fragment, { children: [_jsxs("p", { className: "small", children: ["\u05D1\u05EA\u05D5\u05DA \u05EA\u05D0\u05E8\u05D9\u05DB\u05D9 \u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4. \u05D1\u05E9\u05D1\u05EA \u05D0\u05D9\u05DF \u05DE\u05D5\u05E2\u05D3\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3, \u05D5\u05D1\u05D9\u05D5\u05DD \u05E9\u05D9\u05E9\u05D9 \u05E2\u05D3 ", FRIDAY_LAST, "."] }), _jsx("label", { id: "new-slot-label", htmlFor: "new-slot-field", children: "\u05D9\u05D5\u05DD \u05D5\u05E9\u05E2\u05D4" }), _jsxs("div", { className: "date-wrap", children: [_jsxs("button", { id: "new-slot-field", ref: fieldRef, type: "button", className: `date-field${fieldText ? '' : ' empty'}`, "aria-haspopup": "dialog", "aria-expanded": open, "aria-invalid": addError ? true : undefined, "aria-describedby": addError ? 'new-slot-err' : undefined, onClick: () => setOpen(o => !o), children: [_jsx("span", { children: fieldText || 'בחירת יום ושעה' }), _jsxs("svg", { width: "20", height: "20", viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: "1.8", children: [_jsx("rect", { x: "3", y: "5", width: "18", height: "16", rx: "2" }), _jsx("path", { d: "M3 10h18M8 3v4M16 3v4" })] })] }), open && (_jsxs("div", { ref: popRef, className: "cal-pop", role: "dialog", "aria-modal": "false", "aria-label": "\u05D1\u05D7\u05D9\u05E8\u05EA \u05DE\u05D5\u05E2\u05D3 \u05D0\u05D9\u05E1\u05D5\u05E3", children: [_jsxs("div", { className: "cal-head", children: [_jsx("button", { type: "button", className: "cal-nav", onClick: () => moveMonth(-1), disabled: !canPrev, "aria-label": "\u05D4\u05D7\u05D5\u05D3\u05E9 \u05D4\u05E7\u05D5\u05D3\u05DD", children: "\u203A" }), _jsxs("div", { className: "cal-title", "aria-live": "polite", children: [_jsxs("strong", { children: [MONTHS[view.m], " ", view.y] }), _jsx("span", { children: hebMonths })] }), _jsx("button", { type: "button", className: "cal-nav", onClick: () => moveMonth(1), disabled: !canNext, "aria-label": "\u05D4\u05D7\u05D5\u05D3\u05E9 \u05D4\u05D1\u05D0", children: "\u2039" })] }), _jsxs("div", { className: "cal-grid", role: "grid", children: [_jsx("div", { role: "row", className: "cal-row", children: WEEKDAYS.map((w, i) => (_jsx("span", { role: "columnheader", className: `cal-wd${i === 6 ? ' sat' : ''}`, children: w }, w))) }), Array.from({ length: cells.length / 7 }, (_, r) => (_jsx("div", { role: "row", className: "cal-row", children: cells.slice(r * 7, r * 7 + 7).map((day, i) => {
                                                    if (!day)
                                                        return _jsx("span", { role: "gridcell", className: "cal-empty" }, i);
                                                    const sat = weekday(day) === 6;
                                                    const disabled = !dayEnabled(day);
                                                    const count = slotDays.get(day) ?? 0;
                                                    const heb = hebrewDate(day);
                                                    const label = `${dayLabel(day)}, ${hebrewFull(day)}${sat ? ', שבת, אין איסוף' : ''}${count === 1 ? ', מועד אחד קיים' : count > 1 ? `, ${count} מועדים קיימים` : ''}`;
                                                    return (_jsx("span", { role: "gridcell", children: _jsxs("button", { type: "button", className: `cal-day${day === newDay ? ' sel' : ''}${day === realToday ? ' today' : ''}${sat ? ' sat' : ''}${count ? ' has' : ''}`, disabled: disabled, "data-day": day, tabIndex: day === tabDay ? 0 : -1, onKeyDown: e => onDayKey(e, day), "aria-pressed": day === newDay, "aria-label": label, title: sat ? 'שבת: אין מועדי איסוף' : undefined, onClick: () => {
                                                                setNewDay(day);
                                                                setFocusDay(day);
                                                                const free = timesFor(day).filter(t => israelTime(day, t).getTime() > Date.now() && !slots.some(sl => israelDate(new Date(sl.pickup_at)) === day && fmtTime(sl.pickup_at) === t));
                                                                setNewTime(t => (free.includes(t) ? t : free.includes('16:00') ? '16:00' : free[0] ?? ''));
                                                                setAddMsg(null);
                                                            }, children: [_jsx("span", { className: "g", children: Number(day.slice(8)) }), _jsx("span", { className: "h", children: heb.day })] }) }, day));
                                                }) }, r)))] }), _jsxs("div", { className: "pop-time", children: [_jsx("label", { htmlFor: "new-slot-time", children: "\u05E9\u05E2\u05D4" }), _jsxs("select", { id: "new-slot-time", value: newTime, disabled: !newDay, onChange: e => { setNewTime(e.target.value); setAddMsg(null); }, children: [!newDay && _jsx("option", { value: "", children: "\u05D1\u05D7\u05E8\u05D9 \u05D9\u05D5\u05DD" }), dayTimes.map(t => (_jsxs("option", { value: t, disabled: takenTimes.has(t), children: [t, takenTimes.has(t) ? ' (קיים)' : ''] }, t)))] }), _jsx("button", { type: "button", onClick: () => void add(), disabled: !picked || !!addError || adding, children: adding ? 'מוסיפה…' : 'אישור' })] }), _jsx("button", { type: "button", className: "pop-close", onClick: () => { setOpen(false); fieldRef.current?.focus(); }, children: "\u05E1\u05D2\u05D9\u05E8\u05D4" })] }))] }), addError && _jsx("p", { id: "new-slot-err", className: "field-error", children: addError }), lessThan48 && _jsx("p", { className: "small", children: "\u05E9\u05D9\u05DE\u05D9 \u05DC\u05D1: \u05E4\u05D7\u05D5\u05EA \u05DE\u05BE48 \u05E9\u05E2\u05D5\u05EA \u05DE\u05E2\u05DB\u05E9\u05D9\u05D5, \u05D0\u05D6 \u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05D9\u05D5\u05DB\u05DC\u05D5 \u05DC\u05D1\u05D7\u05D5\u05E8 \u05D1\u05DE\u05D5\u05E2\u05D3 \u05D4\u05D6\u05D4." }), _jsx("p", { className: "save-status", role: "status", children: addMsg && (addMsg.ok ? addMsg.text : _jsx("span", { className: "field-error", children: addMsg.text })) })] })] }));
}
