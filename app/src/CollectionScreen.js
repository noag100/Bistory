import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { configError, supabase } from './supabase';
import PickupSlots from './PickupSlots';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logError } from './lib/error-logging/log-error';
import { logEvent } from './lib/log-event';
import AdminLayout from './AdminHeader';
import ReadyBoxes from './ReadyBoxes';
import { AddDessert, EditDessert } from './DessertForms';
import CollectionPanel from './CollectionPanel';
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
const when = (iso) => new Date(iso).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Jerusalem' });
function stockError(value) {
    if (value.trim() === '')
        return 'צריך למלא כמות.';
    const n = Number(value);
    if (!Number.isInteger(n))
        return 'הכמות צריכה להיות מספר שלם.';
    if (n < 0)
        return 'הכמות לא יכולה להיות שלילית.';
    if (n > 999)
        return 'הכמות גבוהה מדי (עד 999).';
    return null;
}
const money = (n) => `${Number(n).toLocaleString('he-IL')} ₪`;
function priceError(value) {
    if (value.trim() === '')
        return 'צריך למלא מחיר.';
    const n = Number(value);
    if (!Number.isFinite(n))
        return 'המחיר צריך להיות מספר.';
    if (n < 0)
        return 'המחיר לא יכול להיות שלילי.';
    if (n > 1000)
        return 'המחיר גבוה מדי (עד 1,000 ₪).';
    if (Math.round(n * 100) !== n * 100)
        return 'עד שתי ספרות אחרי הנקודה.';
    return null;
}
export default function CollectionScreen() {
    const [collections, setCollections] = useState([]);
    const [selected, setSelected] = useState(null);
    const [colLoading, setColLoading] = useState(true);
    const [items, setItems] = useState([]);
    const [drafts, setDrafts] = useState({});
    const [saves, setSaves] = useState({});
    const [stockDrafts, setStockDrafts] = useState({});
    const [stockKeys, setStockKeys] = useState({});
    const [stockStates, setStockStates] = useState({});
    const [details, setDetails] = useState({});
    const [editing, setEditing] = useState(null);
    const [adding, setAdding] = useState(false);
    const [open, setOpen] = useState(null);
    const [notice, setNotice] = useState(null);
    const [history, setHistory] = useState({});
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(configError);
    // הקולקציות: האחרונה ראשונה. אחרי שינוי בוחרים את הקולקציה ששונתה.
    const loadCollections = useCallback(async (pick) => {
        if (!supabase)
            return;
        setColLoading(true);
        setLoadError(null);
        const { data, error } = await supabase.rpc('chef_collections');
        if (error) {
            setLoadError(friendlyErrorText(error, { source: 'collection_screen', action: 'load', what: 'את הקולקציות' }));
            setColLoading(false);
            setLoading(false);
            return;
        }
        const rows = (data ?? []);
        setCollections(rows);
        setSelected(s => pick ?? (rows.some(c => c.id === s) ? s : rows[0]?.id ?? null));
        setColLoading(false);
        if (rows.length === 0)
            setLoading(false);
    }, []);
    const load = useCallback(async () => {
        if (!supabase || selected === null)
            return;
        setLoading(true);
        setLoadError(null);
        setOpen(null);
        setEditing(null);
        setAdding(false);
        const [{ data, error }, det] = await Promise.all([
            supabase.rpc('chef_collection_items', { p_collection_id: selected }),
            supabase.rpc('chef_dessert_details', { p_collection_id: selected }),
        ]);
        if (!det.error) {
            setDetails(Object.fromEntries((det.data ?? []).map(d => [d.id, { description: d.description, ingredients: d.ingredients }])));
        }
        if (error) {
            setLoadError(friendlyErrorText(error, { source: 'collection_screen', action: 'load', what: 'את הקינוחים' }));
        }
        else {
            const rows = (data ?? []);
            setItems(rows);
            setDrafts(Object.fromEntries(rows.map(r => [r.id, { price: String(r.weekly_price), listed: r.is_listed }])));
            setSaves({});
            setStockDrafts(Object.fromEntries(rows.map(r => [r.id, String(r.available_quantity)])));
            setStockStates({});
            setHistory({});
        }
        setLoading(false);
    }, [selected]);
    useEffect(() => {
        if (supabase)
            void loadCollections();
        else {
            setLoading(false);
            setColLoading(false);
        }
    }, [loadCollections]);
    useEffect(() => { void load(); }, [load]);
    const current = collections.find(c => c.id === selected) ?? null;
    const update = (id, patch) => {
        setDrafts(d => ({ ...d, [id]: { ...d[id], ...patch } }));
        setSaves(s => ({ ...s, [id]: { kind: 'idle' } }));
    };
    const save = async (item) => {
        const draft = drafts[item.id];
        const invalid = priceError(draft.price);
        if (invalid || !supabase)
            return;
        setSaves(s => ({ ...s, [item.id]: { kind: 'saving' } }));
        const { data, error } = await supabase.rpc('chef_update_collection_item', {
            p_id: item.id,
            p_weekly_price: Number(draft.price),
            p_is_listed: draft.listed,
        });
        const row = (Array.isArray(data) ? data[0] : data);
        if (error || !row) {
            setSaves(s => ({ ...s, [item.id]: { kind: 'error', message: error ? friendlyErrorText(error, { source: 'collection_screen', action: 'other', context: { op: 'update_item' } }) : 'השינוי לא נשמר.' } }));
            return;
        }
        void logEvent('record_updated', {
            table: 'collection_items', record_id: row.id, fields: ['weekly_price', 'is_listed'],
            what: `קינוח בקולקציה נשמר: ${row.display_name}, ${row.weekly_price} ₪, ${row.is_listed ? 'מוצג' : 'מוסתר'}`,
        });
        setItems(list => list.map(i => (i.id === row.id ? row : i)));
        setDrafts(d => ({ ...d, [row.id]: { price: String(row.weekly_price), listed: row.is_listed } }));
        setSaves(s => ({ ...s, [row.id]: { kind: 'saved' } }));
    };
    const loadHistory = async (id) => {
        if (!supabase)
            return;
        setHistory(h => ({ ...h, [id]: 'loading' }));
        const { data, error } = await supabase.rpc('chef_stock_history', { p_id: id });
        if (error)
            void logError({ source: 'collection_screen', error, context: { op: 'stock_history', id } });
        setHistory(h => ({ ...h, [id]: error ? 'error' : (data ?? []) }));
    };
    const updateStockDraft = (id, value) => {
        setStockDrafts(d => ({ ...d, [id]: value }));
        setStockKeys(k => ({ ...k, [id]: newKey() }));
        setStockStates(s => ({ ...s, [id]: { kind: 'idle' } }));
    };
    const saveStock = async (item) => {
        const value = stockDrafts[item.id];
        if (stockError(value) || !supabase)
            return;
        const key = stockKeys[item.id] ?? newKey();
        setStockKeys(k => ({ ...k, [item.id]: key }));
        setStockStates(s => ({ ...s, [item.id]: { kind: 'saving' } }));
        const { data, error } = await supabase.rpc('chef_set_stock', {
            p_id: item.id,
            p_new_quantity: Number(value),
            p_operation_key: key,
        });
        const row = (Array.isArray(data) ? data[0] : data);
        if (error || !row) {
            // אותו מספר פעולה נשאר, כך שניסיון חוזר לא יירשם פעמיים.
            setStockStates(s => ({ ...s, [item.id]: { kind: 'error', message: error ? friendlyErrorText(error, { source: 'collection_screen', action: 'other', context: { op: 'set_stock' } }) : 'המלאי לא עודכן.' } }));
            return;
        }
        void logEvent('record_updated', {
            table: 'collection_items', record_id: row.id, fields: ['available_quantity'],
            what: `המלאי עודכן: ${item.display_name}, מ־${item.available_quantity} ל־${row.available_quantity}`,
        });
        const delta = row.available_quantity - item.available_quantity;
        setItems(list => list.map(i => (i.id === row.id ? { ...i, available_quantity: row.available_quantity } : i)));
        setStockDrafts(d => ({ ...d, [row.id]: String(row.available_quantity) }));
        setStockKeys(k => ({ ...k, [row.id]: newKey() }));
        setStockStates(s => ({ ...s, [row.id]: { kind: 'saved', delta } }));
        if (history[row.id])
            void loadHistory(row.id);
    };
    return (_jsx(_Fragment, { children: _jsx(AdminLayout, { current: "#/admin/catalog", children: _jsxs("main", { id: "main-content", tabIndex: -1, children: [_jsx("h1", { children: "\u05E0\u05D9\u05D4\u05D5\u05DC \u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4" }), _jsx("p", { className: "small", children: "\u05DB\u05D0\u05DF \u05E4\u05D5\u05EA\u05D7\u05D9\u05DD \u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05E9\u05D1\u05D5\u05E2\u05D9\u05EA \u05D5\u05DE\u05E4\u05E8\u05E1\u05DE\u05D9\u05DD \u05D0\u05D5\u05EA\u05D4, \u05DE\u05D5\u05E1\u05D9\u05E4\u05D9\u05DD \u05D5\u05E2\u05D5\u05E8\u05DB\u05D9\u05DD \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD, \u05DE\u05E9\u05E0\u05D9\u05DD \u05DE\u05D7\u05D9\u05E8 \u05E9\u05D1\u05D5\u05E2\u05D9, \u05DE\u05E1\u05EA\u05D9\u05E8\u05D9\u05DD \u05D0\u05D5 \u05DE\u05E6\u05D9\u05D2\u05D9\u05DD \u05E7\u05D9\u05E0\u05D5\u05D7, \u05DE\u05E2\u05D3\u05DB\u05E0\u05D9\u05DD \u05DE\u05DC\u05D0\u05D9, \u05D5\u05DE\u05E0\u05D4\u05DC\u05D9\u05DD \u05DE\u05D0\u05E8\u05D6\u05D9\u05DD \u05DE\u05D5\u05DB\u05E0\u05D9\u05DD \u05D5\u05DE\u05D5\u05E2\u05D3\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3. \u05DB\u05DC \u05E9\u05D9\u05E0\u05D5\u05D9 \u05D1\u05DE\u05DC\u05D0\u05D9 \u05E0\u05E8\u05E9\u05DD \u05D1\u05D9\u05D5\u05DE\u05DF \u05EA\u05E0\u05D5\u05E2\u05D5\u05EA \u05D4\u05DE\u05DC\u05D0\u05D9." }), colLoading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D5\u05EA\u2026" }), !colLoading && !(loadError && collections.length === 0) && (_jsx(CollectionPanel, { collections: collections, current: current, onSelect: id => { setSelected(id); setNotice(null); }, onChanged: (id, text) => { setNotice(text); void loadCollections(id); } }, collections.length)), current && !loading && !loadError && (_jsxs("div", { className: "sec-head", children: [_jsx("h2", { children: "\u05D4\u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD \u05D1\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4" }), !adding && _jsx("button", { className: "add-btn", onClick: () => { setAdding(true); setNotice(null); }, children: "+ \u05D4\u05D5\u05E1\u05E4\u05EA \u05E7\u05D9\u05E0\u05D5\u05D7" })] })), adding && (_jsx(AddDessert, { collectionId: current.id, onCancel: () => setAdding(false), onAdded: (row, d) => {
                            setItems(list => [...list, row]);
                            setDetails(x => ({ ...x, [row.id]: d }));
                            setDrafts(x => ({ ...x, [row.id]: { price: String(row.weekly_price), listed: row.is_listed } }));
                            setStockDrafts(x => ({ ...x, [row.id]: String(row.available_quantity) }));
                            setAdding(false);
                            setNotice(`נוסף לקולקציה: ${row.display_name}`);
                            setCollections(cs => cs.map(c => (c.id === current.id ? { ...c, items: c.items + 1 } : c)));
                        } })), notice && _jsx("p", { className: "notice-ok", role: "status", children: notice }), current && loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD \u05DE\u05D4\u05DE\u05E1\u05D3\u2026" }), loadError && (_jsxs("div", { className: "card error", role: "alert", children: [_jsx("p", { children: loadError }), supabase && _jsx("button", { onClick: () => void (current ? load() : loadCollections()), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), current && !loading && !loadError && items.length === 0 && (_jsx("p", { className: "card", children: "\u05D0\u05D9\u05DF \u05E2\u05D3\u05D9\u05D9\u05DF \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD \u05D1\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4. \u05DE\u05D5\u05E1\u05D9\u05E4\u05D9\u05DD \u05E2\u05DD \"+ \u05D4\u05D5\u05E1\u05E4\u05EA \u05E7\u05D9\u05E0\u05D5\u05D7\"." })), _jsx("div", { className: "dlist", children: items.map(item => {
                            const draft = drafts[item.id];
                            if (!draft)
                                return null;
                            const err = priceError(draft.price);
                            const dirty = draft.price !== String(item.weekly_price) || draft.listed !== item.is_listed;
                            const state = saves[item.id] ?? { kind: 'idle' };
                            const priceId = `price-${item.id}`;
                            return (_jsxs("article", { className: `card dessert${item.is_listed ? '' : ' hidden-item'}${open === item.id ? ' open' : ''}`, children: [_jsxs("div", { className: "d-head", children: [_jsxs("div", { className: "d-main", children: [_jsxs("h2", { children: [item.display_name, item.is_secret && _jsx("span", { className: "pill", children: "\u05E1\u05D5\u05D3\u05D9" })] }), _jsxs("p", { className: "d-meta", children: [money(item.weekly_price), " \u05DC\u05D9\u05D7\u05D9\u05D3\u05D4", _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), item.available_quantity === 0 ? _jsx("span", { className: "pill sold", children: "\u05D0\u05D6\u05DC" }) : `מלאי ${item.available_quantity}`, _jsx("span", { "aria-hidden": "true", children: " \u00B7 " }), item.is_listed ? 'מוצג' : 'מוסתר'] })] }), _jsx("button", { className: "secondary", "aria-expanded": open === item.id, "aria-controls": `body-${item.id}`, onClick: () => { setOpen(open === item.id ? null : item.id); setEditing(null); }, "aria-label": `${open === item.id ? 'סגירת' : 'עריכת'} ${item.display_name}`, children: open === item.id ? 'סגירה' : 'עריכה' })] }), open === item.id && _jsxs("div", { className: "d-body", id: `body-${item.id}`, children: [item.is_secret && _jsxs("p", { className: "small", children: ["\u05D1\u05E4\u05D5\u05E2\u05DC: ", item.dessert_name, ". \u05DC\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05DE\u05D5\u05E6\u05D2 \u05E8\u05E7 \"\u05D8\u05E2\u05D9\u05DE\u05D4 \u05E1\u05D5\u05D3\u05D9\u05EA\"."] }), editing === item.id ? (_jsx(EditDessert, { item: item, details: details[item.id] ?? { description: '', ingredients: '' }, onCancel: () => setEditing(null), onSaved: (row, d) => {
                                                    setItems(list => list.map(i => (i.id === row.id ? { ...i, display_name: row.display_name, dessert_name: row.dessert_name } : i)));
                                                    setDetails(x => ({ ...x, [row.id]: d }));
                                                    setEditing(null);
                                                } })) : (_jsxs("div", { className: "details", children: [details[item.id]?.description && _jsx("p", { className: "small", children: details[item.id].description }), _jsx("button", { className: "link-btn", onClick: () => setEditing(item.id), "aria-label": `עריכת פרטים: ${item.display_name}`, children: "\u05E2\u05E8\u05D9\u05DB\u05EA \u05E4\u05E8\u05D8\u05D9\u05DD" })] })), _jsx("label", { htmlFor: priceId, children: "\u05DE\u05D7\u05D9\u05E8 \u05E9\u05D1\u05D5\u05E2\u05D9 \u05DC\u05D9\u05D7\u05D9\u05D3\u05D4 (\u20AA)" }), _jsx("input", { id: priceId, type: "number", inputMode: "decimal", min: 0, max: 1000, step: "0.5", value: draft.price, "aria-invalid": err ? true : undefined, "aria-describedby": err ? `${priceId}-err` : undefined, onChange: e => update(item.id, { price: e.target.value }) }), err && _jsx("p", { id: `${priceId}-err`, className: "field-error", children: err }), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: draft.listed, onChange: e => update(item.id, { listed: e.target.checked }) }), "\u05DE\u05D5\u05E6\u05D2 \u05D1\u05EA\u05E4\u05E8\u05D9\u05D8 \u05DC\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA"] }), _jsxs("div", { className: "actions", children: [_jsx("button", { onClick: () => void save(item), disabled: !dirty || !!err || state.kind === 'saving', children: state.kind === 'saving' ? 'שומרת…' : 'שמירה' }), dirty && state.kind !== 'saving' && (_jsx("button", { className: "secondary", onClick: () => update(item.id, { price: String(item.weekly_price), listed: item.is_listed }), children: "\u05D1\u05D9\u05D8\u05D5\u05DC \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9" }))] }), _jsxs("p", { className: "save-status", role: "status", children: [state.kind === 'saved' && `נשמר במסד · ${money(item.weekly_price)} · ${item.is_listed ? 'מוצג' : 'מוסתר'}`, state.kind === 'error' && _jsxs("span", { className: "field-error", children: ["\u05DC\u05D0 \u05E0\u05E9\u05DE\u05E8: ", state.message] })] }), _jsxs("section", { className: "stock-box", "aria-labelledby": `stock-title-${item.id}`, children: [_jsxs("h3", { id: `stock-title-${item.id}`, children: ["\u05DE\u05DC\u05D0\u05D9", item.available_quantity === 0 && _jsx("span", { className: "pill sold", children: "\u05D0\u05D6\u05DC" })] }), (() => {
                                                        const sDraft = stockDrafts[item.id] ?? String(item.available_quantity);
                                                        const sErr = stockError(sDraft);
                                                        const sDirty = sDraft !== String(item.available_quantity);
                                                        const sState = stockStates[item.id] ?? { kind: 'idle' };
                                                        const stockId = `stock-${item.id}`;
                                                        const h = history[item.id];
                                                        return (_jsxs(_Fragment, { children: [_jsx("label", { htmlFor: stockId, children: "\u05DE\u05DC\u05D0\u05D9 \u05D6\u05DE\u05D9\u05DF (\u05D9\u05D7\u05D9\u05D3\u05D5\u05EA)" }), _jsxs("div", { className: "row", children: [_jsx("input", { id: stockId, type: "number", inputMode: "numeric", min: 0, max: 999, step: 1, value: sDraft, "aria-invalid": sErr ? true : undefined, "aria-describedby": sErr ? `${stockId}-err` : undefined, onChange: e => updateStockDraft(item.id, e.target.value) }), _jsx("button", { onClick: () => void saveStock(item), disabled: !sDirty || !!sErr || sState.kind === 'saving', children: sState.kind === 'saving' ? 'מעדכנת…' : 'עדכון מלאי' })] }), sErr && _jsx("p", { id: `${stockId}-err`, className: "field-error", children: sErr }), sDirty && !sErr && (_jsxs("p", { className: "small", children: ["\u05D9\u05D9\u05DB\u05EA\u05D1 \u05D1\u05D9\u05D5\u05DE\u05DF: ", signed(Number(sDraft) - item.available_quantity), " \u05D9\u05D7\u05D9\u05D3\u05D5\u05EA"] })), _jsxs("p", { className: "save-status", role: "status", children: [sState.kind === 'saved' &&
                                                                            (sState.delta === 0 ? 'אין שינוי במלאי.' : `נשמר במסד ונרשם ביומן: ${signed(sState.delta)} · מלאי זמין ${item.available_quantity}`), sState.kind === 'error' && _jsxs("span", { className: "field-error", children: ["\u05D4\u05DE\u05DC\u05D0\u05D9 \u05DC\u05D0 \u05E2\u05D5\u05D3\u05DB\u05DF: ", sState.message] })] }), _jsxs("details", { onToggle: e => { if (e.target.open && !h)
                                                                        void loadHistory(item.id); }, children: [_jsx("summary", { children: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D0\u05D7\u05E8\u05D5\u05E0\u05D9\u05DD \u05D1\u05D9\u05D5\u05DE\u05DF" }), h === 'loading' && _jsx("p", { className: "small", children: "\u05D8\u05D5\u05E2\u05E0\u05EA\u2026" }), h === 'error' && _jsx("p", { className: "field-error", children: "\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05D8\u05E2\u05D5\u05DF \u05D0\u05EA \u05D4\u05D9\u05D5\u05DE\u05DF." }), Array.isArray(h) && h.length === 0 && _jsx("p", { className: "small", children: "\u05D0\u05D9\u05DF \u05E2\u05D3\u05D9\u05D9\u05DF \u05EA\u05E0\u05D5\u05E2\u05D5\u05EA." }), Array.isArray(h) && h.length > 0 && (_jsx("ul", { className: "history", children: h.map((m, i) => (_jsxs("li", { children: [_jsx("strong", { dir: "ltr", children: signed(m.quantity_delta) }), " \u00B7 ", m.reason, _jsxs("span", { className: "small", children: [" \u00B7 ", when(m.created_at)] })] }, i))) }))] })] }));
                                                    })()] })] })] }, item.id));
                        }) }), current && !loading && !loadError && items.length > 0 && _jsx(ReadyBoxes, { collectionId: current.id, items: items }, `boxes-${current.id}`), current && !loading && !loadError && _jsx(PickupSlots, { collection: current }, `slots-${current.id}`), current && !loading && !loadError && items.length > 0 && (_jsx("p", { className: "small", children: "\u05E8\u05D5\u05E6\u05D4 \u05DC\u05D5\u05D5\u05D3\u05D0 \u05E9\u05D6\u05D4 \u05D1\u05D0\u05DE\u05EA \u05D1\u05DE\u05E1\u05D3? \u05DE\u05E9\u05E0\u05D9\u05DD, \u05E9\u05D5\u05DE\u05E8\u05D9\u05DD \u05D5\u05DE\u05E8\u05E2\u05E0\u05E0\u05D9\u05DD \u05D0\u05EA \u05D4\u05D3\u05E3 (F5). \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05E0\u05D8\u05E2\u05E0\u05D9\u05DD \u05DE\u05D7\u05D3\u05E9 \u05DE\u05BESupabase." }))] }) }) }));
}
