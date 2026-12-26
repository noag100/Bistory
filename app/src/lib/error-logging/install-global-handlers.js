// יעד: app/src/lib/error-logging/install-global-handlers.ts
//
// הקובץ של רות מהסקיל error-handling-doctrine, כמו שהוא.
//
// שלושה מאזינים גלובליים — לא שניים. כל אחד עטוף ב-try/catch משלו: מאזין
// גלובלי שזורק הוא התרחיש הגרוע ביותר (הוא רץ בדיוק כשמשהו כבר נשבר).
//
// חיווט: useEffect חד-פעמי בשורש האפליקציה (App.tsx):
//   useEffect(() => { installGlobalErrorHandlers(); }, []);
import { logError } from "./log-error";
let installed = false;
export function installGlobalErrorHandlers() {
    if (typeof window === "undefined")
        return; // SSR
    if (installed)
        return; // אידמפוטנטי — StrictMode מריץ effects פעמיים
    installed = true;
    // 1. שגיאות JS לא-נתפסות.
    window.addEventListener("error", (event) => {
        try {
            // כישלון טעינת משאב (תמונה, script) מגיע לאותו מאזין בלי message ובלי
            // error. אין בו מידע שימושי — מתעלמים.
            if (!event.message && !event.error)
                return;
            void logError({
                source: "window_error",
                level: "error",
                error: event.error ?? event.message,
                context: {
                    mechanism: "window.onerror",
                    filename: event.filename,
                    lineno: event.lineno,
                    colno: event.colno,
                },
            });
        }
        catch {
            /* never throw from a global handler */
        }
    });
    // 2. chunk שנעלם — כמעט תמיד טאב שהיה פתוח לאורך דיפלוי (שם הקובץ עם ה-hash
    //    כבר לא קיים ב-CDN).
    //
    //    ⚠️ level: "warning" במכוון. זו תקלת תשתית צפויה ולא באג בקוד; ב-Bucket
    //    ה-"error" היא הייתה מטביעה TypeError אמיתיים.
    //
    //    ⚠️ אנחנו **לא** קוראים ל-preventDefault ו**לא** מרעננים אוטומטית:
    //    ריענון שקט עלול למחוק עריכות בטופס פתוח. המסכים שיכולים להיכשל כך
    //    מציעים פעולת "רענון" משלהם.
    window.addEventListener("vite:preloadError", (event) => {
        try {
            const payload = event.payload;
            void logError({
                source: "vite_preload_error",
                level: "warning",
                error: payload ?? "vite:preloadError",
                context: { mechanism: "vite:preloadError", online: navigator.onLine },
            });
        }
        catch {
            /* never throw from a global handler */
        }
    });
    // 3. promise שנדחה בלי catch.
    window.addEventListener("unhandledrejection", (event) => {
        try {
            void logError({
                source: "unhandledrejection",
                level: "error",
                error: event.reason,
                context: { mechanism: "unhandledrejection" },
            });
        }
        catch {
            /* never throw from a global handler */
        }
    });
}
