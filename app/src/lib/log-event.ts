import { supabase } from '../supabase'
import { logError } from './error-logging/log-error'

// יומן הפעולות (הסקיל logs-and-errors). מה נרשם: "תכנון המערכת.md", בכותרת "יומן פעולות".
// רק אחרי כתיבה שהצליחה, לא על קריאה. בלי טלפונים, בלי תוכן ברכות ובלי ערכים רגישים:
// רק איזו שורה, ומשפט קצר בעברית. המייל נלקח במסד מהחשבון המחובר (log_event).

export type LogEventType =
  | 'user_login'
  | 'user_logout'
  | 'permission_denied'
  | 'record_created'
  | 'record_updated'
  | 'record_deleted'
  | 'admin_action'

export type LogEventMeta = {
  /** משפט קצר בעברית, למשל "הזמנה 1094 סומנה: שולם" */
  what: string
  table?: string
  record_id?: number | string | null
  /** בשינוי: שמות השדות ששונו, בלי הערכים */
  fields?: string[]
}

/**
 * רישום ביומן הפעולות. לא זורק אף פעם, ולא משנה את התוצאה של הפעולה.
 * אחרי שמירה: void logEvent(...), בלי לחכות. ביציאה: await, כדי שיירשם לפני היציאה.
 */
export async function logEvent(eventType: LogEventType, metadata: LogEventMeta): Promise<void> {
  try {
    if (!supabase) return
    const { data } = await supabase.auth.getSession()
    const email = data.session?.user.email ?? null
    const { error } = await supabase.rpc('log_event', { p_event_type: eventType, p_metadata: { email, ...metadata } })
    if (error) void logError({ source: 'log_event', level: 'warning', error, context: { eventType } })
  } catch (e) {
    void logError({ source: 'log_event', level: 'warning', error: e, context: { eventType } })
  }
}
