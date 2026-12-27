// הפאנל עצמו: נפתח מהצד, ומציג את העזרה של המסך שפתוח עכשיו. כמו אצל רות
// (contextual-help-panel, Part 4), עם הבדל אחד: אצל רות זה רכיב Sheet של shadcn.
// במערכות של הקורס בדרך כלל אין shadcn, ולא מוסיפים חבילה בשביל פאנל אחד. לכן זה
// רכיב <dialog> של הדפדפן, עם אותה התנהגות:
//   - role="dialog" (מובנה ב-<dialog>), ו-aria-labelledby על הכותרת.
//   - Esc סוגר. לחיצה מחוץ לפאנל סוגרת.
//   - בפתיחה הפוקוס עובר לתוך הפאנל, ובזמן שהוא פתוח המקלדת לא יוצאת ממנו.
//   - בסגירה הפוקוס חוזר לכפתור שפתח אותו.
//   - הדף שמאחור לא נגלל.

import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { useHelpText } from '../../help/help-texts'
import type { HelpTopic } from '../../help/helpRegistry'
import './help-panel.css'

/**
 * מילים באנגלית, מספרים ומיילים בתוך משפט בעברית עוטפים ב-<bdi>, כדי שהסדר במשפט
 * לא יתהפך. הטקסטים עצמם נשארים בלי תגיות, והפונקציה עוטפת לבד.
 */
export function withBdi(text: string): ReactNode[] {
  return text
    .split(/([A-Za-z0-9][A-Za-z0-9@._\-/:+ ]*[A-Za-z0-9]|[A-Za-z0-9])/)
    .map((part, i) => (i % 2 === 1 ? <bdi key={i}>{part}</bdi> : part))
}

type Props = {
  open: boolean
  /** הנושא של המסך. null: מופיע "אין עזרה זמינה למסך הזה". */
  topic: HelpTopic | null
  /** נקרא בכל סגירה: כפתור הסגירה, Esc, לחיצה מחוץ לפאנל. */
  onClose: () => void
  /** הכפתור שפתח את הפאנל. אליו חוזר הפוקוס בסגירה. */
  returnFocusTo: RefObject<HTMLElement | null>
  /**
   * אזור קבוע בתחתית הפאנל, מחוץ לגלילה של התוכן. מקבל פונקציה שסוגרת את הפאנל
   * בלי להחזיר את הפוקוס לכפתור, לקישור שעובר למסך אחר (למשל "מדריך למשתמשת",
   * מהסקיל user-manual): שם הפוקוס עובר למסך החדש.
   */
  footer?: (closeForNavigation: () => void) => ReactNode
}

export function HelpPanel({ open, topic, onClose, returnFocusTo, footer }: Props) {
  const t = useHelpText()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // פתיחה וסגירה לפי open. showModal: הפאנל מעל הכול, והמקלדת נשארת בתוכו.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  // בזמן שהפאנל פתוח, הדף שמאחור לא נגלל
  useEffect(() => {
    if (!open) return
    const root = document.documentElement
    const before = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = before
    }
  }, [open])

  const close = (returnFocus: boolean) => {
    dialogRef.current?.close()
    onClose()
    if (returnFocus) returnFocusTo.current?.focus()
  }

  return (
    <dialog
      ref={dialogRef}
      className="help-panel"
      aria-labelledby={titleId}
      // Esc
      onCancel={(e) => {
        e.preventDefault()
        close(true)
      }}
      // לחיצה על הרקע הכהה, מחוץ לפאנל
      onClick={(e) => {
        if (e.target === e.currentTarget) close(true)
      }}
    >
      <div className="help-panel-inner">
        <div className="help-panel-head">
          <h2 id={titleId}>{withBdi(topic ? t(topic.titleKey) : t('help.panelTitle'))}</h2>
          <button type="button" className="help-panel-close" aria-label={t('help.close')} onClick={() => close(true)}>
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="help-panel-body">
          {topic ? (
            topic.sections.map((s) => (
              <section key={s.headingKey}>
                <h3>{withBdi(t(s.headingKey))}</h3>
                <p>{withBdi(t(s.bodyKey))}</p>
              </section>
            ))
          ) : (
            <p>{t('help.empty')}</p>
          )}
        </div>

        {footer && <div className="help-panel-foot">{footer(() => close(false))}</div>}
      </div>
    </dialog>
  )
}
