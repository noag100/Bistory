import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
// הודעת עוגיות: המערכת שומרת בדפדפן רק דברים הכרחיים (הכניסה, בחירות הנגישות והמארז שמרכיבים), ולכן ההודעה רק מספרת, עם כפתור "הבנתי".
// מופיעה בכניסה הראשונה בכל כתובת. לא חוסמת את המסך. הבחירה נשמרת בדפדפן, וההודעה לא חוזרת.
// נוספה סטטיסטיקה, מעקב או פרסום? צריך "אישור" ו"דחייה" (ראו הסקיל legal-pages), ולעדכן את סעיף 7 במדיניות.
const KEY = 'bistory-cookie-notice';
function seen() {
    try {
        return localStorage.getItem(KEY) === 'ok';
    }
    catch {
        return false;
    }
}
export default function CookieNotice() {
    const [open, setOpen] = useState(() => !seen());
    const box = useRef(null);
    // ריווח בתחתית הדף בגובה ההודעה, כדי שלא תסתיר את הכפתור האחרון בדף
    useEffect(() => {
        if (!open) {
            document.body.style.paddingBottom = '';
            return;
        }
        const set = () => { document.body.style.paddingBottom = `${box.current?.offsetHeight ?? 0}px`; };
        set();
        const ro = new ResizeObserver(set);
        if (box.current)
            ro.observe(box.current);
        return () => { ro.disconnect(); document.body.style.paddingBottom = ''; };
    }, [open]);
    if (!open)
        return null;
    const close = () => {
        try {
            localStorage.setItem(KEY, 'ok');
        }
        catch { /* דפדפן שחוסם שמירה: ההודעה פשוט תחזור בפעם הבאה */ }
        setOpen(false);
    };
    return (_jsxs("div", { ref: box, className: "cookie-notice", role: "region", "aria-label": "\u05D4\u05D5\u05D3\u05E2\u05EA \u05E2\u05D5\u05D2\u05D9\u05D5\u05EA", children: [_jsxs("p", { children: ["\u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05E9\u05D5\u05DE\u05E8\u05EA \u05D1\u05D3\u05E4\u05D3\u05E4\u05DF \u05E8\u05E7 \u05DE\u05D4 \u05E9\u05E6\u05E8\u05D9\u05DA \u05DB\u05D3\u05D9 \u05DC\u05E2\u05D1\u05D5\u05D3: \u05D0\u05EA \u05D4\u05DB\u05E0\u05D9\u05E1\u05D4 \u05E9\u05DC\u05DA, \u05D0\u05EA \u05D1\u05D7\u05D9\u05E8\u05D5\u05EA \u05D4\u05E0\u05D2\u05D9\u05E9\u05D5\u05EA \u05D5\u05D0\u05EA \u05D4\u05DE\u05D0\u05E8\u05D6 \u05E9\u05D0\u05EA \u05DE\u05E8\u05DB\u05D9\u05D1\u05D4. \u05E4\u05E8\u05D8\u05D9\u05DD \u05D1", _jsx("a", { href: "/privacy", children: "\u05DE\u05D3\u05D9\u05E0\u05D9\u05D5\u05EA \u05D4\u05E4\u05E8\u05D8\u05D9\u05D5\u05EA" }), "."] }), _jsx("button", { type: "button", onClick: close, children: "\u05D4\u05D1\u05E0\u05EA\u05D9" })] }));
}
