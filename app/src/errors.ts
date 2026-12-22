// הודעת שגיאה ברורה בעברית במקום טקסט טכני באנגלית.
// הודעות מהמסד כבר כתובות בעברית, ולכן הן מוצגות כמו שהן.
export function friendlyError(message?: string | null): string {
  const m = (message ?? '').trim()
  if (/jwt|token is expired|invalid claim/i.test(m)) {
    return 'החיבור לחשבון פג. רענני את הדף (F5) ונסי שוב.'
  }
  if (/failed to fetch|networkerror|load failed|network request failed|fetch/i.test(m)) {
    return 'אין חיבור כרגע. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.'
  }
  if (/[\u0590-\u05FF]/.test(m)) return m
  return 'משהו השתבש. כדאי לנסות שוב בעוד רגע.'
}
