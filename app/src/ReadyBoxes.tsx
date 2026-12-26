import { useCallback, useEffect, useState } from 'react'
import { supabase, type CollectionItem } from './supabase'
import { friendlyErrorText } from './lib/error-logging/friendly-error'
import { logEvent } from './lib/log-event'
import ImageField from './ImageField'
import { FileError, listImages, type StoredImage } from './files'
import { isValid, validateReadyBox, LIMITS, type BoxField, type FieldErrors } from './lib/validation'
import { focusFirstInvalid, useFieldErrors } from './lib/use-field-errors'

type BoxItem = { collection_item_id: number; quantity: number }
type Box = { id: number; name: string; description: string; size: number; box_price: number; is_listed: boolean; items: BoxItem[]; active_orders: number }
type Draft = { id: number | null; name: string; description: string; size: 6 | 12; price: string; listed: boolean; qty: Record<number, number>; priceChecked: boolean }

const money = (n: number) => `${Number(n).toLocaleString('he-IL')} ₪`
const itemName = (it: CollectionItem | undefined) => (!it ? 'קינוח' : it.is_secret ? `טעימה סודית (${it.dessert_name})` : it.display_name)

function toDraft(b: Box | null): Draft {
  if (!b) return { id: null, name: '', description: '', size: 6, price: '', listed: true, qty: {}, priceChecked: false }
  return {
    id: b.id, name: b.name, description: b.description, size: b.size === 12 ? 12 : 6, price: String(b.box_price), listed: b.is_listed,
    qty: Object.fromEntries(b.items.map(i => [i.collection_item_id, i.quantity])), priceChecked: false,
  }
}
const sameComposition = (a: Record<number, number>, b: Record<number, number>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of keys) if ((a[Number(k)] ?? 0) !== (b[Number(k)] ?? 0)) return false
  return true
}

