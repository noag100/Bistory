import { useState } from 'react'
import { supabase, type CollectionItem } from './supabase'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logEvent } from './lib/log-event'
import { isValid, validateDessert, validateNewDessert } from './lib/validation'
import { focusFirstInvalid, useFieldErrors } from './lib/use-field-errors'

export type Details = { description: string; ingredients: string }

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

type FieldProps = { id: string; label: string; value: string; onChange: (v: string) => void; onLeave: () => void; error?: string | null; hint?: string; multiline?: boolean; type?: string; inputMode?: 'decimal' | 'numeric'; required?: boolean; placeholder?: string }

function Field({ id, label, value, onChange, onLeave, error, hint, multiline, type = 'text', inputMode, required, placeholder }: FieldProps) {
  const describedBy = [error ? `${id}-err` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined
  return (
    <>
      <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {multiline ? (
        <textarea id={id} rows={2} value={value} onBlur={onLeave} placeholder={placeholder} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={e => onChange(e.target.value)} />
      ) : (
        <input id={id} type={type} inputMode={inputMode} step={type === 'number' ? 'any' : undefined} value={value} onBlur={onLeave} placeholder={placeholder} required={required} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={e => onChange(e.target.value)} />
      )}
      {hint && !error && <p id={`${id}-hint`} className="small">{hint}</p>}
      {error && <p id={`${id}-err`} className="field-error">{error}</p>}
    </>
  )
}

/** טופס הוספת קינוח חדש לקולקציה */
export function AddDessert({ collectionId, onAdded, onCancel }: { collectionId: number; onAdded: (row: CollectionItem, d: Details) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [qty, setQty] = useState('0')
  const [key] = useState(newKey)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const errs = validateNewDessert({ name, description, price, qty })
  const { show, leave, showAll } = useFieldErrors(errs)

  const submit = async (form: HTMLFormElement) => {
    showAll()
    if (!isValid(errs)) { focusFirstInvalid(form); return }
    if (!supabase) return
    setSaving(true)
    setError(null)
    const { data, error: err } = await supabase.rpc('chef_add_dessert', {
      p_collection_id: collectionId, p_name: name, p_description: description, p_ingredients: '',
      p_weekly_price: Number(price), p_initial_quantity: Number(qty), p_operation_key: key,
    })
    const row = (Array.isArray(data) ? data[0] : data) as CollectionItem | undefined
    setSaving(false)
    if (err || !row) { setError(err ? friendlyErrorText(err, { source: 'dessert_forms', action: 'other', context: { op: 'add' } }) : 'הקינוח לא נוסף.'); return }
    void logEvent('record_created', { table: 'collection_items', record_id: row.id, what: `קינוח חדש בקולקציה: ${row.display_name}, ${row.available_quantity} יחידות` })
    onAdded(row, { description: description.trim(), ingredients: '' })
  }

  return (
    <section className="card add-card" aria-labelledby="add-title">
      <h2 id="add-title">קינוח חדש</h2>
      <form onSubmit={e => { e.preventDefault(); void submit(e.currentTarget) }} noValidate>
        <Field id="add-name" label="שם הקינוח" value={name} onChange={setName} onLeave={() => leave('name')} error={show('name')} required />
        <Field id="add-desc" label="תיאור" value={description} onChange={setDescription} onLeave={() => leave('description')} error={show('description')} multiline />
        <div className="two">
          <div><Field id="add-price" label="מחיר שבועי ליחידה (₪)" value={price} onChange={setPrice} onLeave={() => leave('price')} error={show('price')} type="number" inputMode="decimal" required /></div>
          <div><Field id="add-qty" label="כמה יחידות זמינות להזמנה" value={qty} onChange={setQty} onLeave={() => leave('qty')} error={show('qty')} type="number" inputMode="numeric" hint="מספר היחידות שלקוחות יוכלו להזמין השבוע. נרשם ביומן המלאי." required /></div>
        </div>
        <div className="actions">
          <button type="submit" disabled={saving}>{saving ? 'מוסיפה…' : 'הוספה לקולקציה'}</button>
          <button type="button" className="secondary" onClick={onCancel} disabled={saving}>ביטול</button>
        </div>
        <p className="save-status" role="status">{error && <span className="field-error">הקינוח לא נוסף: {error}</span>}</p>
      </form>
    </section>
  )
}

/** טופס עריכת שם ותיאור בתוך כרטיס קינוח */
export function EditDessert({ item, details, onSaved, onCancel }: { item: CollectionItem; details: Details; onSaved: (row: CollectionItem, d: Details) => void; onCancel: () => void }) {
  const [name, setName] = useState(item.dessert_name)
  const [description, setDescription] = useState(details.description)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const errs = validateDessert({ name, description })
  const { show, leave, showAll } = useFieldErrors(errs)
  const p = `edit-${item.id}`

  const submit = async (form: HTMLFormElement) => {
    showAll()
    if (!isValid(errs)) { focusFirstInvalid(form); return }
    if (!supabase) return
    setSaving(true)
    setError(null)
    // השדה "רכיבים" כבר לא מוצג במסכים. שולחים את הערך הקיים כמו שהוא, כדי לא למחוק מידע מהמסד.
    const { data, error: err } = await supabase.rpc('chef_update_dessert', { p_id: item.id, p_name: name, p_description: description, p_ingredients: details.ingredients ?? '' })
    const row = (Array.isArray(data) ? data[0] : data) as CollectionItem | undefined
    setSaving(false)
    if (err || !row) { setError(err ? friendlyErrorText(err, { source: 'dessert_forms', action: 'other', context: { op: 'update' } }) : 'השינוי לא נשמר.'); return }
    void logEvent('record_updated', { table: 'desserts', record_id: row.id, fields: ['name', 'description'], what: `פרטי קינוח נשמרו: ${row.dessert_name}` })
    onSaved(row, { description: description.trim(), ingredients: details.ingredients })
  }

  return (
    <form className="edit-box" onSubmit={e => { e.preventDefault(); void submit(e.currentTarget) }} noValidate>
      <Field id={`${p}-name`} label={item.is_secret ? 'שם הקינוח האמיתי' : 'שם הקינוח'} value={name} onChange={setName} onLeave={() => leave('name')} error={show('name')}
        hint={item.is_secret ? 'ללקוחות יוצג "טעימה סודית".' : undefined} required />
      <Field id={`${p}-desc`} label="תיאור" value={description} onChange={setDescription} onLeave={() => leave('description')} error={show('description')} multiline />
      <div className="actions">
        <button type="submit" disabled={saving}>{saving ? 'שומרת…' : 'שמירת פרטים'}</button>
        <button type="button" className="secondary" onClick={onCancel} disabled={saving}>ביטול</button>
      </div>
      <p className="save-status" role="status">{error && <span className="field-error">לא נשמר: {error}</span>}</p>
    </form>
  )
}
