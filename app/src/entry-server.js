import { Fragment as _Fragment, jsx as _jsx } from "react/jsx-runtime";
import { prerenderToNodeStream } from 'react-dom/static';
import { PUBLIC_PAGES } from './public-pages';
// הבנייה מראש (הסקיל seo): רק הדפים הציבוריים, בלי שום מסך פנימי ובלי הנתונים של המערכת.
// scripts/prerender.mjs קורא לקובץ הזה בזמן הבנייה, ולא בדפדפן. אין נתב במערכת, ולכן בלי StaticRouter.
export { PUBLIC_PAGES, SITE_META, SITE_URL } from './public-pages';
export function render(path, onError) {
    const page = PUBLIC_PAGES.find((p) => p.path === path);
    return prerenderToNodeStream(_jsx(_Fragment, { children: page?.element }), { onError });
}
