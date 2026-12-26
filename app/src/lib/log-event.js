import { supabase } from '../supabase';
import { logError } from './error-logging/log-error';
/**
 * רישום ביומן הפעולות. לא זורק אף פעם, ולא משנה את התוצאה של הפעולה.
 * אחרי שמירה: void logEvent(...), בלי לחכות. ביציאה: await, כדי שיירשם לפני היציאה.
 */
export async function logEvent(eventType, metadata) {
    try {
        if (!supabase)
            return;
        const { data } = await supabase.auth.getSession();
        const email = data.session?.user.email ?? null;
        const { error } = await supabase.rpc('log_event', { p_event_type: eventType, p_metadata: { email, ...metadata } });
        if (error)
            void logError({ source: 'log_event', level: 'warning', error, context: { eventType } });
    }
    catch (e) {
        void logError({ source: 'log_event', level: 'warning', error: e, context: { eventType } });
    }
}
