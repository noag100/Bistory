import { useState } from 'react'
import type { FieldErrors } from './validation'

// מתי מציגים הודעה ליד שדה: אחרי שיצאו ממנו, או אחרי ניסיון שמירה. לא לפני שהתחילו למלא.
// הכללים עצמם ב־validation.ts.

// הודעה שמופיעה באמצע לחיצה מזיזה את הכפתור, והלחיצה הולכת לאיבוד. לכן מחכים לסוף הלחיצה.
let pressing = false
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { pressing = true }, true)
  for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => { pressing = false }, true)
}
const afterPress = (run: () => void) => {
  if (!pressing) { run(); return }
  const done = () => {
    window.removeEventListener('pointerup', done)
    window.removeEventListener('pointercancel', done)
    window.setTimeout(run, 50)
  }
  window.addEventListener('pointerup', done)
  window.addEventListener('pointercancel', done)
}

export function useFieldErrors<K extends string>(errors: FieldErrors<K>) {
  const [left, setLeft] = useState<Partial<Record<K, boolean>>>({})
  const [tried, setTried] = useState(false)
  return {
    /** ההודעה להצגה עכשיו, אם יש */
    show: (k: K): string | undefined => (tried || left[k] ? errors[k] : undefined),
    /** יצאו מהשדה */
    leave: (k: K) => afterPress(() => setLeft(l => ({ ...l, [k]: true }))),
    /** ניסו לשמור: מציגים את כל ההודעות */
    showAll: () => setTried(true),
    reset: () => { setTried(false); setLeft({}) },
  }
}

/** הסמן עובר לשדה הראשון שצריך תיקון, אחרי שההודעות הופיעו */
export const focusFirstInvalid = (form: ParentNode | null | undefined) =>
  window.setTimeout(() => form?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus(), 0)
