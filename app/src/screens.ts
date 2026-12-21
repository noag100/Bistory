// כל המסכים מהתכנון, במקום אחד: התפריטים, הניתוב ו"כל המסכים (הדגמה)" נבנים מכאן.
// built: false = המסך עוד לא בנוי ומסומן "בקרוב".
// kind: menu = יעד בתפריט; step = שלב בתוך ההזמנה; link = נפתח מקישור.

export type Screen = { hash: string; label: string; built: boolean; kind: 'menu' | 'step' | 'link' }

export const customerScreens: Screen[] = [
  { hash: '#/', label: 'דף הבית', built: true, kind: 'menu' },
  { hash: '#/build', label: 'הרכבת מארז', built: false, kind: 'menu' },
  { hash: '#/checkout', label: 'ברכה וסיום הזמנה', built: false, kind: 'step' },
  { hash: '#/order-confirmed', label: 'אישור הזמנה', built: false, kind: 'step' },
  { hash: '#/my-orders', label: 'ההזמנות שלי', built: false, kind: 'menu' },
  { hash: '#/card', label: 'כרטיס ברכה', built: false, kind: 'link' },
  { hash: '#/login', label: 'כניסה', built: true, kind: 'menu' },
]

export const adminScreens: Screen[] = [
  { hash: '#/admin/catalog', label: 'ניהול קולקציה', built: true, kind: 'menu' },
  { hash: '#/admin/orders', label: 'ניהול הזמנות', built: true, kind: 'menu' },
  { hash: '#/admin/work', label: 'יום העבודה', built: false, kind: 'menu' },
  { hash: '#/admin/users', label: 'משתמשות', built: true, kind: 'menu' },
]

/** שלבי ההזמנה, לפי הסדר: מוצגים כשורת פרקים במסכים האלה. */
export const orderSteps = ['#/build', '#/checkout', '#/order-confirmed']

/** מסכים שדורשים כניסה. דף הבית, הרכבת מארז וכרטיס ברכה (מקישור) פתוחים גם לאורחת, לפי התכנון. */
export const needsLogin = (hash: string) =>
  hash.startsWith('#/admin') || ['#/my-orders', '#/checkout', '#/order-confirmed'].includes(hash)

export const allScreens = [...customerScreens, ...adminScreens]
export const findScreen = (hash: string) => allScreens.find(s => s.hash === hash)
