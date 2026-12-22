// כרטיס הברכה: אותו ציור בתצוגה המקדימה (ברכה וסיום הזמנה) ובכרטיס שנפתח מהקישור (#/card/...).
// שלוש תבניות בלבד, בלי תמונה אישית (החלטת המשתמשת, 22.12.2026).
export type Template = 'flowers' | 'celebration' | 'sweet_moment'

export const TEMPLATES: { id: Template; name: string; mark: string }[] = [
  { id: 'flowers', name: 'פרחים', mark: '✿ ✿ ✿' },
  { id: 'celebration', name: 'חגיגה', mark: '✦ ✧ ✦' },
  { id: 'sweet_moment', name: 'רגע מתוק', mark: '★ ★ ★' },
]

type Props = {
  template: Template | null
  recipient?: string | null
  sender?: string | null
  message?: string | null
  /** טקסט כשאין ברכה (בתצוגה המקדימה) */
  placeholder?: string
  big?: boolean
  label?: string
}

export default function GreetingCard({ template, recipient, sender, message, placeholder, big = false, label }: Props) {
  const tpl = TEMPLATES.find(t => t.id === template)
  const to = recipient?.trim()
  const from = sender?.trim()
  const text = message?.trim()
  return (
    <div className={`gc-preview gc-${template ?? 'none'}${big ? ' gc-big' : ''}`} role="group" aria-label={label}>
      <span className="gc-mark" aria-hidden="true">{tpl?.mark ?? '★ ★ ★'}</span>
      {to && <p className="gc-to">ל{to}</p>}
      {(text || placeholder) && <p className="gc-msg">{text || placeholder}</p>}
      {from && <p className="gc-from">באהבה, {from}</p>}
      <p className="gc-foot" aria-hidden="true">BISTORY · כל ביס אגדה</p>
    </div>
  )
}