export default function ReadyBoxes({ collectionId, items }: { collectionId: number; items: CollectionItem[] }) {
  const [boxes, setBoxes] = useState<Box[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [toggling, setToggling] = useState<number | null>(null)

  const [images, setImages] = useState<Record<number, StoredImage[]>>({})
  const [imagesError, setImagesError] = useState<string | null>(null)

  const byId = new Map(items.map(i => [i.id, i]))

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setLoadError(null)
    const { data, error } = await supabase.rpc('chef_ready_boxes', { p_collection_id: collectionId })
    if (error) setLoadError(friendlyErrorText(error, { source: 'ready_boxes', action: 'load', what: 'את המארזים' }))
    else {
      const rows = (data ?? []) as Box[]
      setBoxes(rows)
      setImagesError(null)
      try { setImages(await listImages('ready_boxes', rows.map(b => b.id))) } catch (e) {
        setImagesError(friendlyErrorText(e instanceof FileError ? e.detail : e, { source: 'ready_boxes_files', action: 'load', what: 'את התמונות' }))
      }
    }
    setLoading(false)
  }, [collectionId])
  useEffect(() => { if (supabase) void load(); else setLoading(false) }, [load])

  const original = draft?.id ? boxes.find(b => b.id === draft.id) ?? null : null
  const total = draft ? Object.values(draft.qty).reduce((a, b) => a + b, 0) : 0
  const compositionChanged = !!draft && !!original && !sameComposition(draft.qty, toDraft(original).qty)
  const priceChanged = !!draft && !!original && Number(draft.price) !== Number(original.box_price)
  const needPriceCheck = compositionChanged && !priceChanged
  const errors: FieldErrors<BoxField> = draft ? validateReadyBox({ ...draft, total, needPriceCheck }) : {}
  const { show, leave, showAll, reset } = useFieldErrors<BoxField>(errors)
  const openDraft = (b: Box | null) => { setDraft(toDraft(b)); setNotice(null); setSaveError(null); reset() }
  const fieldError = (k: BoxField, text = show(k)) => text && <p id={`box-${k}-err`} className="field-error">{text}</p>
  const aria = (k: BoxField) => ({ onBlur: () => leave(k), 'aria-invalid': show(k) ? true : undefined, 'aria-describedby': show(k) ? `box-${k}-err` : undefined })

  const setQty = (id: number, n: number) => setDraft(d => (d ? { ...d, qty: { ...d.qty, [id]: Math.max(0, n) }, priceChecked: false } : d))

  const save = async (form: HTMLFormElement) => {
    if (!draft) return
    showAll()
    if (!isValid(errors)) { focusFirstInvalid(form); return }
    if (!supabase) return
    setSaving(true)
    setSaveError(null)
    const payload = Object.entries(draft.qty).filter(([, q]) => q > 0).map(([id, q]) => ({ collection_item_id: Number(id), quantity: q }))
    const { data, error } = await supabase.rpc('chef_save_ready_box', {
      p_collection_id: collectionId, p_id: draft.id, p_name: draft.name, p_description: draft.description, p_size: draft.size,
      p_price: Number(draft.price), p_is_listed: draft.listed, p_items: payload,
    })
    const row = (Array.isArray(data) ? data[0] : data) as Box | undefined
    setSaving(false)
    if (error || !row) { setSaveError(error ? friendlyErrorText(error, { source: 'ready_boxes', action: 'other', context: { op: 'save' } }) : 'המארז לא נשמר.'); return }
    void logEvent(draft.id ? 'record_updated' : 'record_created', {
      table: 'ready_boxes', record_id: row.id, what: draft.id ? `מארז מוכן נשמר: ${row.name}` : `מארז מוכן חדש: ${row.name}`,
      ...(draft.id ? { fields: ['name', 'description', 'size', 'box_price', 'is_listed', 'items'] } : {}),
    })
    setBoxes(list => (list.some(b => b.id === row.id) ? list.map(b => (b.id === row.id ? row : b)) : [...list, row]))
    setNotice(draft.id ? `נשמר: ${row.name}` : `נוסף מארז: ${row.name}`)
    setDraft(null)
  }

  const toggle = async (b: Box) => {
    if (!supabase) return
    setToggling(b.id)
    const { data, error } = await supabase.rpc('chef_set_ready_box_listed', { p_id: b.id, p_is_listed: !b.is_listed })
    const row = (Array.isArray(data) ? data[0] : data) as Box | undefined
    setToggling(null)
    if (error || !row) { setNotice(`לא נשמר. ${error ? friendlyErrorText(error, { source: 'ready_boxes', action: 'other', context: { op: 'toggle' } }) : 'נסי שוב בעוד רגע.'}`); return }
    void logEvent('record_updated', { table: 'ready_boxes', record_id: row.id, fields: ['is_listed'], what: `מארז מוכן "${row.name}" ${row.is_listed ? 'מוצג באתר' : 'הוסתר מהאתר'}` })
    setBoxes(list => list.map(x => (x.id === row.id ? row : x)))
  }

  const editor = draft && (
    <form className="card box-edit" onSubmit={e => { e.preventDefault(); void save(e.currentTarget) }} noValidate aria-labelledby="box-edit-title">
      <h3 id="box-edit-title">{draft.id ? `עריכת המארז "${original?.name ?? ''}"` : 'מארז חדש'}</h3>
      <label htmlFor="box-name">שם המארז *</label>
      <input id="box-name" type="text" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} {...aria('name')} />
      {fieldError('name')}
      <label htmlFor="box-desc">תיאור</label>
      <textarea id="box-desc" rows={2} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} {...aria('description')} />
      {fieldError('description')}

      <fieldset className="size-pick">
        <legend>גודל המארז</legend>
        {[6, 12].map(n => (
          <label key={n} className="check">
            <input type="radio" name="box-size" checked={draft.size === n} onChange={() => setDraft({ ...draft, size: n as 6 | 12, priceChecked: false })} />
            {n} יחידות
          </label>
        ))}
      </fieldset>

      <fieldset className="compo" tabIndex={-1} data-invalid={show('items') ? true : undefined} aria-describedby={show('items') ? 'box-items-err' : undefined}>
        <legend>הרכב <span className={`count${total === draft.size ? ' ok' : ''}`} aria-live="polite">נבחרו {total} מתוך {draft.size}</span></legend>
        {items.map(it => {
          const q = draft.qty[it.id] ?? 0
          const short = q > 0 && it.available_quantity < q
          return (
            <div key={it.id} className="compo-row">
              <span className="compo-name">
                {itemName(it)}
                {short && <span className="small warn"> · {it.available_quantity === 0 ? 'אזל במלאי' : `במלאי רק ${it.available_quantity}`}</span>}
                {!it.is_listed && <span className="small"> · מוסתר בתפריט</span>}
              </span>
              <div className="stepper" role="group" aria-label={`כמות ${itemName(it)}`}>
                <button type="button" className="secondary" onClick={() => setQty(it.id, q - 1)} disabled={q === 0} aria-label={`פחות ${itemName(it)}`}>−</button>
                <output aria-live="polite">{q}</output>
                <button type="button" className="secondary" onClick={() => setQty(it.id, q + 1)} disabled={total >= draft.size} aria-label={`עוד ${itemName(it)}`}>+</button>
              </div>
            </div>
          )
        })}
        {fieldError('items')}
      </fieldset>
      {items.some(it => (draft.qty[it.id] ?? 0) > it.available_quantity) && (
        <p className="warn-box" role="note">חסר מלאי לחלק מהקינוחים. לא יהיה אפשר להזמין את המארז עד שתעדכני מלאי.</p>
      )}

      <label htmlFor="box-price">מחיר המארז (₪) *</label>
      <input id="box-price" type="number" inputMode="decimal" min={0} max={LIMITS.boxPrice} step="any" value={draft.price} {...aria('price')}
        className={needPriceCheck ? 'attention' : undefined}
        onChange={e => setDraft({ ...draft, price: e.target.value })} />
      {fieldError('price')}
      {needPriceCheck && (<>
        <label className="check">
          <input type="checkbox" checked={draft.priceChecked} aria-invalid={errors.priceChecked ? true : undefined} aria-describedby={errors.priceChecked ? 'box-priceChecked-err' : undefined} onChange={e => setDraft({ ...draft, priceChecked: e.target.checked })} />
          המחיר מתאים להרכב החדש
        </label>
        {/* מופיעה מיד עם השינוי בהרכב, כי היא מסבירה למה נוסף הסימון */}
        {fieldError('priceChecked', errors.priceChecked)}
      </>)}
      <label className="check">
        <input type="checkbox" checked={draft.listed} onChange={e => setDraft({ ...draft, listed: e.target.checked })} />
        מוצג ללקוחות
      </label>

      <div className="actions">
        <button type="submit" disabled={saving}>{saving ? 'שומרת…' : draft.id ? 'שמירת המארז' : 'הוספת המארז'}</button>
        <button type="button" className="secondary" onClick={() => { setDraft(null); setSaveError(null) }} disabled={saving}>ביטול</button>
      </div>
      <p className="save-status" role="status">{saveError && <span className="field-error">לא נשמר: {saveError}</span>}</p>
    </form>
  )

  return (
    <section className="card boxes" aria-labelledby="boxes-title">
      <h2 id="boxes-title">מארזים מוכנים</h2>
      <p className="small">מארז בהרכב קבוע ובמחיר משלו. המחיר נקבע ידנית ולא מחושב מהקינוחים. מארזים לא נמחקים, רק מוסתרים.</p>
      {loading && <p role="status">טוענת את המארזים…</p>}
      {loadError && <div role="alert"><p className="field-error">{loadError}</p><button onClick={() => void load()}>לנסות שוב</button></div>}
      {notice && <p className="notice-ok" role="status">{notice}</p>}

      {draft && !draft.id && editor}

      <ul className="box-list">
        {boxes.map(b => (
          <li key={b.id} className={b.is_listed ? '' : 'muted'}>
            {draft?.id === b.id ? editor : (
              <>
                <div className="box-head">
                  <strong>{b.name}</strong>
                  <span className="pill">{b.size} יחידות</span>
                  <span className={`pill${b.is_listed ? '' : ' sold'}`}>{b.is_listed ? 'מוצג' : 'מוסתר'}</span>
                  <strong className="box-price">{money(b.box_price)}</strong>
                </div>
                {b.items.some(i => (byId.get(i.collection_item_id)?.available_quantity ?? 0) < i.quantity) && (
                  <p className="small warn">חסר מלאי: לא יהיה אפשר להזמין עד שתעדכני מלאי.</p>
                )}
                <p className="small">
                  {b.items.map(i => `${i.quantity} ${itemName(byId.get(i.collection_item_id))}`).join(' · ')}
                  {b.active_orders > 0 && ` · הזמנות: ${b.active_orders}`}
                </p>
                {!draft && (imagesError
                  ? <div role="alert"><p className="field-error">{imagesError}</p><button className="secondary" onClick={() => void load()}>לנסות שוב</button></div>
                  : <ImageField parent="ready_boxes" parentId={b.id} name={b.name} images={images[b.id] ?? []}
                      onChange={list => setImages(x => ({ ...x, [b.id]: list }))} />)}
                <div className="actions">
                  <button className="secondary" onClick={() => openDraft(b)} disabled={!!draft} aria-label={`עריכת המארז ${b.name}`}>עריכה</button>
                  <button className="secondary" onClick={() => void toggle(b)} disabled={toggling === b.id || !!draft} aria-label={toggling === b.id ? undefined : `${b.is_listed ? 'הסתרה מלקוחות' : 'הצגה ללקוחות'}: ${b.name}`}>
                    {toggling === b.id ? 'שומרת…' : b.is_listed ? 'הסתרה מלקוחות' : 'הצגה ללקוחות'}
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>

      {!draft && !loading && !loadError && (
        <button onClick={() => openDraft(null)}>+ מארז חדש</button>
      )}
    </section>
  )
}
