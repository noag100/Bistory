import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { supabase } from './supabase';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logEvent } from './lib/log-event';
// בשליחה עם שגיאות: הפוקוס עובר לשדה השגוי הראשון
const focusFirstInvalid = (form) => window.setTimeout(() => form?.querySelector('[aria-invalid="true"]')?.focus(), 0);
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
function nameError(v) {
    const n = v.trim().length;
    if (n === 0)
        return 'צריך למלא שם.';
    if (n < 2)
        return 'השם קצר מדי.';
    if (n > 60)
        return 'השם ארוך מדי (עד 60 תווים).';
    return null;
}
const textError = (v) => (v.length > 300 ? 'עד 300 תווים.' : null);
function Field({ id, label, value, onChange, error, hint, multiline, type = 'text', inputMode, required, placeholder }) {
    const describedBy = [error ? `${id}-err` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;
    return (_jsxs(_Fragment, { children: [_jsxs("label", { htmlFor: id, children: [label, required && _jsx("span", { "aria-hidden": "true", children: " *" })] }), multiline ? (_jsx("textarea", { id: id, rows: 2, value: value, placeholder: placeholder, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy, onChange: e => onChange(e.target.value) })) : (_jsx("input", { id: id, type: type, inputMode: inputMode, value: value, placeholder: placeholder, required: required, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy, onChange: e => onChange(e.target.value) })), hint && !error && _jsx("p", { id: `${id}-hint`, className: "small", children: hint }), error && _jsx("p", { id: `${id}-err`, className: "field-error", children: error })] }));
}
/** טופס הוספת קינוח חדש לקולקציה */
export function AddDessert({ collectionId, onAdded, onCancel }) {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [price, setPrice] = useState('');
    const [qty, setQty] = useState('0');
    const [key] = useState(newKey);
    const [touched, setTouched] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const priceN = Number(price);
    const qtyN = Number(qty);
    const errs = {
        name: nameError(name),
        description: textError(description),
        price: price.trim() === '' ? 'צריך למלא מחיר.' : !Number.isFinite(priceN) || priceN < 0 ? 'מחיר לא תקין.' : priceN > 1000 ? 'עד 1,000 ₪.' : Math.round(priceN * 100) !== priceN * 100 ? 'עד שתי ספרות אחרי הנקודה.' : null,
        qty: qty.trim() === '' || !Number.isInteger(qtyN) || qtyN < 0 ? 'כמות צריכה להיות מספר שלם, 0 ומעלה.' : qtyN > 999 ? 'עד 999.' : null,
    };
    const invalid = Object.values(errs).some(Boolean);
    const show = (e) => (touched ? e : null);
    const submit = async (form) => {
        setTouched(true);
        if (invalid)
            focusFirstInvalid(form);
        if (invalid || !supabase)
            return;
        setSaving(true);
        setError(null);
        const { data, error: err } = await supabase.rpc('chef_add_dessert', {
            p_collection_id: collectionId, p_name: name, p_description: description, p_ingredients: '',
            p_weekly_price: priceN, p_initial_quantity: qtyN, p_operation_key: key,
        });
        const row = (Array.isArray(data) ? data[0] : data);
        setSaving(false);
        if (err || !row) {
            setError(err ? friendlyErrorText(err, { source: 'dessert_forms', action: 'other', context: { op: 'add' } }) : 'הקינוח לא נוסף.');
            return;
        }
        void logEvent('record_created', { table: 'collection_items', record_id: row.id, what: `קינוח חדש בקולקציה: ${row.display_name}, ${row.available_quantity} יחידות` });
        onAdded(row, { description: description.trim(), ingredients: '' });
    };
    return (_jsxs("section", { className: "card add-card", "aria-labelledby": "add-title", children: [_jsx("h2", { id: "add-title", children: "\u05E7\u05D9\u05E0\u05D5\u05D7 \u05D7\u05D3\u05E9" }), _jsxs("form", { onSubmit: e => { e.preventDefault(); void submit(e.currentTarget); }, noValidate: true, children: [_jsx(Field, { id: "add-name", label: "\u05E9\u05DD \u05D4\u05E7\u05D9\u05E0\u05D5\u05D7", value: name, onChange: setName, error: show(errs.name), required: true }), _jsx(Field, { id: "add-desc", label: "\u05EA\u05D9\u05D0\u05D5\u05E8", value: description, onChange: setDescription, error: show(errs.description), multiline: true }), _jsxs("div", { className: "two", children: [_jsx("div", { children: _jsx(Field, { id: "add-price", label: "\u05DE\u05D7\u05D9\u05E8 \u05E9\u05D1\u05D5\u05E2\u05D9 \u05DC\u05D9\u05D7\u05D9\u05D3\u05D4 (\u20AA)", value: price, onChange: setPrice, error: show(errs.price), type: "number", inputMode: "decimal", required: true }) }), _jsx("div", { children: _jsx(Field, { id: "add-qty", label: "\u05DB\u05DE\u05D4 \u05D9\u05D7\u05D9\u05D3\u05D5\u05EA \u05D6\u05DE\u05D9\u05E0\u05D5\u05EA \u05DC\u05D4\u05D6\u05DE\u05E0\u05D4", value: qty, onChange: setQty, error: show(errs.qty), type: "number", inputMode: "numeric", hint: "\u05DE\u05E1\u05E4\u05E8 \u05D4\u05D9\u05D7\u05D9\u05D3\u05D5\u05EA \u05E9\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05D9\u05D5\u05DB\u05DC\u05D5 \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05D4\u05E9\u05D1\u05D5\u05E2. \u05E0\u05E8\u05E9\u05DD \u05D1\u05D9\u05D5\u05DE\u05DF \u05D4\u05DE\u05DC\u05D0\u05D9.", required: true }) })] }), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "submit", disabled: saving, children: saving ? 'מוסיפה…' : 'הוספה לקולקציה' }), _jsx("button", { type: "button", className: "secondary", onClick: onCancel, disabled: saving, children: "\u05D1\u05D9\u05D8\u05D5\u05DC" })] }), _jsx("p", { className: "save-status", role: "status", children: error && _jsxs("span", { className: "field-error", children: ["\u05D4\u05E7\u05D9\u05E0\u05D5\u05D7 \u05DC\u05D0 \u05E0\u05D5\u05E1\u05E3: ", error] }) })] })] }));
}
/** טופס עריכת שם ותיאור בתוך כרטיס קינוח */
export function EditDessert({ item, details, onSaved, onCancel }) {
    const [name, setName] = useState(item.dessert_name);
    const [description, setDescription] = useState(details.description);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const errs = { name: nameError(name), description: textError(description) };
    const invalid = Object.values(errs).some(Boolean);
    const p = `edit-${item.id}`;
    const submit = async () => {
        if (invalid || !supabase)
            return;
        setSaving(true);
        setError(null);
        // השדה "רכיבים" כבר לא מוצג במסכים. שולחים את הערך הקיים כמו שהוא, כדי לא למחוק מידע מהמסד.
        const { data, error: err } = await supabase.rpc('chef_update_dessert', { p_id: item.id, p_name: name, p_description: description, p_ingredients: details.ingredients ?? '' });
        const row = (Array.isArray(data) ? data[0] : data);
        setSaving(false);
        if (err || !row) {
            setError(err ? friendlyErrorText(err, { source: 'dessert_forms', action: 'other', context: { op: 'update' } }) : 'השינוי לא נשמר.');
            return;
        }
        void logEvent('record_updated', { table: 'desserts', record_id: row.id, fields: ['name', 'description'], what: `פרטי קינוח נשמרו: ${row.dessert_name}` });
        onSaved(row, { description: description.trim(), ingredients: details.ingredients });
    };
    return (_jsxs("form", { className: "edit-box", onSubmit: e => { e.preventDefault(); void submit(); }, noValidate: true, children: [_jsx(Field, { id: `${p}-name`, label: item.is_secret ? 'שם הקינוח האמיתי' : 'שם הקינוח', value: name, onChange: setName, error: errs.name, hint: item.is_secret ? 'ללקוחות יוצג "טעימה סודית".' : undefined, required: true }), _jsx(Field, { id: `${p}-desc`, label: "\u05EA\u05D9\u05D0\u05D5\u05E8", value: description, onChange: setDescription, error: errs.description, multiline: true }), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "submit", disabled: saving || invalid, children: saving ? 'שומרת…' : 'שמירת פרטים' }), _jsx("button", { type: "button", className: "secondary", onClick: onCancel, disabled: saving, children: "\u05D1\u05D9\u05D8\u05D5\u05DC" })] }), _jsx("p", { className: "save-status", role: "status", children: error && _jsxs("span", { className: "field-error", children: ["\u05DC\u05D0 \u05E0\u05E9\u05DE\u05E8: ", error] }) })] }));
}
