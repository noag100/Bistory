import { useEffect, useRef, useState } from 'react'

// הודעת עוגיות: המערכת שומרת בדפדפן רק דברים הכרחיים (הכניסה, בחירות הנגישות והמארז שמרכיבים), ולכן ההודעה רק מספרת, עם כפתור "הבנתי".
// מופיעה בכניסה הראשונה בכל כתובת. לא חוסמת את המסך. הבחירה נשמרת בדפדפן, וההודעה לא חוזרת.
// נוספה סטטיסטיקה, מעקב או פרסום? צריך "אישור" ו"דחייה" (ראו הסקיל legal-pages), ולעדכן את סעיף 7 במדיניות.
const KEY = 'bistory-cookie-notice'

function seen() {
  try { return localStorage.getItem(KEY) === 'ok' } catch { return false }
}

export default function CookieNotice() {
  const [open, setOpen] = useState(() => !seen())
  const box = useRef<HTMLDivElement>(null)

  // ריווח בתחתית הדף בגובה ההודעה, כדי שלא תסתיר את הכפתור האחרון בדף. כפתור העזרה עולה באותו גובה (--help-lift)
  useEffect(() => {
    const clear = () => { document.body.style.paddingBottom = ''; document.documentElement.style.removeProperty('--help-lift') }
    if (!open) { clear(); return }
    const set = () => {
      const height = `${box.current?.offsetHeight ?? 0}px`
      document.body.style.paddingBottom = height
      document.documentElement.style.setProperty('--help-lift', height)
    }
    set()
    const ro = new ResizeObserver(set)
    if (box.current) ro.observe(box.current)
    return () => { ro.disconnect(); clear() }
  }, [open])

  if (!open) return null

  const close = () => {
    try { localStorage.setItem(KEY, 'ok') } catch { /* דפדפן שחוסם שמירה: ההודעה פשוט תחזור בפעם הבאה */ }
    setOpen(false)
  }

  return (
    <div ref={box} className="cookie-notice" role="region" aria-label="הודעת עוגיות">
      <p>
        המערכת שומרת בדפדפן רק מה שצריך כדי לעבוד: את הכניסה שלך, את בחירות הנגישות ואת המארז שאת מרכיבה. פרטים ב<a href="/privacy">מדיניות הפרטיות</a>.
      </p>
      <button type="button" onClick={close}>הבנתי</button>
    </div>
  )
}
