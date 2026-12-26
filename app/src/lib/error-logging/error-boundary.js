import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// יעד: app/src/lib/error-logging/error-boundary.tsx
//
// הקובץ של רות מהסקיל error-handling-doctrine, כמו שהוא, עם שני שינויים לקורס:
//   1. כפתורים רגילים (<button>) עם הסגנון של המערכת, במקום רכיב הכפתור של shadcn
//      שאין במערכות של הקורס. ⚠️ את שמות הסגנונות (className) לוקחים מהכפתורים
//      שכבר יש במערכת, ומסקיל המותג.
//   2. "נסי שוב" בלשון נקבה, כמו שאר ההודעות במערכת. (אצל רות: "נסו שוב".)
//
// קריסת רינדור של React אינה נתפסת ע"י window.onerror — צריך class component
// עם getDerivedStateFromError. בלי זה, קריסה בדף אחד מציגה מסך לבן ואינה
// נרשמת בשום מקום.
//
// חיווט: לעטוף את המסכים **בתוך** המסגרת (בתוך <main>, מתחת לתפריט), לא סביבה —
// כך שקריסת מסך משאירה את הפס העליון והתפריט שמישים. ו-key לפי הכתובת, כדי
// שמעבר למסך אחר בתפריט יחזיר את המסך החדש ולא ישאיר את ההודעה:
//   <ErrorBoundary key={path} source="app_shell">{המסכים}</ErrorBoundary>
import { Component } from "react";
import { logError } from "./log-error";
export class ErrorBoundary extends Component {
    state = { error: null };
    static getDerivedStateFromError(error) {
        return { error };
    }
    componentDidCatch(error, info) {
        console.error(error);
        try {
            void logError({
                source: this.props.source ?? "react_error_boundary",
                level: "error",
                error,
                context: {
                    mechanism: "react_error_boundary",
                    componentStack: info.componentStack?.slice(0, 4000),
                },
            });
        }
        catch {
            /* logging must never break the fallback */
        }
    }
    reset = () => this.setState({ error: null });
    render() {
        if (!this.state.error)
            return this.props.children;
        if (this.props.fallback)
            return this.props.fallback;
        // BISTORY: הכפתורים בסגנון של המערכת (btn, secondary-btn), בתוך המסגרת של המסך.
        const content = (_jsx("main", { id: "main-content", tabIndex: -1, className: "soon", children: _jsxs("div", { dir: "rtl", role: "alert", children: [_jsx("h1", { children: "\u05DE\u05E9\u05D4\u05D5 \u05D4\u05E9\u05EA\u05D1\u05E9" }), _jsx("p", { children: "\u05D0\u05D9\u05E8\u05E2\u05D4 \u05E9\u05D2\u05D9\u05D0\u05D4 \u05D1\u05DC\u05EA\u05D9 \u05E6\u05E4\u05D5\u05D9\u05D4 \u05D1\u05E2\u05DE\u05D5\u05D3 \u05D6\u05D4. \u05D4\u05E9\u05D2\u05D9\u05D0\u05D4 \u05EA\u05D5\u05E2\u05D3\u05D4 \u05D1\u05DE\u05E2\u05E8\u05DB\u05EA. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1 \u05D0\u05D5 \u05DC\u05E8\u05E2\u05E0\u05DF \u05D0\u05EA \u05D4\u05D3\u05E3." }), _jsxs("p", { className: "soon-actions", children: [_jsx("button", { type: "button", className: "btn", onClick: this.reset, children: "\u05E0\u05E1\u05D9 \u05E9\u05D5\u05D1" }), " ", _jsx("button", { type: "button", className: "btn secondary-btn", onClick: () => window.location.reload(), children: "\u05E8\u05E2\u05E0\u05D5\u05DF \u05D4\u05D3\u05E3" })] })] }) }));
        return this.props.frame ? this.props.frame(content) : content;
    }
}
