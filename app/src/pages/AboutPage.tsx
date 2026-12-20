import AccessibilityMenu from '../components/AccessibilityMenu'
import { SERVICE_PAGES } from '../content/search-pages'

// דף אודות ציבורי בכתובת /about: של מי המערכת ואיך יוצרים קשר.
// נפתח ישר מהכתובת, בלי כניסה ובלי התפריטים של המערכת. לא מקושר מהמסכים. בתחתית: קישורים לדפים המשפטיים ולהצהרת הנגישות.
const SITE = 'https://bistory-red.vercel.app'
const NAME = 'BISTORY — כל ביס אגדה'
const COMPANY = 'BISTORY'
const DESCRIPTION = 'מערכת להזמנת מארזי קינוחים אישיים: מרכיבים מארז ומזמינים.'
const EMAIL = 'noa94744@gmail.com'

// נתונים מובנים לגוגל: פרטי העסק בצורה מסודרת
const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: COMPANY,
  url: SITE,
  logo: `${SITE}/logo.png`,
  description: DESCRIPTION,
  contactPoint: { '@type': 'ContactPoint', email: EMAIL, contactType: 'customer service' },
}

export default function AboutPage() {
  return (
    <div className="about-page">
      <div className="about-tools"><AccessibilityMenu /></div>
      <main id="main-content" tabIndex={-1} className="about">
        <img src="/logo.png" alt="הלוגו של BISTORY — כל ביס אגדה" className="about-logo" />
        <h1>{NAME}</h1>
        <p className="about-lead">{DESCRIPTION}</p>

        <p>
          <bdi dir="ltr">{COMPANY}</bdi> הוא מותג למארזי קינוחים אישיים, עם כרטיס ברכה דיגיטלי ואפשרות לטעימה סודית.
        </p>

        <h2>מה אפשר להזמין</h2>
        <ul className="about-services">
          {SERVICE_PAGES.map((p) => (
            <li key={p.slug}><a href={`/services/${p.slug}`}>{p.name}</a></li>
          ))}
          <li><a href="/faq">שאלות נפוצות</a></li>
        </ul>

        <h2>יצירת קשר</h2>
        <p>
          <a href={`mailto:${EMAIL}`}><bdi dir="ltr">{EMAIL}</bdi></a>
        </p>

        <p className="about-links">
          <a href="/privacy">מדיניות פרטיות</a>
          <span aria-hidden="true"> · </span>
          <a href="/terms">תנאי שימוש</a>
          <span aria-hidden="true"> · </span>
          <a href="/#/accessibility">הצהרת נגישות</a>
        </p>
        <p className="about-copy">© 2026 <bdi dir="ltr">{COMPANY}</bdi></p>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  )
}
