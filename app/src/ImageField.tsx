import { useId, useRef, useState } from 'react'
import { ACCEPT, FileError, checkImage, deleteImage, imageTable, imageUrl, uploadImage, type ImageParent, type StoredImage } from './files'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logEvent } from './lib/log-event'

type Props = {
  parent: ImageParent
  parentId: number
  /** שם הקינוח או המארז, לתיאור התמונה וליומן */
  name: string
  images: StoredImage[]
  onChange: (images: StoredImage[]) => void
}

/** תמונה אחת לקינוח או למארז: העלאה, החלפה ומחיקה. רק במסכי הקונדיטורית. */
export default function ImageField({ parent, parentId, name, images, onChange }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<'upload' | 'delete' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState('')
  const current = images[0] ?? null
  const label = parent === 'desserts' ? 'קינוח' : 'מארז'

  const fail = (e: unknown, op: string) => {
    const err = e instanceof FileError ? e : new FileError('הפעולה לא הצליחה. נסי שוב בעוד רגע.', e)
    if (err.detail) friendlyErrorText(err.detail, { source: imageTable(parent), action: op === 'delete' ? 'delete' : 'save', context: { op, id: parentId } })
    setError(err.message)
  }

  const upload = async (file: File) => {
    setDone('')
    const problem = checkImage(file)
    if (problem) { setError(problem); return }
    setBusy('upload')
    setError(null)
    let next: StoredImage[]
    try {
      const row = await uploadImage(parent, parentId, file)
      next = [row]
      void logEvent('record_created', { table: imageTable(parent), record_id: row.id, what: `תמונה הועלתה ל${label}: ${name}` })
      // החלפה: התמונה הקודמת נמחקת רק אחרי שהחדשה נשמרה. נכשל? החדשה מוצגת, והישנה תימחק בפעם הבאה.
      for (const old of images) {
        try { await deleteImage(parent, old) } catch (e) { next.push(old); friendlyErrorText(e instanceof FileError ? e.detail ?? e : e, { source: imageTable(parent), action: 'delete', context: { op: 'replace', id: parentId } }) }
      }
      onChange(next)
      setDone('התמונה נשמרה, ואין צורך בפעולה נוספת.')
    } catch (e) { fail(e, 'upload') }
    setBusy(null)
  }

  const remove = async () => {
    if (!current || !window.confirm(`למחוק את התמונה של ${name}?`)) return
    setBusy('delete')
    setError(null)
    setDone('')
    let left = images
    try {
      for (const img of images) { await deleteImage(parent, img); left = left.filter(x => x.id !== img.id) }
      void logEvent('record_deleted', { table: imageTable(parent), record_id: current.id, what: `תמונה נמחקה מ${label}: ${name}` })
      setDone('התמונה נמחקה.')
      input.current?.focus()
    } catch (e) { fail(e, 'delete') }
    onChange(left)
    setBusy(null)
  }

  const url = imageUrl(current?.storage_key)
  return (
    <div className="img-field" role="group" aria-label={`תמונה: ${name}`}>
      {url ? <img src={url} alt={name} className="img-thumb" /> : <p className="small">אין עדיין תמונה.</p>}
      <div className="actions">
        <input ref={input} id={id} type="file" accept={ACCEPT} className="sr-only file-input" disabled={!!busy}
          aria-describedby={`${id}-hint${error ? ` ${id}-err` : ''}`}
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f) }} />
        <label htmlFor={id} className={`file-btn${busy ? ' off' : ''}`}>{busy === 'upload' ? 'מעלה…' : current ? 'החלפת תמונה' : 'העלאת תמונה'}</label>
        {current && <button type="button" className="secondary" onClick={() => void remove()} disabled={!!busy} aria-label={`מחיקת התמונה של ${name}`}>{busy === 'delete' ? 'מוחקת…' : 'מחיקת תמונה'}</button>}
      </div>
      <p id={`${id}-hint`} className="small">התמונה נשמרת לבד, מיד אחרי הבחירה. אין צורך ללחוץ על "שמירה". JPG, PNG או WEBP, עד 15MB. היא מוצגת לכל מי שנכנסת לאתר.</p>
      <p className={done ? 'notice-ok' : 'save-status'} role="status">{done}</p>
      {error && <p id={`${id}-err`} className="field-error" role="alert">{error}</p>}
    </div>
  )
}
