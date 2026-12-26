// תמונות של קינוחים ושל מארזים מוכנים, ב־Supabase Storage (הסקיל file-storage, דרך א).
// ה־Bucket ציבורי לקריאה: התמונות מיועדות לכל המבקרות. מעלה ומוחקת רק הקונדיטורית, לפי הכללים במסד וב־Bucket.
//
//   העלאה  = הקטנה בדפדפן, הקובץ ל־Bucket, ואז השורה. השורה נכשלה? הקובץ נמחק.
//   מחיקה  = קודם הקובץ, ואז השורה. כך לא נשאר ב־Bucket קובץ שאף שורה לא מצביעה עליו.
//
// למה מקטינים: כדי שהדף ייטען מהר והתעבורה תישאר בתוכנית החינמית, וכדי שפרטים שהטלפון
// מצרף לצילום (למשל המיקום) לא יעלו לאתר.
//
// כל כישלון נזרק כ־FileError: הודעה בעברית למסך, ובתוך detail מה שהמסד או ה־Bucket ענו, ליומן השגיאות.
import { supabase } from './supabase'

const BUCKET = 'catalog-images'
const OUT_TYPE = 'image/jpeg' // כמו allowed_mime_types של ה־Bucket
const MAX_OUT_BYTES = 2 * 1024 * 1024 // כמו file_size_limit של ה־Bucket
const MAX_SIDE = 1200
const MAX_IN_MB = 15
const IN_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const ACCEPT = IN_TYPES.join(',')

const PARENTS = {
  desserts: { table: 'desserts_files', column: 'dessert_id' },
  ready_boxes: { table: 'ready_boxes_files', column: 'ready_box_id' },
} as const
export type ImageParent = keyof typeof PARENTS
export const imageTable = (parent: ImageParent) => PARENTS[parent].table

export type StoredImage = { id: string; storage_key: string; original_name: string; byte_size: number; created_at: string }
const COLUMNS = 'id, storage_key, original_name, byte_size, created_at'

export class FileError extends Error {
  readonly detail?: unknown
  constructor(message: string, detail?: unknown) {
    super(message)
    this.name = 'FileError'
    this.detail = detail
  }
}

function messageFor(error: { message?: string; statusCode?: string | number; code?: string } | null): string {
  const text = `${error?.message ?? ''} ${error?.statusCode ?? ''} ${error?.code ?? ''}`
  if (/files_storage_limit_reached/.test(text)) return 'שטח התמונות הגיע לגבול שנקבע. צריך למחוק תמונות לפני שמעלים עוד.'
  if (/row-level security|42501|403|Unauthorized/i.test(text)) return 'אין לך הרשאה לפעולה הזו.'
  if (/mime|415|not supported/i.test(text)) return 'סוג הקובץ לא נתמך.'
  if (/size|413|too large/i.test(text)) return 'הקובץ גדול מדי.'
  if (/failed to fetch|network/i.test(text)) return 'אין חיבור כרגע. נסי שוב בעוד רגע.'
  return 'הפעולה לא הצליחה. נסי שוב בעוד רגע.'
}

const client = () => {
  if (!supabase) throw new FileError('אין חיבור למסד.')
  return supabase
}

/** הכתובת הקבועה של תמונה, לפי המפתח שבטבלה. */
export function imageUrl(key: string | null | undefined): string | null {
  return key && supabase ? supabase.storage.from(BUCKET).getPublicUrl(key).data.publicUrl : null
}

/** בדיקה לפני ההעלאה, כדי להסביר במסך. */
export function checkImage(file: { type: string; size: number }): string | null {
  if (!IN_TYPES.includes(file.type)) return 'סוג הקובץ לא נתמך. אפשר להעלות תמונה מסוג JPG, PNG או WEBP.'
  if (file.size === 0) return 'הקובץ ריק.'
  if (file.size > MAX_IN_MB * 1024 * 1024) return `הקובץ גדול מדי. הגודל המרבי הוא ${MAX_IN_MB}MB.`
  return null
}

async function shrink(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new FileError('לא הצלחנו לקרוא את התמונה. נסי קובץ אחר.')
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new FileError(messageFor(null), 'no 2d context')
  ctx.fillStyle = '#fff' // ל־JPG אין שקיפות
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, OUT_TYPE, 0.82))
  if (!blob) throw new FileError(messageFor(null), 'canvas.toBlob returned null')
  if (blob.size > MAX_OUT_BYTES) throw new FileError('הקובץ גדול מדי.')
  return blob
}

/** התמונות של כמה קינוחים או מארזים, החדשה קודם. */
export async function listImages(parent: ImageParent, ids: number[]): Promise<Record<number, StoredImage[]>> {
  if (ids.length === 0) return {}
  const { table, column } = PARENTS[parent]
  const { data, error } = await client().from(table).select(`${COLUMNS}, ${column}`).in(column, ids).order('created_at', { ascending: false })
  if (error) throw new FileError(messageFor(error), error)
  const out: Record<number, StoredImage[]> = {}
  for (const row of (data ?? []) as unknown as (StoredImage & Record<string, unknown>)[]) (out[Number(row[column])] ??= []).push(row)
  return out
}

export async function uploadImage(parent: ImageParent, parentId: number, file: File): Promise<StoredImage> {
  const problem = checkImage(file)
  if (problem) throw new FileError(problem)
  const db = client()
  const { table, column } = PARENTS[parent]
  const blob = await shrink(file)
  const id = crypto.randomUUID()
  // בלי השם המקורי: Supabase Storage לא מקבל עברית במפתח, והשם נשמר בשורה.
  const key = `${parent}/${parentId}/${id}.jpg`
  const up = await db.storage.from(BUCKET).upload(key, blob, { contentType: OUT_TYPE, upsert: false, cacheControl: '3600' })
  if (up.error) throw new FileError(messageFor(up.error), up.error)
  const { data, error } = await db.from(table)
    .insert({ id, [column]: parentId, storage_key: key, original_name: file.name.trim().slice(0, 255) || 'image.jpg', mime_type: OUT_TYPE, byte_size: blob.size })
    .select(COLUMNS).single()
  if (error || !data) {
    await db.storage.from(BUCKET).remove([key])
    throw new FileError(messageFor(error), error ?? 'no row returned')
  }
  return data as StoredImage
}

export async function deleteImage(parent: ImageParent, image: StoredImage): Promise<void> {
  const db = client()
  const removed = await db.storage.from(BUCKET).remove([image.storage_key])
  if (removed.error) throw new FileError(messageFor(removed.error), removed.error)
  // רשימה ריקה: אין הרשאה, או שהקובץ כבר נמחק בניסיון קודם. בשני המקרים הכלל על השורה קובע.
  const { data, error } = await db.from(imageTable(parent)).delete().eq('id', image.id).select('id')
  if (error) throw new FileError(messageFor(error), error)
  if (!data || data.length === 0) throw new FileError('התמונה לא נמחקה. רענני את המסך ונסי שוב.', 'row delete returned no rows')
}
