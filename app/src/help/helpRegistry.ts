// הרשימה: כתובת של מסך → נושא העזרה שלו. כמו אצל רות (contextual-help-panel, Part 2),
// אותם טיפוסים ואותם שמות שדות. ההבדל היחיד: המפתחות מסוג HelpKey ולא string,
// כדי שטעות כתיב במפתח תעצור את הבנייה.

import type { HelpKey } from './help-texts'

export type HelpSection = { headingKey: HelpKey; bodyKey: HelpKey }
export type HelpTopic = { titleKey: HelpKey; sections: HelpSection[] }

// שורה לכל מסך, לפי הכתובות ב־App.tsx, בלי ה־#. מסך חדש מקבל כאן שורה כשבונים אותו.
// בכוונה בלי: כניסה, כרטיס ברכה (נפתח מקישור) והצהרת נגישות.
export const helpRegistry: Record<string, HelpTopic> = {
  '/': {
    titleKey: 'help.home.title',
    sections: [
      { headingKey: 'help.home.s1.h', bodyKey: 'help.home.s1.b' },
      { headingKey: 'help.home.s2.h', bodyKey: 'help.home.s2.b' },
      { headingKey: 'help.home.s3.h', bodyKey: 'help.home.s3.b' },
    ],
  },
  '/build': {
    titleKey: 'help.build.title',
    sections: [
      { headingKey: 'help.build.s1.h', bodyKey: 'help.build.s1.b' },
      { headingKey: 'help.build.s2.h', bodyKey: 'help.build.s2.b' },
      { headingKey: 'help.build.s3.h', bodyKey: 'help.build.s3.b' },
      { headingKey: 'help.build.s4.h', bodyKey: 'help.build.s4.b' },
    ],
  },
  '/checkout': {
    titleKey: 'help.checkout.title',
    sections: [
      { headingKey: 'help.checkout.s1.h', bodyKey: 'help.checkout.s1.b' },
      { headingKey: 'help.checkout.s2.h', bodyKey: 'help.checkout.s2.b' },
      { headingKey: 'help.checkout.s3.h', bodyKey: 'help.checkout.s3.b' },
      { headingKey: 'help.checkout.s4.h', bodyKey: 'help.checkout.s4.b' },
    ],
  },
  '/order-confirmed': {
    titleKey: 'help.confirmed.title',
    sections: [
      { headingKey: 'help.confirmed.s1.h', bodyKey: 'help.confirmed.s1.b' },
      { headingKey: 'help.confirmed.s2.h', bodyKey: 'help.confirmed.s2.b' },
    ],
  },
  '/my-orders': {
    titleKey: 'help.myOrders.title',
    sections: [
      { headingKey: 'help.myOrders.s1.h', bodyKey: 'help.myOrders.s1.b' },
      { headingKey: 'help.myOrders.s2.h', bodyKey: 'help.myOrders.s2.b' },
      { headingKey: 'help.myOrders.s3.h', bodyKey: 'help.myOrders.s3.b' },
    ],
  },
  '/admin/catalog': {
    titleKey: 'help.catalog.title',
    sections: [
      { headingKey: 'help.catalog.s1.h', bodyKey: 'help.catalog.s1.b' },
      { headingKey: 'help.catalog.s2.h', bodyKey: 'help.catalog.s2.b' },
      { headingKey: 'help.catalog.s3.h', bodyKey: 'help.catalog.s3.b' },
      { headingKey: 'help.catalog.s4.h', bodyKey: 'help.catalog.s4.b' },
    ],
  },
  '/admin/orders': {
    titleKey: 'help.orders.title',
    sections: [
      { headingKey: 'help.orders.s1.h', bodyKey: 'help.orders.s1.b' },
      { headingKey: 'help.orders.s2.h', bodyKey: 'help.orders.s2.b' },
      { headingKey: 'help.orders.s3.h', bodyKey: 'help.orders.s3.b' },
      { headingKey: 'help.orders.s4.h', bodyKey: 'help.orders.s4.b' },
    ],
  },
  '/admin/work': {
    titleKey: 'help.work.title',
    sections: [
      { headingKey: 'help.work.s1.h', bodyKey: 'help.work.s1.b' },
      { headingKey: 'help.work.s2.h', bodyKey: 'help.work.s2.b' },
      { headingKey: 'help.work.s3.h', bodyKey: 'help.work.s3.b' },
      { headingKey: 'help.work.s4.h', bodyKey: 'help.work.s4.b' },
    ],
  },
  '/admin/users': {
    titleKey: 'help.users.title',
    sections: [
      { headingKey: 'help.users.s1.h', bodyKey: 'help.users.s1.b' },
      { headingKey: 'help.users.s2.h', bodyKey: 'help.users.s2.b' },
      { headingKey: 'help.users.s3.h', bodyKey: 'help.users.s3.b' },
      { headingKey: 'help.users.s4.h', bodyKey: 'help.users.s4.b' },
    ],
  },
  '/admin/logs': {
    titleKey: 'help.logs.title',
    sections: [
      { headingKey: 'help.logs.s1.h', bodyKey: 'help.logs.s1.b' },
      { headingKey: 'help.logs.s2.h', bodyKey: 'help.logs.s2.b' },
    ],
  },
  '/admin/errors': {
    titleKey: 'help.errors.title',
    sections: [
      { headingKey: 'help.errors.s1.h', bodyKey: 'help.errors.s1.b' },
      { headingKey: 'help.errors.s2.h', bodyKey: 'help.errors.s2.b' },
    ],
  },
}

/**
 * הנושא של הכתובת, כמו אצל רות: קודם התאמה מדויקת, ואחר כך הקידומת הארוכה ביותר.
 * קידומת נבדקת עד סוף מקטע: '/admin' תופס את '/admin/logs', ולא את '/administrator'.
 * '/' לא משמש כקידומת, אחרת הוא היה תופס כל כתובת, וכפתור העזרה לא היה נעלם אף פעם.
 */
export function findHelpTopic(path: string): HelpTopic | null {
  const clean = path.replace(/\/+$/, '') || '/'
  const exact = helpRegistry[clean]
  if (exact) return exact

  let best: string | null = null
  for (const key of Object.keys(helpRegistry)) {
    if (key === '/') continue
    const prefix = key.endsWith('/') ? key : `${key}/`
    if (clean.startsWith(prefix) && (best === null || key.length > best.length)) best = key
  }
  return best === null ? null : helpRegistry[best]
}
