// הכפתור הצף "?" שפותח את הפאנל. כמו אצל רות (contextual-help-panel, Part 4 ו-Part 5):
//   - כפתור אמיתי (<button>), עם aria-label.
//   - במסך שאין לו עזרה ברשימה, הכפתור לא מופיע בכלל.
//   - מוצב פעם אחת, בתוך המסגרת של המסכים הפנימיים (רק למי שמחוברת), ולא במסך הכניסה
//     ולא בדפים הפתוחים (/about, /privacy, /terms, /accessibility).
// מעבר למסך אחר סוגר את הפאנל.

import { useEffect, useRef, useState } from 'react'
import { useHelpText } from '../../help/help-texts'
import { useRouteHelp } from '../../help/useRouteHelp'
import { HelpPanel } from './HelpPanel'

export function HelpButton() {
  const t = useHelpText()
  const topic = useRouteHelp()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  // מסך אחר: הפאנל נסגר
  useEffect(() => {
    setOpen(false)
  }, [topic])

  if (!topic) return null

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="help-button"
        aria-label={t('help.open')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">?</span>
      </button>
      <HelpPanel
        open={open}
        topic={topic}
        onClose={() => setOpen(false)}
        returnFocusTo={buttonRef}
        // הסקיל user-manual מוסיף כאן footer, עם הקישור הקבוע "מדריך למשתמשת"
      />
    </>
  )
}
