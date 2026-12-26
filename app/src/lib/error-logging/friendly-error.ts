// יעד: app/src/lib/error-logging/friendly-error.ts
//
// מה המשתמשת רואה כשמשהו נכשל. כללים בלבד: בלי מסד, בלי מסך.
//
// מאיפה: מהמערכת של לקוחה של רות, שבה כל הודעת שגיאה עוברת דרך אותם כללים לפני
// שהיא מגיעה למסך. טקסט טכני (מהמסד, מ-PostgREST, מהדפדפן) הוא ליומן, אף פעם לא
// למסך: "duplicate key value violates unique constraint …" לא אומר לה כלום, וחושף
// שמות של טבלאות. לכן כל טקסט טכני מוחלף במשפט בעברית לפי הסוג שלו, והמקור נשמר
// ביומן השגיאות. בקורס: פונקציה אחת שהמסכים קוראים לה ב-catch, במקום להציג e.message.
//
// ⚠️ הודעה בעברית שפונקציה במסד של המערכת כתבה בכוונה (raise exception בעברית, למשל
// סירוב של פונקציה) היא בשבילה, ומוצגת כמו שהיא, כמו אצל רות.
//
// ⚠️ את המשפטים (MESSAGES) מתאימים לקול של המערכת, מסקיל המותג: לשון פנייה, רשמי או
// חם. התוכן נשאר: מה קרה, ומה עושים עכשיו. בלי קוד, בלי אנגלית, בלי "Error".

import { logError, type ErrorLevel } from "./log-error";

export type FriendlyErrorKind =
  | "session"
  | "forbidden"
  | "network"
  | "timeout"
  | "rateLimit"
  | "duplicate"
  | "inUse"
  | "missingRef"
  | "missingField"
  | "tooLong"
  | "tooLarge"
  | "invalidValue"
  | "notFound"
  | "generic";

/** סוג שנגרם מהחיבור או מהכניסה שלה, ולא מבאג. נרשם כאזהרה, לא כשגיאה. */
export const ENVIRONMENT_KINDS: ReadonlySet<FriendlyErrorKind> = new Set([
  "session",
  "network",
  "timeout",
  "rateLimit",
]);

const HEBREW = /[֐-׿]/;

// קוד שגיאה של המסד (SQLSTATE), חמישה תווים, למשל 42501 או P0001.
const SQLSTATE = /^[0-9A-Z]{5}$/;

/** איזו הודעה מתאימה לטקסט טכני. הסדר חשוב: ההתאמה הראשונה קובעת. (הכללים של רות.) */
export function classifyTechnicalText(text: string): FriendlyErrorKind {
  const s = text.toLowerCase();
  if (
    /\bjwt\b|auth session missing|refresh token|not authenticated|session (expired|not found)|unauthori[sz]ed|\b401\b/.test(
      s,
    )
  )
    return "session";
  if (/row-level security|permission denied|insufficient.privilege|forbidden|\b403\b|42501/.test(s))
    return "forbidden";
  if (
    /failed to fetch|networkerror|network error|^load failed$|network request failed|fetch failed|err_network|err_internet|\becon\w+|enotfound|functionsfetcherror|failed to send a request/.test(
      s,
    )
  )
    return "network";
  if (/statement timeout|canceling statement|timed? ?out|\b504\b|aborterror|operation was aborted/.test(s))
    return "timeout";
  if (/rate limit|too many requests|\b429\b/.test(s)) return "rateLimit";
  if (/duplicate key|unique constraint|already exists|23505/.test(s)) return "duplicate";
  // שתי שגיאות של קשר בין טבלאות: מחיקה של שורה שמשהו עוד מצביע עליה,
  // והוספה שמצביעה על שורה שכבר לא קיימת.
  if (/update or delete on table|still referenced/.test(s)) return "inUse";
  if (/foreign key|is not present in table/.test(s)) return "missingRef";
  if (/null value in column|not-null constraint|23502/.test(s)) return "missingField";
  if (/value too long|22001/.test(s)) return "tooLong";
  if (/payload too large|entity too large|maximum allowed size|\b413\b/.test(s)) return "tooLarge";
  if (
    /check constraint|invalid input|out of range|date\/time field value|invalid (date|time|uuid)|malformed|23514|22p02/.test(
      s,
    )
  )
    return "invalidValue";
  if (/multiple \(or no\) rows|pgrst116|object not found|not found|\b404\b/.test(s)) return "notFound";
  return "generic";
}

export type FailedAction = "load" | "save" | "delete" | "other";

