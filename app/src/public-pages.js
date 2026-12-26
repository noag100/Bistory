import { jsx as _jsx } from "react/jsx-runtime";
import AboutPage from './pages/AboutPage';
import PrivacyPage from './pages/PrivacyPage';
import TermsPage from './pages/TermsPage';
import ServicePage from './pages/ServicePage';
import FaqPage from './pages/FaqPage';
import { FAQ_DESCRIPTION, FAQ_TITLE, SERVICE_PAGES } from './content/search-pages';
// הדפים הציבוריים (הסקיל seo). מהרשימה הזו נבנים הכתובות ב־App.tsx, השם בלשונית והתיאור לגוגל,
// וגם קובץ HTML מוכן לכל דף, בזמן הבנייה (scripts/prerender.mjs).
// דף ציבורי חדש נכנס לכאן, ולא ישר ל־App.tsx. מסך פנימי לא נכנס לכאן אף פעם.
// הדפים עצמם לא מייבאים מהקובץ הזה.
// הכתובת הקצרה של המערכת בייצור, בלי / בסוף.
export const SITE_URL = 'https://bistory-red.vercel.app';
// השם והתיאור שב־app/index.html, מילה במילה (מהסקיל about-page). הם גם של כל מסך פנימי.
// הבנייה עוצרת אם הם שונים מ־app/index.html.
export const SITE_META = {
    title: 'BISTORY — כל ביס אגדה',
    description: 'מערכת להזמנת מארזי קינוחים אישיים: מרכיבים מארז ומזמינים.',
};
export const PUBLIC_PAGES = [
    { path: '/about', ...SITE_META, element: _jsx(AboutPage, {}) },
    {
        path: '/privacy',
        title: 'מדיניות פרטיות | BISTORY — כל ביס אגדה',
        description: 'איזה מידע נשמר על לקוחות שמזמינות, למה, באילו שירותים הוא עובר, ואיך מבקשים לראות, לתקן או למחוק אותו.',
        element: _jsx(PrivacyPage, {}),
    },
    {
        path: '/terms',
        title: 'תנאי שימוש | BISTORY — כל ביס אגדה',
        description: 'איך מזמינים מארז קינוחים לאיסוף עצמי, תשלום במזומן מחוץ לאתר, ביטולים והחזרים.',
        element: _jsx(TermsPage, {}),
    },
    // הדפים שעוזרים לחיפוש (שלב ה): דף לכל שירות מ־src/content/search-pages.ts, ודף השאלות.
    ...SERVICE_PAGES.map((page) => ({
        path: `/services/${page.slug}`,
        title: page.title,
        description: page.description,
        element: _jsx(ServicePage, { page: page }),
    })),
    { path: '/faq', title: FAQ_TITLE, description: FAQ_DESCRIPTION, element: _jsx(FaqPage, {}) },
];
// הדף הציבורי של הכתובת, או undefined במסך פנימי. גם באותיות גדולות, וגם עם / בסוף.
export function findPublicPage(pathname) {
    const path = pathname.toLowerCase().replace(/\/+$/, '') || '/';
    return PUBLIC_PAGES.find((page) => page.path === path);
}
