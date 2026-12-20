// הבנייה מראש של הדפים הציבוריים (הסקיל seo). רץ בסוף npm run build, אחרי שתי הבניות של Vite.
// לכל דף ב־src/public-pages.tsx נכתב קובץ dist/<הכתובת>/index.html: הקובץ dist/index.html, עם הדף עצמו
// בתוך #root, ועם השם, התיאור ו־canonical של הדף. מסך פנימי לא מקבל קובץ, וממשיך לקבל את dist/index.html.
// בלי cleanUrls ב־vercel.json: איתו הכלל ששולח כל כתובת ל־index.html מפסיק לעבוד.
// כל בעיה עוצרת את הבנייה. ב־Vercel הגרסה החדשה אז לא עולה, והגרסה הקודמת נשארת בייצור.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { text } from 'node:stream/consumers'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const ssr = path.join(root, 'dist-ssr')

const ROOT_DIV = '<div id="root"></div>'
const TITLE = /<title>([\s\S]*?)<\/title>/g
const DESCRIPTION = /<meta\s[^>]*name=["']description["'][^>]*>/gi

const escapeHtml = (value) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const unescapeHtml = (value) =>
  value.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const count = (html, pattern) => (html.match(pattern) ?? []).length
const contentOf = (tag) => (tag.match(/content=(?:"([^"]*)"|'([^']*)')/) ?? [])[1] ?? ''

class PrerenderError extends Error {}
const fail = (message) => {
  throw new PrerenderError(message)
}

async function main() {
  const template = await readFile(path.join(dist, 'index.html'), 'utf8')

  // הקובץ שממנו בונים: #root ריק אחד, כותרת אחת ותיאור אחד, ובלי תגית שהייתה חלה על כל הכתובות.
  if (template.split(ROOT_DIV).length !== 2) fail(`dist/index.html must contain exactly one ${ROOT_DIV}`)
  if (count(template, TITLE) !== 1) fail('dist/index.html must contain exactly one <title>')
  if (count(template, DESCRIPTION) !== 1) fail('dist/index.html must contain exactly one meta description')
  if (/rel=["']canonical["']/i.test(template)) fail('app/index.html has a canonical tag, which applies to every address: remove it')
  if (/<meta[^>]*name=["'](?:robots|googlebot)["'][^>]*noindex/i.test(template)) fail('app/index.html has a noindex meta tag: remove it')

  let server
  try {
    server = await import(pathToFileURL(path.join(ssr, 'entry-server.js')).href)
  } catch (error) {
    fail(
      'loading the public pages crashed. A file that a public page imports touches window, document or ' +
        `localStorage, or reads a missing setting, as soon as it loads:\n${error?.stack ?? error}`,
    )
  }
  const { render, PUBLIC_PAGES, SITE_META, SITE_URL } = server

  // SITE_META זהה ל־app/index.html, כי הוא חוזר בכל מסך פנימי.
  const indexTitle = unescapeHtml(template.match(/<title>([\s\S]*?)<\/title>/)[1].trim())
  const indexDescription = unescapeHtml(contentOf(template.match(DESCRIPTION)[0]))
  if (indexTitle !== SITE_META.title) fail(`SITE_META.title is not the <title> of app/index.html ("${indexTitle}")`)
  if (indexDescription !== SITE_META.description) fail('SITE_META.description is not the meta description of app/index.html')

  // SITE_URL: הכתובת הקצרה, כמו ב־og:url שכתב הסקיל about-page.
  if (!/^https:\/\/[a-z0-9.-]+$/.test(SITE_URL) || SITE_URL.includes('localhost')) {
    fail(`SITE_URL must be the short production address, with https:// and without / at the end ("${SITE_URL}")`)
  }
  const ogUrl = template.match(/<meta\s[^>]*property=["']og:url["'][^>]*>/i)
  if (ogUrl && !contentOf(ogUrl[0]).startsWith(`${SITE_URL}/`)) {
    fail(`SITE_URL (${SITE_URL}) is not the address in og:url in app/index.html (${contentOf(ogUrl[0])})`)
  }

  // לכל דף כתובת, כותרת ותיאור משלו.
  for (const key of ['path', 'title', 'description']) {
    const values = PUBLIC_PAGES.map((page) => page[key])
    const twice = values.find((value, i) => values.indexOf(value) !== i)
    if (twice) fail(`two public pages have the same ${key}: "${twice}"`)
  }

  for (const page of PUBLIC_PAGES) {
    if (!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(page.path)) {
      fail(`${page.path}: a public path is lowercase a-z, digits and hyphens, without / at the end`)
    }

    const errors = []
    let body
    try {
      const { prelude } = await render(page.path, (error) => {
        errors.push(error)
      })
      body = await text(prelude)
    } catch (error) {
      errors.unshift(error)
    }
    if (errors.length) fail(`${page.path} crashed while rendering:\n${errors[0]?.stack ?? errors[0]}`)
    if (!body.trim()) fail(`${page.path} rendered empty: is it in PUBLIC_PAGES with the same path?`)

    // פונקציות ולא מחרוזות, כדי ש־$ בטקסט של הדף לא ייקרא כסימן מיוחד.
    const html = template
      .replace(ROOT_DIV, () => `<div id="root">${body}</div>`)
      .replace(TITLE, () => `<title>${escapeHtml(page.title)}</title>`)
      .replace(DESCRIPTION, () => `<meta name="description" content="${escapeHtml(page.description)}" />`)
      .replace('</head>', () => `  <link rel="canonical" href="${SITE_URL}${page.path}" />\n  </head>`)

    const file = path.join(dist, ...page.path.split('/').filter(Boolean), 'index.html')
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, html, 'utf8')
  }

  return PUBLIC_PAGES.map((page) => page.path)
}

// יציאה מפורשת: טיימר שקובץ כלשהו הפעיל כשנטען לא יעצור את הבנייה.
main()
  .then(async (paths) => {
    await rm(ssr, { recursive: true, force: true })
    process.stdout.write(`prerendered ${paths.length} public pages: ${paths.join(', ')}\n`)
    process.exit(0)
  })
  .catch(async (error) => {
    await rm(ssr, { recursive: true, force: true })
    process.stderr.write(`\nprerender failed: ${error instanceof PrerenderError ? error.message : error?.stack ?? error}\n\n`)
    process.exit(1)
  })
