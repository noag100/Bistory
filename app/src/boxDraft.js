// המארז שבהרכבה: נשמר בדפדפן (sessionStorage) עד סגירת הלשונית, כדי שלא יאבד בכניסה עם Google באמצע.
// לא נשלח לשום מקום עד שליחת ההזמנה. נמחק כשהלשונית נסגרת.
const KEY = 'bistory-box';
export const emptyDraft = (size = 6) => ({ collectionId: null, size, order: [], readyBoxId: null });
export function loadDraft() {
    try {
        const d = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
        if (d && (d.size === 6 || d.size === 12) && Array.isArray(d.order))
            return d;
    }
    catch { /* מידע פגום או דפדפן שחוסם שמירה: מתחילים מחדש */ }
    return emptyDraft();
}
export function saveDraft(d) {
    try {
        sessionStorage.setItem(KEY, JSON.stringify(d));
    }
    catch { /* דפדפן שחוסם שמירה: המארז פשוט לא יישמר ברענון */ }
}
/** מדף הבית: מתחילים מארז בגודל שנבחר. מארז שכבר בהרכבה נשמר, ורק הגודל מתעדכן כשהוא עוד ריק. */
export function startBox(size) {
    const d = loadDraft();
    if (d.order.length === 0)
        saveDraft({ ...d, size, readyBoxId: null });
}
/** מזהה לשליחה אחת: נשמר עם המארז, כך שלחיצה כפולה או ניסיון חוזר לא יוצרים הזמנה שנייה */
export function requestKey() {
    const d = loadDraft();
    if (d.requestKey)
        return d.requestKey;
    const key = crypto.randomUUID();
    saveDraft({ ...d, requestKey: key });
    return key;
}
// ההזמנה שנשלחה: למסך "אישור הזמנה". הקישור לברכה חוזר מהמסד רק פעם אחת, בשליחה, ולכן נשמר כאן עד סגירת הלשונית.
const LAST = 'bistory-last-order';
export function finishOrder(o) {
    try {
        sessionStorage.setItem(LAST, JSON.stringify(o));
        sessionStorage.removeItem(KEY);
    }
    catch { /* דפדפן שחוסם שמירה */ }
}
export function loadLastOrder() {
    try {
        return JSON.parse(sessionStorage.getItem(LAST) ?? 'null');
    }
    catch {
        return null;
    }
}
