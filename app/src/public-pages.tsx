import type { ReactNode } from 'react'
import AboutPage from './pages/AboutPage'
import PrivacyPage from './pages/PrivacyPage'
import TermsPage from './pages/TermsPage'
import ServicePage from './pages/ServicePage'
import FaqPage from './pages/FaqPage'
import { FAQ_DESCRIPTION, FAQ_TITLE, SERVICE_PAGES } from './content/search-pages'

// הדפים הציבוריים (הסקיל seo). מהרשימה הזו נבנים הכתובות ב־App.tsx, השם בלשונית והתיאור לגוגל,
// וגם קובץ HTML מוכן לכל דף, בזמן הבנייה (scripts/prerender.mjs).
// דף ציבורי חדש נכנס לכאן, ולא ישר ל־App.tsx. מסך פנימי לא נכנס לכאן אף פעם.
// הדפים עצמם לא מייבאים מהקובץ הזה.

// הכתובת הקצרה של המערכת בייצור, בלי / בסוף.
export const SITE_URL = 'https://bistory-red.vercel.app'

// השם והתיאור שב־app/index.html, מילה במילה (מהסקיל about-page). הם גם של כל מסך פנימי.
// הבנייה עוצרת אם הם שונים מ־app/index.html.
export const SITE_META = {
  title: 'BISTORY — כל ביס אגדה',
  description: 'מערכת להזמנת מארזי קינוחים אישיים: מרכיבים מארז ומזמינים.',
}

export type PublicPage = {
  path: string // הכתובת, כמו במפת האתר: אותיות a עד z, ספרות ומקפים, בלי / בסוף
  title: string // השם בלשונית
  description: string // התיאור לגוגל: משפט אחד, מתוך הדף
  element: ReactNode // הדף עצמו
}

export const PUBLIC_PAGES: PublicPage[] = [
  { path: '/about', ...SITE_META, element: <AboutPage /> },
  {
    path: '/privacy',
    title: 'מדיניות פרטיות | BISTORY — כל ביס אגדה',
    description: 'איזה מידע נשמר על לקוחות שמזמינות, למה, באילו שירותים הוא עובר, ואיך מבקשים לראות, לתקן או למחוק אותו.',
    element: <PrivacyPage />,
  },
  {
    path: '/terms',
    title: 'תנאי שימוש | BISTORY — כל ביס אגדה',
    description: 'איך מזמינים מארז קינוחים לאיסוף עצמי, תשלום במזומן מחוץ לאתר, ביטולים והחזרים.',
    element: <TermsPage />,
  },
  // הדפים שעוזרים לחיפוש (שלב ה): דף לכל שירות מ־src/content/search-pages.ts, ודף השאלות.
  ...SERVICE_PAGES.map((page) => ({
    path: `/services/${page.slug}`,
    title: page.title,
    description: page.description,
    element: <ServicePage page={page} />,
  })),
  { path: '/faq', title: FAQ_TITLE, description: FAQ_DESCRIPTION, element: <FaqPage /> },
]

// הדף הציבורי של הכתובת, או undefined במסך פנימי. גם באותיות גדולות, וגם עם / בסוף.
export function findPublicPage(pathname: string): PublicPage | undefined {
  const path = pathname.toLowerCase().replace(/\/+$/, '') || '/'
  return PUBLIC_PAGES.find((page) => page.path === path)
}
