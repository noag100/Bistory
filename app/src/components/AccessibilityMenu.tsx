import { useEffect, useId, useRef, useState } from 'react'

// רכיב נגישות: משנה רק את התצוגה, דרך מחלקות על <html> ו־CSS. לא משנה תוכן.
// הבחירות נשמרות בדפדפן (localStorage) ונשארות אחרי רענון.

const KEY = 'bistory-a11y'
const SIZES = [100, 115, 130, 150] as const

type Toggle = 'contrast' | 'links' | 'font' | 'spacing' | 'motion'
type Prefs = { size: number } & Record<Toggle, boolean>

const toggles: { key: Toggle; label: string }[] = [
  { key: 'contrast', label: 'ניגודיות גבוהה' },
  { key: 'links', label: 'הדגשת קישורים' },
  { key: 'font', label: 'גופן קריא' },
  { key: 'spacing', label: 'מרווח שורות גדול' },
  { key: 'motion', label: 'עצירת אנימציות' },
]

const defaults: Prefs = { size: 0, contrast: false, links: false, font: false, spacing: false, motion: false }

function read(): Prefs {
  try {
    const p = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Prefs
    p.size = Math.min(Math.max(Math.round(Number(p.size) || 0), 0), SIZES.length - 1)
    return p
  } catch {
    return { ...defaults }
  }
}

function apply(p: Prefs) {
  const html = document.documentElement
  html.style.fontSize = p.size ? `${SIZES[p.size]}%` : ''
  for (const t of toggles) html.classList.toggle(`a11y-${t.key}`, p[t.key])
}

/** מחיל את הבחירות השמורות לפני שהמסך מוצג, כדי שלא יהיה הבהוב. */
export function applySavedAccessibility() {
  apply(read())
}

export default function AccessibilityMenu() {
  const [open, setOpen] = useState(false)
  const [prefs, setPrefs] = useState<Prefs>(read)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const id = useId()

  const update = (p: Prefs) => {
    setPrefs(p)
    apply(p)
    try {
      if (JSON.stringify(p) === JSON.stringify(defaults)) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, JSON.stringify(p))
    } catch { /* דפדפן שלא שומר: הבחירה תחול רק עד הרענון */ }
  }

  // שינוי גודל: כשמגיעים לקצה והכפתור ננעל, הפוקוס עובר לכפתור השני ולא הולך לאיבוד
  const resize = (step: number) => update({ ...prefs, size: prefs.size + step })
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => {
      const act = document.activeElement as HTMLButtonElement | null
      if (!act || act === document.body || act.disabled) {
        panelRef.current?.querySelector<HTMLElement>('[data-size]:not(:disabled)')?.focus()
      }
    }, 0)
    return () => window.clearTimeout(t)
  }, [prefs.size, open])

  const close = () => { setOpen(false); btnRef.current?.focus() }

  useEffect(() => {
    if (!open) return
    panelRef.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close() } }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panelRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown) }
  }, [open])

  const changed = JSON.stringify(prefs) !== JSON.stringify(defaults)

  return (
    <div className="a11y">
      <button
        ref={btnRef}
        type="button"
        className="a11y-btn"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => setOpen(o => !o)}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="4.5" r="1.8" fill="currentColor" stroke="none" />
          <path d="M5 8.5l7 1.5 7-1.5M12 10v5m0 0l-3.5 6M12 15l3.5 6" />
        </svg>
        <span>נגישות</span>
      </button>

      {open && (
        <div ref={panelRef} id={`${id}-panel`} className="a11y-panel" role="dialog" aria-modal="false" aria-labelledby={`${id}-title`}>
          <h2 id={`${id}-title`} className="a11y-title">נגישות</h2>

          <div className="a11y-size" role="group" aria-labelledby={`${id}-size`}>
            <span id={`${id}-size`}>גודל טקסט</span>
            <button type="button" className="secondary" data-size="-1" onClick={() => resize(-1)} disabled={prefs.size === 0} aria-label="הקטנת טקסט">א−</button>
            <output aria-live="polite">{SIZES[prefs.size]}%</output>
            <button type="button" className="secondary" data-size="1" onClick={() => resize(1)} disabled={prefs.size === SIZES.length - 1} aria-label="הגדלת טקסט">א+</button>
          </div>

          <ul className="a11y-list">
            {toggles.map(t => (
              <li key={t.key}>
                <button
                  type="button"
                  className={`a11y-toggle${prefs[t.key] ? ' on' : ''}`}
                  aria-pressed={prefs[t.key]}
                  onClick={() => update({ ...prefs, [t.key]: !prefs[t.key] })}
                >
                  <span>{t.label}</span>
                  <span className="a11y-state">{prefs[t.key] ? 'פועל' : 'כבוי'}</span>
                </button>
              </li>
            ))}
          </ul>

          <div className="a11y-foot">
            <button type="button" className="secondary" onClick={() => update({ ...defaults })} disabled={!changed}>איפוס</button>
            <button type="button" className="secondary" onClick={close}>סגירה</button>
          </div>
          <a className="a11y-link" href="#/accessibility" onClick={() => setOpen(false)}>הצהרת נגישות</a>
          <p className="a11y-note">הכפתורים משנים רק את התצוגה, והבחירות נשמרות בדפדפן הזה.</p>
        </div>
      )}
    </div>
  )
}
