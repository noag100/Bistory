import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logEvent } from './lib/log-event';
const money = (n) => `${Number(n).toLocaleString('he-IL')} ₪`;
const itemName = (it) => (!it ? 'קינוח' : it.is_secret ? `טעימה סודית (${it.dessert_name})` : it.display_name);
function toDraft(b) {
    if (!b)
        return { id: null, name: '', description: '', size: 6, price: '', listed: true, qty: {}, priceChecked: false };
    return {
        id: b.id, name: b.name, description: b.description, size: b.size === 12 ? 12 : 6, price: String(b.box_price), listed: b.is_listed,
        qty: Object.fromEntries(b.items.map(i => [i.collection_item_id, i.quantity])), priceChecked: false,
    };
}
const sameComposition = (a, b) => {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys)
        if ((a[Number(k)] ?? 0) !== (b[Number(k)] ?? 0))
            return false;
    return true;
};
export default function ReadyBoxes({ collectionId, items }) {
    const [boxes, setBoxes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [draft, setDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState(null);
    const [notice, setNotice] = useState(null);
    const [toggling, setToggling] = useState(null);
    const byId = new Map(items.map(i => [i.id, i]));
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setLoadError(null);
        const { data, error } = await supabase.rpc('chef_ready_boxes', { p_collection_id: collectionId });
        if (error)
            setLoadError(friendlyErrorText(error, { source: 'ready_boxes', action: 'load', what: 'את המארזים' }));
        else
            setBoxes((data ?? []));
        setLoading(false);
    }, [collectionId]);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    const original = draft?.id ? boxes.find(b => b.id === draft.id) ?? null : null;
    const total = draft ? Object.values(draft.qty).reduce((a, b) => a + b, 0) : 0;
    const compositionChanged = !!draft && !!original && !sameComposition(draft.qty, toDraft(original).qty);
    const priceChanged = !!draft && !!original && Number(draft.price) !== Number(original.box_price);
    const needPriceCheck = compositionChanged && !priceChanged;
    const priceN = Number(draft?.price);
    const errors = draft
        ? [
            draft.name.trim().length < 2 ? 'צריך שם למארז (לפחות 2 תווים).' : null,
            draft.price.trim() === '' || !Number.isFinite(priceN) || priceN < 0 || priceN > 2000 ? 'צריך מחיר תקין למארז (עד 2,000 ₪).' : null,
            total !== draft.size ? `ההרכב צריך להגיע בדיוק ל־${draft.size} יחידות (כרגע ${total}).` : null,
            needPriceCheck && !draft.priceChecked ? 'ההרכב השתנה: צריך לשנות מחיר, או לסמן שהמחיר מתאים.' : null,
        ].filter(Boolean)
        : [];
    const setQty = (id, n) => setDraft(d => (d ? { ...d, qty: { ...d.qty, [id]: Math.max(0, n) }, priceChecked: false } : d));
    const save = async () => {
        if (!draft || errors.length || !supabase)
            return;
        setSaving(true);
        setSaveError(null);
        const payload = Object.entries(draft.qty).filter(([, q]) => q > 0).map(([id, q]) => ({ collection_item_id: Number(id), quantity: q }));
        const { data, error } = await supabase.rpc('chef_save_ready_box', {
            p_collection_id: collectionId, p_id: draft.id, p_name: draft.name, p_description: draft.description, p_size: draft.size,
            p_price: priceN, p_is_listed: draft.listed, p_items: payload,
        });
        const row = (Array.isArray(data) ? data[0] : data);
        setSaving(false);
        if (error || !row) {
            setSaveError(error ? friendlyErrorText(error, { source: 'ready_boxes', action: 'other', context: { op: 'save' } }) : 'המארז לא נשמר.');
            return;
        }
        void logEvent(draft.id ? 'record_updated' : 'record_created', {
            table: 'ready_boxes', record_id: row.id, what: draft.id ? `מארז מוכן נשמר: ${row.name}` : `מארז מוכן חדש: ${row.name}`,
            ...(draft.id ? { fields: ['name', 'description', 'size', 'box_price', 'is_listed', 'items'] } : {}),
        });
        setBoxes(list => (list.some(b => b.id === row.id) ? list.map(b => (b.id === row.id ? row : b)) : [...list, row]));
        setNotice(draft.id ? `נשמר: ${row.name}` : `נוסף מארז: ${row.name}`);
        setDraft(null);
    };
    const toggle = async (b) => {
        if (!supabase)
            return;
        setToggling(b.id);
        const { data, error } = await supabase.rpc('chef_set_ready_box_listed', { p_id: b.id, p_is_listed: !b.is_listed });
        const row = (Array.isArray(data) ? data[0] : data);
        setToggling(null);
        if (error || !row) {
            setNotice(`לא נשמר. ${error ? friendlyErrorText(error, { source: 'ready_boxes', action: 'other', context: { op: 'toggle' } }) : 'נסי שוב בעוד רגע.'}`);
            return;
        }
        void logEvent('record_updated', { table: 'ready_boxes', record_id: row.id, fields: ['is_listed'], what: `מארז מוכן "${row.name}" ${row.is_listed ? 'מוצג באתר' : 'הוסתר מהאתר'}` });
        setBoxes(list => list.map(x => (x.id === row.id ? row : x)));
    };
    const editor = draft && (_jsxs("form", { className: "card box-edit", onSubmit: e => { e.preventDefault(); void save(); }, noValidate: true, "aria-labelledby": "box-edit-title", children: [_jsx("h3", { id: "box-edit-title", children: draft.id ? `עריכת המארז "${original?.name ?? ''}"` : 'מארז חדש' }), _jsx("label", { htmlFor: "box-name", children: "\u05E9\u05DD \u05D4\u05DE\u05D0\u05E8\u05D6 *" }), _jsx("input", { id: "box-name", type: "text", value: draft.name, onChange: e => setDraft({ ...draft, name: e.target.value }) }), _jsx("label", { htmlFor: "box-desc", children: "\u05EA\u05D9\u05D0\u05D5\u05E8" }), _jsx("textarea", { id: "box-desc", rows: 2, value: draft.description, onChange: e => setDraft({ ...draft, description: e.target.value }) }), _jsxs("fieldset", { className: "size-pick", children: [_jsx("legend", { children: "\u05D2\u05D5\u05D3\u05DC \u05D4\u05DE\u05D0\u05E8\u05D6" }), [6, 12].map(n => (_jsxs("label", { className: "check", children: [_jsx("input", { type: "radio", name: "box-size", checked: draft.size === n, onChange: () => setDraft({ ...draft, size: n, priceChecked: false }) }), n, " \u05D9\u05D7\u05D9\u05D3\u05D5\u05EA"] }, n)))] }), _jsxs("fieldset", { className: "compo", children: [_jsxs("legend", { children: ["\u05D4\u05E8\u05DB\u05D1 ", _jsxs("span", { className: `count${total === draft.size ? ' ok' : ''}`, "aria-live": "polite", children: ["\u05E0\u05D1\u05D7\u05E8\u05D5 ", total, " \u05DE\u05EA\u05D5\u05DA ", draft.size] })] }), items.map(it => {
                        const q = draft.qty[it.id] ?? 0;
                        const short = q > 0 && it.available_quantity < q;
                        return (_jsxs("div", { className: "compo-row", children: [_jsxs("span", { className: "compo-name", children: [itemName(it), short && _jsxs("span", { className: "small warn", children: [" \u00B7 ", it.available_quantity === 0 ? 'אזל במלאי' : `במלאי רק ${it.available_quantity}`] }), !it.is_listed && _jsx("span", { className: "small", children: " \u00B7 \u05DE\u05D5\u05E1\u05EA\u05E8 \u05D1\u05EA\u05E4\u05E8\u05D9\u05D8" })] }), _jsxs("div", { className: "stepper", role: "group", "aria-label": `כמות ${itemName(it)}`, children: [_jsx("button", { type: "button", className: "secondary", onClick: () => setQty(it.id, q - 1), disabled: q === 0, "aria-label": `פחות ${itemName(it)}`, children: "\u2212" }), _jsx("output", { "aria-live": "polite", children: q }), _jsx("button", { type: "button", className: "secondary", onClick: () => setQty(it.id, q + 1), disabled: total >= draft.size, "aria-label": `עוד ${itemName(it)}`, children: "+" })] })] }, it.id));
                    })] }), items.some(it => (draft.qty[it.id] ?? 0) > it.available_quantity) && (_jsx("p", { className: "warn-box", role: "note", children: "\u05D7\u05E1\u05E8 \u05DE\u05DC\u05D0\u05D9 \u05DC\u05D7\u05DC\u05E7 \u05DE\u05D4\u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD. \u05DC\u05D0 \u05D9\u05D4\u05D9\u05D4 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05D0\u05EA \u05D4\u05DE\u05D0\u05E8\u05D6 \u05E2\u05D3 \u05E9\u05EA\u05E2\u05D3\u05DB\u05E0\u05D9 \u05DE\u05DC\u05D0\u05D9." })), _jsx("label", { htmlFor: "box-price", children: "\u05DE\u05D7\u05D9\u05E8 \u05D4\u05DE\u05D0\u05E8\u05D6 (\u20AA) *" }), _jsx("input", { id: "box-price", type: "number", inputMode: "decimal", min: 0, max: 2000, step: "0.5", value: draft.price, className: needPriceCheck ? 'attention' : undefined, onChange: e => setDraft({ ...draft, price: e.target.value }) }), needPriceCheck && (_jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: draft.priceChecked, onChange: e => setDraft({ ...draft, priceChecked: e.target.checked }) }), "\u05D4\u05DE\u05D7\u05D9\u05E8 \u05DE\u05EA\u05D0\u05D9\u05DD \u05DC\u05D4\u05E8\u05DB\u05D1 \u05D4\u05D7\u05D3\u05E9"] })), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: draft.listed, onChange: e => setDraft({ ...draft, listed: e.target.checked }) }), "\u05DE\u05D5\u05E6\u05D2 \u05DC\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA"] }), errors.length > 0 && (_jsx("ul", { className: "field-error errs", children: errors.map(e => _jsx("li", { children: e }, e)) })), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "submit", disabled: saving || errors.length > 0, children: saving ? 'שומרת…' : draft.id ? 'שמירת המארז' : 'הוספת המארז' }), _jsx("button", { type: "button", className: "secondary", onClick: () => { setDraft(null); setSaveError(null); }, disabled: saving, children: "\u05D1\u05D9\u05D8\u05D5\u05DC" })] }), _jsx("p", { className: "save-status", role: "status", children: saveError && _jsxs("span", { className: "field-error", children: ["\u05DC\u05D0 \u05E0\u05E9\u05DE\u05E8: ", saveError] }) })] }));
    return (_jsxs("section", { className: "card boxes", "aria-labelledby": "boxes-title", children: [_jsx("h2", { id: "boxes-title", children: "\u05DE\u05D0\u05E8\u05D6\u05D9\u05DD \u05DE\u05D5\u05DB\u05E0\u05D9\u05DD" }), _jsx("p", { className: "small", children: "\u05DE\u05D0\u05E8\u05D6 \u05D1\u05D4\u05E8\u05DB\u05D1 \u05E7\u05D1\u05D5\u05E2 \u05D5\u05D1\u05DE\u05D7\u05D9\u05E8 \u05DE\u05E9\u05DC\u05D5. \u05D4\u05DE\u05D7\u05D9\u05E8 \u05E0\u05E7\u05D1\u05E2 \u05D9\u05D3\u05E0\u05D9\u05EA \u05D5\u05DC\u05D0 \u05DE\u05D7\u05D5\u05E9\u05D1 \u05DE\u05D4\u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD. \u05DE\u05D0\u05E8\u05D6\u05D9\u05DD \u05DC\u05D0 \u05E0\u05DE\u05D7\u05E7\u05D9\u05DD, \u05E8\u05E7 \u05DE\u05D5\u05E1\u05EA\u05E8\u05D9\u05DD." }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05DE\u05D0\u05E8\u05D6\u05D9\u05DD\u2026" }), loadError && _jsxs("div", { role: "alert", children: [_jsx("p", { className: "field-error", children: loadError }), _jsx("button", { onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] }), notice && _jsx("p", { className: "notice-ok", role: "status", children: notice }), draft && !draft.id && editor, _jsx("ul", { className: "box-list", children: boxes.map(b => (_jsx("li", { className: b.is_listed ? '' : 'muted', children: draft?.id === b.id ? editor : (_jsxs(_Fragment, { children: [_jsxs("div", { className: "box-head", children: [_jsx("strong", { children: b.name }), _jsxs("span", { className: "pill", children: [b.size, " \u05D9\u05D7\u05D9\u05D3\u05D5\u05EA"] }), _jsx("span", { className: `pill${b.is_listed ? '' : ' sold'}`, children: b.is_listed ? 'מוצג' : 'מוסתר' }), _jsx("strong", { className: "box-price", children: money(b.box_price) })] }), b.items.some(i => (byId.get(i.collection_item_id)?.available_quantity ?? 0) < i.quantity) && (_jsx("p", { className: "small warn", children: "\u05D7\u05E1\u05E8 \u05DE\u05DC\u05D0\u05D9: \u05DC\u05D0 \u05D9\u05D4\u05D9\u05D4 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05E2\u05D3 \u05E9\u05EA\u05E2\u05D3\u05DB\u05E0\u05D9 \u05DE\u05DC\u05D0\u05D9." })), _jsxs("p", { className: "small", children: [b.items.map(i => `${i.quantity} ${itemName(byId.get(i.collection_item_id))}`).join(' · '), b.active_orders > 0 && ` · הזמנות: ${b.active_orders}`] }), _jsxs("div", { className: "actions", children: [_jsx("button", { className: "secondary", onClick: () => { setDraft(toDraft(b)); setNotice(null); setSaveError(null); }, disabled: !!draft, "aria-label": `עריכת המארז ${b.name}`, children: "\u05E2\u05E8\u05D9\u05DB\u05D4" }), _jsx("button", { className: "secondary", onClick: () => void toggle(b), disabled: toggling === b.id || !!draft, "aria-label": toggling === b.id ? undefined : `${b.is_listed ? 'הסתרה מלקוחות' : 'הצגה ללקוחות'}: ${b.name}`, children: toggling === b.id ? 'שומרת…' : b.is_listed ? 'הסתרה מלקוחות' : 'הצגה ללקוחות' })] })] })) }, b.id))) }), !draft && !loading && !loadError && (_jsx("button", { onClick: () => { setDraft(toDraft(null)); setNotice(null); setSaveError(null); }, children: "+ \u05DE\u05D0\u05E8\u05D6 \u05D7\u05D3\u05E9" }))] }));
}
