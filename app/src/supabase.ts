import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

// רק המפתח הציבורי נכנס לקוד המסכים. מפתח סודי לא נכנס לכאן לעולם.
export const configError = !url || !key
  ? 'חסרים פרטי החיבור ל־Supabase. צריך למלא את הקובץ app/.env.local לפי app/.env.example, ולהפעיל מחדש את השרת.'
  : null

export const supabase = configError ? null : createClient(url!, key!)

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