/** ⚠️ להתאים לקול של המערכת (סקיל המותג). */
const MESSAGES: Record<Exclude<FriendlyErrorKind, "generic">, string> = {
  session: "החיבור לחשבון פג. רענני את הדף (F5) ונסי שוב.",
  forbidden: "אין לך הרשאה לפעולה הזו.",
  network: "אין חיבור כרגע. נסי שוב בעוד רגע.",
  timeout: "זה לקח יותר מדי זמן. נסי שוב בעוד רגע.",
  rateLimit: "יותר מדי ניסיונות ברגע אחד. נסי שוב בעוד דקה.",
  duplicate: "זה כבר קיים במערכת.",
  inUse: "אי אפשר למחוק, כי יש במערכת דברים אחרים שקשורים לזה.",
  missingRef: "מה שבחרת כבר לא קיים. רענני את הדף ונסי שוב.",
  missingField: "חסר שדה חובה. מלאי אותו ונסי שוב.",
  tooLong: "אחד השדות ארוך מדי. קצרי אותו ונסי שוב.",
  tooLarge: "הקובץ גדול מדי.",
  invalidValue: "אחד הערכים לא תקין. בדקי אותו ונסי שוב.",
  notFound: "לא מצאנו את מה שחיפשת. אולי הוא נמחק.",
};

function genericMessage(action: FailedAction, what?: string): string {
  const w = what ? ` ${what}` : "";
  if (action === "load") return `לא הצלחנו לטעון${w}. נסי שוב בעוד רגע.`;
  if (action === "save") return `לא הצלחנו לשמור${w}. נסי שוב בעוד רגע.`;
  if (action === "delete") return `לא הצלחנו למחוק${w}. נסי שוב בעוד רגע.`;
  return "משהו השתבש. נסי שוב בעוד רגע.";
}

// השדות הטכניים של מה שנזרק, בכל צורה: Error, שגיאה של supabase-js ({ message, code }),
// או שגיאה של המערכת עם status ו-code.
function technicalParts(error: unknown): { message: string; code: string; status: string; name: string } {
  try {
    if (typeof error === "string") return { message: error, code: "", status: "", name: "" };
    if (error && typeof error === "object") {
      const o = error as Record<string, unknown>;
      return {
        message: typeof o.message === "string" ? o.message : "",
        code: typeof o.code === "string" ? o.code : "",
        status: typeof o.status === "number" || typeof o.status === "string" ? String(o.status) : "",
        name: typeof o.name === "string" ? o.name : "",
      };
    }
    return { message: String(error), code: "", status: "", name: "" };
  } catch {
    return { message: "", code: "", status: "", name: "" };
  }
}

/** הסוג של מה שנכשל. */
export function classifyError(error: unknown): FriendlyErrorKind {
  const p = technicalParts(error);
  return classifyTechnicalText([p.code, p.status, p.name, p.message].filter(Boolean).join(" "));
}

/**
 * המשפט שמראים במסך במקום הטקסט הטכני. את הטקסט הטכני רושם ביומן השגיאות.
 * לקרוא ב-catch של כל טעינה, שמירה ומחיקה:
 *   setMessage(friendlyErrorText(e, { source: "clients_screen", action: "load", what: "את הלקוחות" }))
 */
export function friendlyErrorText(
  error: unknown,
  where: { source: string; action?: FailedAction; what?: string; context?: Record<string, unknown> },
): string {
  try {
    const p = technicalParts(error);
    // עברית מפונקציה במסד: נכתבה בשבילה, ומוצגת כמו שהיא. ונרשמת כאזהרה, כדי שגם
    // סירוב כזה, או תקלה שהמסד מסביר בעברית, ישאירו עקבה ביומן (עיקרון 1).
    if (p.message && HEBREW.test(p.message) && SQLSTATE.test(p.code)) {
      void logError({
        source: where.source,
        level: "warning",
        error,
        context: { kind: "db_message", action: where.action ?? "other", code: p.code, ...where.context },
      });
      return p.message;
    }

    const kind = classifyError(error);
    const level: ErrorLevel = ENVIRONMENT_KINDS.has(kind) ? "warning" : "error";
    void logError({
      source: where.source,
      level,
      error,
      context: { kind, action: where.action ?? "other", code: p.code || null, status: p.status || null, ...where.context },
    });
    return kind === "generic" ? genericMessage(where.action ?? "other", where.what) : MESSAGES[kind];
  } catch {
    // הרשת לא יכולה להיות הסיבה שהודעה לא מופיעה.
    return genericMessage(where.action ?? "other", where.what);
  }
}
