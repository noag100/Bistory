import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { supabase } from './supabase';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { logEvent } from './lib/log-event';
import { israelDate } from './PickupSlots';
const plainDate = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return `${d}.${m}.${y}`;
};
const addDays = (day, n) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
function emptyForm(latest) {
    const today = israelDate(new Date());
    // ברירת מחדל: מהיום שאחרי סיום הקולקציה האחרונה (או מהיום), לשבוע, עם העתקת הקינוחים של הקולקציה האחרונה
    const starts = latest && latest.ends_on >= today ? addDays(latest.ends_on, 1) : today;
    return { name: '', starts, ends: addDays(starts, 6), copyFrom: latest ? String(latest.id) : '' };
}
const formOf = (c) => ({
    name: c.name, starts: c.starts_on, ends: c.ends_on, copyFrom: '',
});
function formErrors(f, isNew) {
    const today = israelDate(new Date());
    const n = f.name.trim().length;
    return {
        name: n < 2 ? 'צריך שם לקולקציה (לפחות 2 תווים).' : n > 60 ? 'השם ארוך מדי (עד 60 תווים).' : null,
        starts: !f.starts ? 'צריך תאריך התחלה.' : null,
        ends: !f.ends ? 'צריך תאריך סיום.'
            : f.starts && f.ends < f.starts ? 'תאריך הסיום לפני תאריך ההתחלה.'
                : f.starts && f.ends > addDays(f.starts, 13) ? 'קולקציה יכולה להימשך עד שבועיים.'
                    : isNew && f.ends < today ? 'תאריך הסיום כבר עבר.' : null,
    };
}
/** טופס קולקציה: חדשה (עם העתקת קינוחים) או עריכת פרטים */
function CollectionForm({ collections, editing, onDone, onCancel }) {
    const isNew = !editing;
    const [f, setF] = useState(() => (editing ? formOf(editing) : emptyForm(collections[0])));
    const [touched, setTouched] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const errs = formErrors(f, isNew);
    const invalid = Object.values(errs).some(Boolean);
    const show = (k) => (touched ? errs[k] : null);
    const p = isNew ? 'col-new' : `col-${editing.id}`;
    const set = (patch) => setF(x => ({ ...x, ...patch }));
    const field = (key, id, label, input) => (_jsxs("div", { children: [_jsxs("label", { htmlFor: id, children: [label, " ", _jsx("span", { "aria-hidden": "true", children: "*" })] }), input, show(key) && _jsx("p", { id: `${id}-err`, className: "field-error", children: show(key) })] }));
    const aria = (key, id) => ({ 'aria-invalid': show(key) ? true : undefined, 'aria-describedby': show(key) ? `${id}-err` : undefined });
    const submit = async (form) => {
        setTouched(true);
        if (invalid) {
            window.setTimeout(() => form.querySelector('[aria-invalid="true"]')?.focus(), 0);
            return;
        }
        if (!supabase)
            return;
        setSaving(true);
        setError(null);
        const { data, error: err } = isNew
            ? await supabase.rpc('chef_create_collection', {
                p_name: f.name, p_starts_on: f.starts, p_ends_on: f.ends, p_copy_from: f.copyFrom ? Number(f.copyFrom) : null,
            })
            : await supabase.rpc('chef_update_collection', { p_id: editing.id, p_name: f.name, p_starts_on: f.starts, p_ends_on: f.ends });
        setSaving(false);
        const id = Number(Array.isArray(data) ? data[0] : data);
        if (err || !id) {
            setError(err ? friendlyErrorText(err, { source: 'collection_panel', action: 'other', context: { op: isNew ? 'create' : 'update' } }) : 'לא נשמר.');
            return;
        }
        void logEvent(isNew ? 'record_created' : 'record_updated', {
            table: 'collections', record_id: id,
            what: isNew ? `קולקציה חדשה: ${f.name.trim()}` : `פרטי הקולקציה נשמרו: ${f.name.trim()}`,
            ...(isNew ? {} : { fields: ['name', 'starts_on', 'ends_on'] }),
        });
        const source = collections.find(c => String(c.id) === f.copyFrom);
        onDone(id, isNew
            ? `נפתחה קולקציה: ${f.name.trim()}${source ? `. הקינוחים הועתקו מ"${source.name}", והמלאי שלהם 0.` : '.'} היא עוד לא מפורסמת באתר.`
            : `נשמרו פרטי הקולקציה: ${f.name.trim()}`);
    };
    return (_jsxs("form", { className: "card add-card", noValidate: true, onSubmit: e => { e.preventDefault(); void submit(e.currentTarget); }, "aria-labelledby": `${p}-title`, children: [_jsx("h2", { id: `${p}-title`, children: isNew ? 'קולקציה חדשה' : 'עריכת פרטי הקולקציה' }), field('name', `${p}-name`, 'שם הקולקציה', (_jsx("input", { id: `${p}-name`, type: "text", value: f.name, placeholder: "\u05DC\u05DE\u05E9\u05DC: \u05E9\u05D1\u05D5\u05E2 27.12", onChange: e => set({ name: e.target.value }), ...aria('name', `${p}-name`) }))), _jsxs("div", { className: "two", children: [field('starts', `${p}-starts`, 'מתאריך', (_jsx("input", { id: `${p}-starts`, type: "date", value: f.starts, onChange: e => set({ starts: e.target.value }), ...aria('starts', `${p}-starts`) }))), field('ends', `${p}-ends`, 'עד תאריך', (_jsx("input", { id: `${p}-ends`, type: "date", value: f.ends, min: f.starts, onChange: e => set({ ends: e.target.value }), ...aria('ends', `${p}-ends`) })))] }), _jsx("p", { className: "small", children: "\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05DE\u05D6\u05DE\u05D9\u05E0\u05D5\u05EA \u05E2\u05D3 48 \u05E9\u05E2\u05D5\u05EA \u05DC\u05E4\u05E0\u05D9 \u05DE\u05D5\u05E2\u05D3 \u05D4\u05D0\u05D9\u05E1\u05D5\u05E3. \u05D0\u05D9\u05DF \u05DE\u05D5\u05E2\u05D3 \u05E1\u05D2\u05D9\u05E8\u05D4 \u05E0\u05E4\u05E8\u05D3." }), isNew && collections.length > 0 && (_jsxs(_Fragment, { children: [_jsx("label", { htmlFor: `${p}-copy`, children: "\u05D4\u05E2\u05EA\u05E7\u05EA \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD" }), _jsxs("select", { className: "u-select", id: `${p}-copy`, value: f.copyFrom, onChange: e => set({ copyFrom: e.target.value }), "aria-describedby": `${p}-copy-hint`, children: [_jsx("option", { value: "", children: "\u05D1\u05DC\u05D9 \u05D4\u05E2\u05EA\u05E7\u05D4: \u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05E8\u05D9\u05E7\u05D4" }), collections.map(c => (_jsxs("option", { value: c.id, children: ["\u05DE\"", c.name, "\" (", plainDate(c.starts_on), "), ", c.items, " \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD"] }, c.id)))] }), _jsx("p", { id: `${p}-copy-hint`, className: "small", children: "\u05D4\u05EA\u05E4\u05E8\u05D9\u05D8 \u05E2\u05D5\u05D1\u05E8 \u05DC\u05E9\u05D1\u05D5\u05E2 \u05D4\u05D7\u05D3\u05E9: \u05D4\u05E9\u05DD, \u05D4\u05DE\u05D7\u05D9\u05E8, \u05DE\u05D5\u05E6\u05D2 \u05D0\u05D5 \u05DE\u05D5\u05E1\u05EA\u05E8, \u05D5\u05D4\u05D8\u05E2\u05D9\u05DE\u05D4 \u05D4\u05E1\u05D5\u05D3\u05D9\u05EA. \u05D4\u05DE\u05DC\u05D0\u05D9 \u05DE\u05EA\u05D7\u05D9\u05DC \u05DE\u05BE0, \u05D5\u05DE\u05D5\u05E2\u05D3\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3 \u05D5\u05DE\u05D0\u05E8\u05D6\u05D9\u05DD \u05DC\u05D0 \u05DE\u05D5\u05E2\u05EA\u05E7\u05D9\u05DD." })] })), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "submit", disabled: saving, children: saving ? 'שומרת…' : isNew ? 'פתיחת הקולקציה' : 'שמירת פרטים' }), _jsx("button", { type: "button", className: "secondary", onClick: onCancel, disabled: saving, children: "\u05D1\u05D9\u05D8\u05D5\u05DC" })] }), _jsx("p", { className: "save-status", role: "status", children: error && _jsxs("span", { className: "field-error", children: ["\u05DC\u05D0 \u05E0\u05E9\u05DE\u05E8: ", error] }) })] }));
}
/** בראש מסך ניהול הקולקציה: בחירת קולקציה, הפרטים שלה, פרסום, וקולקציה חדשה */
export default function CollectionPanel({ collections, current, onSelect, onChanged }) {
    const [mode, setMode] = useState(collections.length === 0 ? 'new' : 'view');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const publish = async (c) => {
        if (!supabase)
            return;
        setBusy(true);
        setError(null);
        const { error: err } = await supabase.rpc('chef_set_collection_published', { p_id: c.id, p_published: !c.is_published });
        setBusy(false);
        if (err) {
            setError(friendlyErrorText(err, { source: 'collection_panel', action: 'other', context: { op: 'publish' } }));
            return;
        }
        void logEvent('record_updated', { table: 'collections', record_id: c.id, fields: ['is_published'], what: c.is_published ? `הקולקציה "${c.name}" הוסרה מהאתר` : `הקולקציה "${c.name}" פורסמה באתר` });
        onChanged(c.id, c.is_published ? `"${c.name}" הוסרה מהאתר.` : `"${c.name}" מפורסמת באתר.`);
    };
    if (mode !== 'view') {
        return (_jsx(CollectionForm, { collections: collections, editing: mode === 'edit' ? current : null, onCancel: () => setMode('view'), onDone: (id, text) => { setMode('view'); onChanged(id, text); } }));
    }
    if (!current) {
        return (_jsxs("div", { className: "card", children: [_jsx("p", { children: "\u05E2\u05D5\u05D3 \u05D0\u05D9\u05DF \u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4. \u05E4\u05D5\u05EA\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05E8\u05D0\u05E9\u05D5\u05E0\u05D4, \u05D5\u05D0\u05D7\u05E8 \u05DB\u05DA \u05DE\u05D5\u05E1\u05D9\u05E4\u05D9\u05DD \u05DC\u05D4 \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD, \u05DE\u05D5\u05E2\u05D3\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3 \u05D5\u05DE\u05D0\u05E8\u05D6\u05D9\u05DD." }), _jsx("button", { onClick: () => setMode('new'), children: "+ \u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05D7\u05D3\u05E9\u05D4" })] }));
    }
    const today = israelDate(new Date());
    return (_jsxs("section", { className: "card col-panel", "aria-labelledby": "col-title", children: [collections.length > 1 && (_jsx("nav", { className: "col-pick", "aria-label": "\u05D1\u05D7\u05D9\u05E8\u05EA \u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4", children: _jsx("ul", { children: collections.map(c => (_jsx("li", { children: _jsxs("button", { type: "button", className: `col-choice${c.id === current.id ? ' current' : ''}`, "aria-current": c.id === current.id ? 'true' : undefined, onClick: () => onSelect(c.id), children: [_jsx("span", { className: "col-choice-name", children: c.name }), _jsxs("span", { className: "col-choice-meta", children: [_jsxs("span", { children: [plainDate(c.starts_on), " \u05E2\u05D3 ", plainDate(c.ends_on)] }), c.is_published ? _jsx("span", { className: "pill", children: "\u05DE\u05E4\u05D5\u05E8\u05E1\u05DE\u05EA" }) : c.ends_on < today ? _jsx("span", { className: "pill sold", children: "\u05D4\u05E1\u05EA\u05D9\u05D9\u05DE\u05D4" }) : null] })] }) }, c.id))) }) })), _jsxs("h2", { id: "col-title", className: "col-title", children: [_jsx("span", { className: "col-title-name", children: current.name }), _jsx("span", { className: `pill${current.is_published ? '' : ' sold'}`, children: current.is_published ? 'מפורסמת באתר' : 'לא מפורסמת' }), current.ends_on < today && _jsx("span", { className: "pill sold", children: "\u05D4\u05E1\u05EA\u05D9\u05D9\u05DE\u05D4" })] }), _jsxs("p", { className: "small", children: [plainDate(current.starts_on), " \u05E2\u05D3 ", plainDate(current.ends_on), " \u00B7 \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD: ", current.items, " \u00B7 \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E4\u05E2\u05D9\u05DC\u05D5\u05EA: ", current.active_orders] }), !current.is_published && (_jsx("p", { className: "small", children: "\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05DC\u05D0 \u05E8\u05D5\u05D0\u05D5\u05EA \u05D0\u05EA \u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05E2\u05D3 \u05E9\u05DE\u05E4\u05E8\u05E1\u05DE\u05D9\u05DD \u05D0\u05D5\u05EA\u05D4. \u05DB\u05D3\u05D0\u05D9 \u05E7\u05D5\u05D3\u05DD \u05DC\u05D4\u05D5\u05E1\u05D9\u05E3 \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD, \u05DE\u05DC\u05D0\u05D9 \u05D5\u05DE\u05D5\u05E2\u05D3\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3." })), _jsxs("div", { className: "actions", children: [_jsx("button", { onClick: () => void publish(current), disabled: busy, children: busy ? 'שומרת…' : current.is_published ? 'הסרה מהאתר' : 'פרסום באתר' }), _jsx("button", { className: "secondary", onClick: () => setMode('edit'), disabled: busy, children: "\u05E2\u05E8\u05D9\u05DB\u05EA \u05E4\u05E8\u05D8\u05D9\u05DD" }), _jsx("button", { className: "secondary", onClick: () => setMode('new'), disabled: busy, children: "+ \u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05D7\u05D3\u05E9\u05D4" })] }), _jsx("p", { className: "save-status", role: "status", children: error && _jsxs("span", { className: "field-error", children: ["\u05DC\u05D0 \u05E0\u05E9\u05DE\u05E8: ", error] }) })] }));
}
