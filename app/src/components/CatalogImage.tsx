import { useState } from 'react'
import { imageUrl } from '../files'

/** תמונה של קינוח או מארז ללקוחות. אין תמונה, או שהיא לא נטענה (למשל בגלישה מסוננת)? הכרטיס נשאר בלי תמונה. */
export default function CatalogImage({ path, name }: { path: string | null; name: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  const url = imageUrl(path)
  if (!url || failed === url) return null
  return <img src={url} alt={name} className="catalog-img" loading="lazy" decoding="async" onError={() => setFailed(url)} />
}
