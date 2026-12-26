// כל המסכים מהתכנון, במקום אחד: התפריטים והניתוב נבנים מכאן.
// built: false = המסך עוד לא בנוי ומסומן "בקרוב".
// kind: menu = יעד בתפריט; step = שלב בתוך ההזמנה; link = נפתח מקישור.

export type Screen = { hash: string; label: string; built: boolean; kind: 'menu' | 'step' | 'link' }

export const customerScreens: Screen[] = [
  { hash: '#/', label: 'דף הבית', built: true, kind: 'menu' },
  { hash: '#/build', label: 'הרכבת מארז', built: true, kind: 'menu' },
  { hash: '#/checkout', label: 'ברכה וסיום הזמנה', built: true, kind: 'step' },
  { hash: '#/order-confirmed', label: 'אישור הזמנה', built: true, kind: 'step' },
  { hash: '#/my-orders', label: 'ההזמנות שלי', built: true, kind: 'menu' },
  { hash: '#/card', label: 'כרטיס ברכה', built: true, kind: 'link' },
  { hash: '#/login', label: 'כניסה', built: true, kind: 'menu' },
]

export const adminScreens: Screen[] = [
  { hash: '#/admin/catalog', label: 'ניהול קולקציה', built: true, kind: 'menu' },
  { hash: '#/admin/orders', label: 'ניהול הזמנות', built: true, kind: 'menu' },
  { hash: '#/admin/work', label: 'יום העבודה', built: true, kind: 'menu' },
  { hash: '#/admin/users', label: 'משתמשות', built: true, kind: 'menu' },
  { hash: '#/admin/logs', label: 'יומן פעולות', built: true, kind: 'menu' },
  // ⚠️ "#/admin/errors" נמצא כאן במכוון **לא**: יומן השגיאות הוא מסך תחזוקה של
  // בעלת המערכת, לא של המשתמשות. המסלול עצמו חי ונגיש בהקלדה ידנית (רק לקונדיטורית,
  // ובמסד bistory_private.is_chef()). את היומן Claude קורא ישר מהמסד.
]

/** שלבי ההזמנה, לפי הסדר: מוצגים כשורת פרקים במסכים האלה. */
export const orderSteps = ['#/build', '#/checkout', '#/order-confirmed']

/** מסכים שדורשים כניסה. דף הבית, הרכבת מארז וכרטיס ברכה (מקישור) פתוחים גם לאורחת, לפי התכנון. */
export const needsLogin = (hash: string) =>
  hash.startsWith('#/admin') || ['#/my-orders', '#/checkout', '#/order-confirmed'].includes(hash)

export const allScreens = [...customerScreens, ...adminScreens]
export const findScreen = (hash: string) => allScreens.find(s => s.hash === hash)
