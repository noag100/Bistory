// הכללים של כל הטפסים במערכת, במקום אחד: פונקציה אחת לכל טופס.
// כל פונקציה מקבלת את מה שמולא, ומחזירה הודעה לכל שדה שצריך תיקון. אובייקט ריק = הכול תקין.
// המסכים רק מציגים את ההודעות (use-field-errors.ts). אותם גבולות נבדקים שוב במסד:
// supabase/migrations/202612260003_input_validation.sql. משנים כלל? משנים בשני המקומות.

export type FieldErrors<K extends string> = Partial<Record<K, string>>

export const isValid = (errors: FieldErrors<string>) => Object.values(errors).every(e => !e)

export const LIMITS = { nameMin: 2, name: 60, text: 300, cardName: 40, dessertPrice: 1000, boxPrice: 2000, stock: 999, collectionDays: 14, email: 254 } as const
export const FRIDAY_LAST = '13:00' // שבת נכנסת ביום שישי: מועד איסוף אחרון ביום שישי

const len = (v: string) => v.trim().length
const nameOk = (v: string) => len(v) >= LIMITS.nameMin && len(v) <= LIMITS.name
const tooLong = 'התיאור ארוך מדי (עד 300 תווים).'

/** מחיר: מעל 0, עד התקרה, ועד שתי ספרות אחרי הנקודה. בודקים את הטקסט, כי חישוב על שבר עשרוני פוסל בטעות מחיר כמו 19.9 */
const priceOk = (v: string, max: number) => /^\d*\.?\d{0,2}$/.test(v.trim()) && Number(v) > 0 && Number(v) <= max
const priceText = (max: number) => `צריך מחיר מעל 0 ועד ${max.toLocaleString('he-IL')} ₪, עם עד שתי ספרות אחרי הנקודה.`

const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() // 0 = ראשון ... 6 = שבת

// ---- סיום הזמנה ----

/** טלפון בלי רווחים, מקפים וסוגריים, ועם 0 במקום ‎+972 */
export const cleanPhone = (p: string) => {
  const v = p.replace(/[\s\-()]/g, '')
  return v.startsWith('+972') ? '0' + v.slice(4) : v
}

export type CheckoutField = 'template' | 'recipient' | 'sender' | 'message' | 'name' | 'phone' | 'slot'
export function validateCheckout(f: {
  withCard: boolean; template: string | null; recipient: string; sender: string; message: string
  name: string; phone: string; slotId: number | null
}): FieldErrors<CheckoutField> {
  const e: FieldErrors<CheckoutField> = {}
  if (f.withCard) {
    if (!f.template) e.template = 'בחרי תבנית לכרטיס.'
    if (len(f.recipient) > LIMITS.cardName) e.recipient = 'השם ארוך מדי (עד 40 תווים).'
    if (len(f.sender) > LIMITS.cardName) e.sender = 'השם ארוך מדי (עד 40 תווים).'
    if (len(f.message) > LIMITS.text) e.message = 'הברכה ארוכה מדי (עד 300 תווים).'
  }
  if (!nameOk(f.name)) e.name = 'כתבי שם לאיסוף (2 עד 60 תווים).'
  if (!/^0[2-9]\d{7,8}$/.test(cleanPhone(f.phone))) e.phone = 'מספר הטלפון לא נראה תקין. למשל: 050-1234567'
  if (!f.slotId) e.slot = 'בחרי מועד איסוף.'
  return e
}

/** המארז מוכן לשליחה רק אם הוא מלא בדיוק, מהקולקציה הפעילה, וכל הקינוחים בו עוד בתפריט */
export function validateBox(
  box: { collectionId: number | null; size: 6 | 12; order: number[] },
  menu: { collectionId: number | null; itemIds: number[] },
): FieldErrors<'box'> {
  if (box.order.length === 0) return { box: 'עוד לא הרכבת מארז.' }
  const ok = menu.collectionId !== null && box.collectionId === menu.collectionId
    && box.order.length === box.size && box.order.every(id => menu.itemIds.includes(id))
  return ok ? {} : { box: 'המארז עוד לא מוכן לשליחה. אולי משהו השתנה בתפריט.' }
}

// ---- קולקציה (חדשה ועריכה) ----

