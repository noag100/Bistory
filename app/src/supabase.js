import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
// רק המפתח הציבורי נכנס לקוד המסכים. מפתח סודי לא נכנס לכאן לעולם.
export const configError = !url || !key
    ? 'חסרים פרטי החיבור ל־Supabase. צריך למלא את הקובץ app/.env.local לפי app/.env.example, ולהפעיל מחדש את השרת.'
    : null;
// כניסה עם גוגל (הסקיל google-login): הסשן נשמר בדפדפן ומתחדש לבד, והכניסה נקלטת מהכתובת אחרי החזרה מגוגל (PKCE).
// כשיש סשן, כל בקשה למסד נשלחת בשם מי שמחוברת. לקוח אחד בלבד במערכת: לא יוצרים לקוח שני.
export const supabase = configError ? null : createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});
