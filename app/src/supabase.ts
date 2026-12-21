import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

// רק המפתח הציבורי נכנס לקוד המסכים. מפתח סודי לא נכנס לכאן לעולם.
export const configError = !url || !key
  ? 'חסרים פרטי החיבור ל־Supabase. צריך למלא את הקובץ app/.env.local לפי app/.env.example, ולהפעיל מחדש את השרת.'
  : null

// כניסה עם גוגל (הסקיל google-login): הסשן נשמר בדפדפן ומתחדש לבד, והכניסה נקלטת מהכתובת אחרי החזרה מגוגל (PKCE).
// כשיש סשן, כל בקשה למסד נשלחת בשם מי שמחוברת. לקוח אחד בלבד במערכת: לא יוצרים לקוח שני.
export const supabase = configError ? null : createClient(url!, key!, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
})

export type CollectionItem = {
  id: number
  collection_name: string
  display_name: string
  dessert_name: string
  weekly_price: number
  available_quantity: number
  is_listed: boolean
  is_secret: boolean
}

export type Collection = {
  id: number
  name: string
  starts_on: string
  ends_on: string
  closes_at: string
  is_published: boolean
  items: number
  active_orders: number
}
