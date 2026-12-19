import { useEffect, useRef, useState } from 'react'

// תפריט מתקפל: נפתח בכפתור, נסגר ב־Esc, בלחיצה מחוץ לו ובמעבר מסך.
// בפתיחה הפוקוס עובר לקישור הראשון, ובסגירה ב־Esc חוזר לכפתור.
export function useDisclosure() {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const onHash = () => setOpen(false)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    if (!open) return
    // אחרי שהמגירה הופיעה (ולא באותו רגע), כדי שהפוקוס ייכנס אליה
    const t = window.setTimeout(() => panelRef.current?.querySelector<HTMLElement>('a, button')?.focus(), 30)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); btnRef.current?.focus() }
    }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panelRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false)
    }
    // יציאה מהתפריט ב־Tab סוגרת אותו, כדי שהפוקוס לא יגיע לכפתורים שמאחורי הרקע המעומעם
    const panel = panelRef.current
    const onFocusOut = (e: FocusEvent) => {
      const to = e.relatedTarget as Node | null
      if (to && !panel?.contains(to) && !btnRef.current?.contains(to)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    panel?.addEventListener('focusout', onFocusOut)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
      panel?.removeEventListener('focusout', onFocusOut)
    }
  }, [open])

  return { open, setOpen, btnRef, panelRef }
}
