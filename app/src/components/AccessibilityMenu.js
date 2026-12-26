import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState } from 'react';
// רכיב נגישות: משנה רק את התצוגה, דרך מחלקות על <html> ו־CSS. לא משנה תוכן.
// הבחירות נשמרות בדפדפן (localStorage) ונשארות אחרי רענון.
const KEY = 'bistory-a11y';
const SIZES = [100, 115, 130, 150];
const toggles = [
    { key: 'contrast', label: 'ניגודיות גבוהה' },
    { key: 'links', label: 'הדגשת קישורים' },
    { key: 'font', label: 'גופן קריא' },
    { key: 'spacing', label: 'מרווח שורות גדול' },
    { key: 'motion', label: 'עצירת אנימציות' },
];
const defaults = { size: 0, contrast: false, links: false, font: false, spacing: false, motion: false };
function read() {
    try {
        const p = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
        p.size = Math.min(Math.max(Math.round(Number(p.size) || 0), 0), SIZES.length - 1);
        return p;
    }
    catch {
        return { ...defaults };
    }
}
function apply(p) {
    const html = document.documentElement;
    html.style.fontSize = p.size ? `${SIZES[p.size]}%` : '';
    for (const t of toggles)
        html.classList.toggle(`a11y-${t.key}`, p[t.key]);
}
/** מחיל את הבחירות השמורות לפני שהמסך מוצג, כדי שלא יהיה הבהוב. */
export function applySavedAccessibility() {
    apply(read());
}
export default function AccessibilityMenu() {
    const [open, setOpen] = useState(false);
    const [prefs, setPrefs] = useState(read);
    const btnRef = useRef(null);
    const panelRef = useRef(null);
    const id = useId();
    const update = (p) => {
        setPrefs(p);
        apply(p);
        try {
            if (JSON.stringify(p) === JSON.stringify(defaults))
                localStorage.removeItem(KEY);
            else
                localStorage.setItem(KEY, JSON.stringify(p));
        }
        catch { /* דפדפן שלא שומר: הבחירה תחול רק עד הרענון */ }
    };
    // שינוי גודל: כשמגיעים לקצה והכפתור ננעל, הפוקוס עובר לכפתור השני ולא הולך לאיבוד
    const resize = (step) => update({ ...prefs, size: prefs.size + step });
    useEffect(() => {
        if (!open)
            return;
        const t = window.setTimeout(() => {
            const act = document.activeElement;
            if (!act || act === document.body || act.disabled) {
                panelRef.current?.querySelector('[data-size]:not(:disabled)')?.focus();
            }
        }, 0);
        return () => window.clearTimeout(t);
    }, [prefs.size, open]);
    const close = () => { setOpen(false); btnRef.current?.focus(); };
    useEffect(() => {
        if (!open)
            return;
        panelRef.current?.querySelector('button:not(:disabled)')?.focus();
        const onKey = (e) => { if (e.key === 'Escape') {
            e.preventDefault();
            close();
        } };
        const onDown = (e) => {
            const t = e.target;
            if (!panelRef.current?.contains(t) && !btnRef.current?.contains(t))
                setOpen(false);
        };
        document.addEventListener('keydown', onKey);
        document.addEventListener('mousedown', onDown);
        return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
    }, [open]);
    const changed = JSON.stringify(prefs) !== JSON.stringify(defaults);
    return (_jsxs("div", { className: "a11y", children: [_jsxs("button", { ref: btnRef, type: "button", className: "a11y-btn", "aria-expanded": open, "aria-controls": `${id}-panel`, onClick: () => setOpen(o => !o), children: [_jsxs("svg", { width: "22", height: "22", viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", children: [_jsx("circle", { cx: "12", cy: "4.5", r: "1.8", fill: "currentColor", stroke: "none" }), _jsx("path", { d: "M5 8.5l7 1.5 7-1.5M12 10v5m0 0l-3.5 6M12 15l3.5 6" })] }), _jsx("span", { children: "\u05E0\u05D2\u05D9\u05E9\u05D5\u05EA" })] }), open && (_jsxs("div", { ref: panelRef, id: `${id}-panel`, className: "a11y-panel", role: "dialog", "aria-modal": "false", "aria-labelledby": `${id}-title`, children: [_jsx("h2", { id: `${id}-title`, className: "a11y-title", children: "\u05E0\u05D2\u05D9\u05E9\u05D5\u05EA" }), _jsxs("div", { className: "a11y-size", role: "group", "aria-labelledby": `${id}-size`, children: [_jsx("span", { id: `${id}-size`, children: "\u05D2\u05D5\u05D3\u05DC \u05D8\u05E7\u05E1\u05D8" }), _jsx("button", { type: "button", className: "secondary", "data-size": "-1", onClick: () => resize(-1), disabled: prefs.size === 0, "aria-label": "\u05D4\u05E7\u05D8\u05E0\u05EA \u05D8\u05E7\u05E1\u05D8", children: "\u05D0\u2212" }), _jsxs("output", { "aria-live": "polite", children: [SIZES[prefs.size], "%"] }), _jsx("button", { type: "button", className: "secondary", "data-size": "1", onClick: () => resize(1), disabled: prefs.size === SIZES.length - 1, "aria-label": "\u05D4\u05D2\u05D3\u05DC\u05EA \u05D8\u05E7\u05E1\u05D8", children: "\u05D0+" })] }), _jsx("ul", { className: "a11y-list", children: toggles.map(t => (_jsx("li", { children: _jsxs("button", { type: "button", className: `a11y-toggle${prefs[t.key] ? ' on' : ''}`, "aria-pressed": prefs[t.key], onClick: () => update({ ...prefs, [t.key]: !prefs[t.key] }), children: [_jsx("span", { children: t.label }), _jsx("span", { className: "a11y-state", children: prefs[t.key] ? 'פועל' : 'כבוי' })] }) }, t.key))) }), _jsxs("div", { className: "a11y-foot", children: [_jsx("button", { type: "button", className: "secondary", onClick: () => update({ ...defaults }), disabled: !changed, children: "\u05D0\u05D9\u05E4\u05D5\u05E1" }), _jsx("button", { type: "button", className: "secondary", onClick: close, children: "\u05E1\u05D2\u05D9\u05E8\u05D4" })] }), _jsx("a", { className: "a11y-link", href: "#/accessibility", onClick: () => setOpen(false), children: "\u05D4\u05E6\u05D4\u05E8\u05EA \u05E0\u05D2\u05D9\u05E9\u05D5\u05EA" }), _jsx("p", { className: "a11y-note", children: "\u05D4\u05DB\u05E4\u05EA\u05D5\u05E8\u05D9\u05DD \u05DE\u05E9\u05E0\u05D9\u05DD \u05E8\u05E7 \u05D0\u05EA \u05D4\u05EA\u05E6\u05D5\u05D2\u05D4, \u05D5\u05D4\u05D1\u05D7\u05D9\u05E8\u05D5\u05EA \u05E0\u05E9\u05DE\u05E8\u05D5\u05EA \u05D1\u05D3\u05E4\u05D3\u05E4\u05DF \u05D4\u05D6\u05D4." })] }))] }));
}
