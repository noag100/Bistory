// יעד: app/src/lib/error-logging/log-error.ts
//
// רישום שגיאות בצד הלקוח → error_log.
// הקובץ של רות מהסקיל error-handling-doctrine, כמו שהוא. בקורס משתנה רק הנתיב של
// ה-import: הקובץ היחיד שיוצר את הלקוח של Supabase במערכת (מהסקיל google-login).
// לא יוצרים לקוח שני.
//
// ⚠️ כלל ברזל: **הקוד הזה לעולם לא זורק החוצה.** הוא נקרא ממאזינים גלובליים,
// מ-ErrorBoundary, ומתוך catch של קוד שכבר נכשל — כישלון שלו היה הופך תקלה
// אחת לשתיים, או לולאה אינסופית. לכן: try/catch על הכול, שומר-רקורסיה, שומר
// SSR, וכישלון insert מסתיים ב-console.warn בלבד.

import { supabase } from "../../supabase"; // הקובץ היחיד שמחבר ל-Supabase במערכת

export type ErrorLevel = "error" | "warning"; // תואם ל-error_log_level_check

export type LogErrorParams = {
  /** מאיפה. ראו את הקונבנציה ב-migration_error_log.sql. */
  source: string;
  level?: ErrorLevel;
  /** כל דבר שנזרק — Error, string, אובייקט. */
  error: unknown;
  context?: Record<string, unknown> | null;
};

// תמונת המשתמשת המחוברת. מתעדכנת מהמקום שיודע מי מחוברת, כדי ש-logError לא
// יצטרך להמתין ל-auth **בנתיב השגיאה** (שם כל await נוסף הוא סיכון).
// id: המזהה של המשתמשת ב-Supabase (session.user.id), לא המזהה ברשימת המורשות.
let currentUser: { id: string | null; name: string | null } = { id: null, name: null };

export function setErrorLogUser(user: { id: string; name: string | null } | null): void {
  currentUser = user ? { id: user.id, name: user.name } : { id: null, name: null };
}

// שומר-רקורסיה: אם הרישום עצמו נכשל וגורם לשגיאה, לא נרשום אותה שוב.
let logging = false;

/**
 * האם אנחנו רצים על מחשב פיתוח ולא בייצור.
 *
 * ⚠️ זה לא אופטימיזציה — זה מה שהופך את היומן לקריא. שגיאה משרת הפיתוח נראית
 * ביומן זהה לשגיאה של משתמשת אמיתית. במערכת של לקוחה של רות, 177 מתוך 179 השורות
 * הראשונות היו ארטיפקט HMR יחיד של שרת הפיתוח.
 * כשרעש הפיתוח לא נכנס — שורה ביומן אומרת שמשתמשת אמיתית נתקלה בשגיאה.
 *
 * שני סימנים בלתי-תלויים, כי אף אחד מהם לא מכסה את השני:
 * `import.meta.env.DEV` תופס את שרת הפיתוח בכל host (כולל כתובת ברשת המקומית),
 * ובדיקת ה-hostname תופסת build ייצור שמוגש מקומית (`vite preview`).
 */
function isDevEnvironment(): boolean {
  try {
    if (import.meta.env?.DEV) return true;
    const host = window.location.hostname;
    return (
      host === "localhost" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host === "[::1]" ||
      host.endsWith(".localhost") ||
      /^127\./.test(host)
    );
  } catch {
    // לא יודעים → רושמים. שורת פיתוח תועה היא בעיה קטנה בהרבה מבליעה שקטה
    // של שגיאת ייצור.
    return false;
  }
}

function describeError(error: unknown): { message: string; type: string | null; stack: string | null } {
  try {
    if (error instanceof Error) {
      return {
        message: error.message || error.name || "Error",
        type: error.name || null,
        stack: error.stack ?? null,
      };
    }
    if (typeof error === "string") return { message: error, type: null, stack: null };
    if (error && typeof error === "object") {
      const o = error as Record<string, unknown>;
      const message =
        (typeof o.message === "string" && o.message) ||
        (typeof o.reason === "string" && o.reason) ||
        safeStringify(o);
      return {
        message,
        type: typeof o.name === "string" ? o.name : null,
        stack: typeof o.stack === "string" ? o.stack : null,
      };
    }
    return { message: String(error), type: null, stack: null };
  } catch {
    return { message: "Unserializable error", type: null, stack: null };
  }
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value)?.slice(0, 2000) ?? "Unknown error";
  } catch {
    return "Unknown error";
  }
}

function safeLocation(): string | null {
  try {
    return window.location.href.slice(0, 1000);
  } catch {
    return null;
  }
}

// context חייב להיות jsonb ניתן לסריאליזציה. אובייקט עם מעגל / DOM node / פונקציה
// היה מפיל את ה-insert — עדיף הערה מאשר לאבד את השורה.
function sanitizeContext(context: Record<string, unknown> | null | undefined) {
  if (!context) return null;
  try {
    return JSON.parse(JSON.stringify(context));
  } catch {
    return { _note: "context not serializable" };
  }
}

export async function logError(params: LogErrorParams): Promise<void> {
  if (typeof window === "undefined") return; // SSR — אין רישום מהשרת כאן
  if (isDevEnvironment()) {
    // לא שקט: המפתחת עדיין רואה את השגיאה, היא פשוט לא מגיעה לטבלה.
    console.warn("[error-logging] skipped (dev environment):", params.source, params.error);
    return;
  }
  if (logging) return; // הרישום עצמו נכשל — לא ניכנס ללולאה

  logging = true;
  try {
    const { message, type, stack } = describeError(params.error);

    const row = {
      source: params.source.slice(0, 200),
      level: params.level ?? "error",
      error_message: (message || "Unknown error").slice(0, 4000),
      error_type: type ? type.slice(0, 200) : null,
      stack_trace: stack ? stack.slice(0, 8000) : null,
      url: safeLocation(),
      user_id: currentUser.id,
      user_name_snapshot: currentUser.name,
      user_agent: navigator.userAgent.slice(0, 500),
      context: sanitizeContext(params.context),
    };

    if (!supabase) return; // BISTORY: בלי פרטי חיבור אין לאן לרשום
    const { error } = await supabase.from("error_log").insert(row);
    // כישלון כאן הוא בדרך כלל RLS (משתמשת לא מחוברת) — לא מסלימים.
    if (error) console.warn("[error-logging] failed to persist error:", error.message);
  } catch (e) {
    console.warn("[error-logging] logError threw (swallowed):", e);
  } finally {
    logging = false;
  }
}

/** אזהרה — **אינה נספרת כשגיאה** בדוח השבועי. למדדי ביצועים ולרעש צפוי. */
export function logWarning(
  message: string,
  context?: Record<string, unknown> | null,
  source = "client",
): void {
  void logError({ source, level: "warning", error: message, context });
}
