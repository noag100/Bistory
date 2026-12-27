// הכתובת הנוכחית → נושא העזרה, או null כשאין למסך עזרה (הסקיל help-panel).
// הניווט במערכת לפי #/... (ראו App.tsx), ולכן קוראים את הכתובת מה־hash.

import { useSyncExternalStore } from 'react'
import { findHelpTopic, type HelpTopic } from './helpRegistry'

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
const currentPath = () => window.location.hash.replace(/^#/, '') || '/'

export function useRouteHelp(): HelpTopic | null {
  return findHelpTopic(useSyncExternalStore(subscribe, currentPath, () => '/'))
}
