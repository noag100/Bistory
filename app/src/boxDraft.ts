// המארז שבהרכבה: נשמר בדפדפן (sessionStorage) עד סגירת הלשונית, כדי שלא יאבד בכניסה עם Google באמצע.
// לא נשלח לשום מקום עד שליחת ההזמנה. נמחק כשהלשונית נסגרת.
const KEY = 'bistory-box'

export type BoxDraft = {
  collectionId: number | null
  size: 6 | 12
  /** הקינוחים לפי סדר הבחירה (מספר הקינוח בקולקציה). כך התאים במארז מתמלאים לפי הסדר. */
  order: number[]
  /** מארז מוכן שנבחר. כל שינוי בהרכב מבטל אותו, והמחיר עובר לחישוב לפי הקינוחים. */
  readyBoxId: number | null
}

export const emptyDraft = (size: 6 | 12 = 6): BoxDraft => ({ collectionId: null, size, order: [], readyBoxId: null })

export function loadDraft(): BoxDraft {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as BoxDraft | null
    if (d && (d.size === 6 || d.size === 12) && Array.isArray(d.order)) return d
  } catch { /* מידע פגום או דפדפן שחוסם שמירה: מתחילים מחדש */ }
  return emptyDraft()
}

export function saveDraft(d: BoxDraft) {
  try { sessionStorage.setItem(KEY, JSON.stringify(d)) } catch { /* דפדפן שחוסם שמירה: המארז פשוט לא יישמר ברענון */ }
}

/** מדף הבית: מתחילים מארז בגודל שנבחר. מארז שכבר בהרכבה נשמר, ורק הגודל מתעדכן כשהוא עוד ריק. */
export function startBox(size: 6 | 12) {
  const d = loadDraft()
  if (d.order.length === 0) saveDraft({ ...d, size, readyBoxId: null })
}