/** today: התאריך היום בשעון ישראל. בעריכה של קולקציה קיימת מותר תאריך סיום שעבר. */
export function validateCollection(f: { name: string; starts: string; ends: string }, opts: { isNew: boolean; today: string }): FieldErrors<'name' | 'starts' | 'ends'> {
  const e: FieldErrors<'name' | 'starts' | 'ends'> = {}
  if (!nameOk(f.name)) e.name = 'צריך שם לקולקציה (2 עד 60 תווים).'
  if (!f.starts) e.starts = 'צריך תאריך התחלה.'
  if (!f.ends) e.ends = 'צריך תאריך סיום.'
  else if (f.starts && f.ends < f.starts) e.ends = 'תאריך הסיום לפני תאריך ההתחלה.'
  else if (f.starts && f.ends > addDays(f.starts, LIMITS.collectionDays - 1)) e.ends = 'קולקציה יכולה להימשך עד שבועיים.'
  else if (opts.isNew && f.ends < opts.today) e.ends = 'תאריך הסיום כבר עבר.'
  return e
}

// ---- קינוח ----

export function validateDessert(f: { name: string; description: string }): FieldErrors<'name' | 'description'> {
  const e: FieldErrors<'name' | 'description'> = {}
  if (!nameOk(f.name)) e.name = 'צריך שם לקינוח (2 עד 60 תווים).'
  if (len(f.description) > LIMITS.text) e.description = tooLong
  return e
}

export function validateItemPrice(price: string): FieldErrors<'price'> {
  return priceOk(price, LIMITS.dessertPrice) ? {} : { price: priceText(LIMITS.dessertPrice) }
}

export function validateStock(qty: string): FieldErrors<'qty'> {
  return /^\d+$/.test(qty.trim()) && Number(qty) <= LIMITS.stock ? {} : { qty: 'הכמות צריכה להיות מספר שלם בין 0 ל־999.' }
}

export function validateNewDessert(f: { name: string; description: string; price: string; qty: string }): FieldErrors<'name' | 'description' | 'price' | 'qty'> {
  return { ...validateDessert(f), ...validateItemPrice(f.price), ...validateStock(f.qty) }
}

// ---- מארז מוכן ----

/** needPriceCheck: ההרכב השתנה והמחיר נשאר, ולכן צריך לאשר שהמחיר מתאים */
export type BoxField = 'name' | 'description' | 'items' | 'price' | 'priceChecked'
export function validateReadyBox(f: {
  name: string; description: string; size: number; total: number; price: string; needPriceCheck: boolean; priceChecked: boolean
}): FieldErrors<BoxField> {
  const e: FieldErrors<BoxField> = {}
  if (!nameOk(f.name)) e.name = 'צריך שם למארז (2 עד 60 תווים).'
  if (len(f.description) > LIMITS.text) e.description = tooLong
  if (f.total !== f.size) e.items = `ההרכב צריך להגיע בדיוק ל־${f.size} יחידות (כרגע ${f.total}).`
  if (!priceOk(f.price, LIMITS.boxPrice)) e.price = priceText(LIMITS.boxPrice)
  if (f.needPriceCheck && !f.priceChecked) e.priceChecked = 'ההרכב השתנה: שני את המחיר, או סמני שהוא מתאים.'
  return e
}

// ---- מועד איסוף ----

/** at: הרגע המדויק של היום והשעה בשעון ישראל. taken: הרגעים של המועדים שכבר קיימים. */
export function validatePickupSlot(f: { day: string; time: string; at: Date | null }, taken: number[]): FieldErrors<'slot'> {
  if (!f.day || !f.time || !f.at) return { slot: 'בחרי יום ושעה.' }
  const at = f.at.getTime()
  if (at <= Date.now()) return { slot: 'השעה הזו כבר עברה.' }
  if (weekday(f.day) === 6) return { slot: 'בשבת אין מועדי איסוף.' }
  if (weekday(f.day) === 5 && f.time > FRIDAY_LAST) return { slot: `ביום שישי אפשר לקבוע מועד עד ${FRIDAY_LAST}.` }
  if (taken.includes(at)) return { slot: 'המועד הזה כבר קיים ברשימה.' }
  return {}
}

// ---- משתמשת חדשה ----

export const cleanEmail = (v: string) => v.trim().toLowerCase()

export function validateUser(f: { email: string; name: string }, existing: string[]): FieldErrors<'email' | 'name'> {
  const e: FieldErrors<'email' | 'name'> = {}
  const email = cleanEmail(f.email)
  if (!email) e.email = 'צריך למלא מייל.'
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > LIMITS.email) e.email = 'כתובת המייל לא תקינה.'
  else if (existing.includes(email)) e.email = 'המייל הזה כבר ברשימה.'
  if (len(f.name) > LIMITS.name) e.name = 'השם ארוך מדי (עד 60 תווים).'
  return e
}

// ---- סינון תאריכים ביומנים ----

export function validateDateRange(f: { from: string; to: string }): FieldErrors<'to'> {
  return f.from && f.to && f.to < f.from ? { to: 'תאריך הסיום לפני תאריך ההתחלה.' } : {}
}
