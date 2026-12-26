import { describe, expect, it } from 'vitest'
import { isValid, validateCheckout } from './validation'

// בדיקות לפעולה המרכזית: הזמנת מארז קינוחים (הטופס "ברכה וסיום").
// בודקות את הכללים עצמם, בלי המסד ובלי כניסה. הרצה: npm test
// שינית כלל או הודעה ב־validation.ts? מעדכנים גם כאן (וגם במסד).

const order = {
  withCard: false, template: null, recipient: '', sender: '', message: '',
  name: 'נועה לדוגמה', phone: '050-1234567', slotId: 1,
}
const card = { withCard: true, template: 'flowers', recipient: 'דנה', sender: 'נועה', message: 'מזל טוב!' }

describe('הזמנת מארז: קלט תקין עובר', () => {
  it('הזמנה בלי כרטיס ברכה', () => {
    const errors = validateCheckout(order)
    expect(errors).toEqual({})
    expect(isValid(errors)).toBe(true)
  })

  it('הזמנה עם כרטיס ברכה', () => {
    expect(validateCheckout({ ...order, ...card })).toEqual({})
  })

  it.each(['0501234567', '050 123 4567', '+972-50-1234567', '03-1234567'])('טלפון תקין: %s', phone => {
    expect(validateCheckout({ ...order, phone })).toEqual({})
  })
})

// כל בדיקה משווה את כל התשובה: ההודעה המדויקת, ורק בשדה השגוי
describe('הזמנת מארז: קלט שגוי נעצר עם ההודעה הנכונה', () => {
  it.each(['', '12345', '150-1234567', '050-12345678', 'טלפון'])('טלפון שגוי: "%s"', phone => {
    const errors = validateCheckout({ ...order, phone })
    expect(errors).toEqual({ phone: 'מספר הטלפון לא נראה תקין. למשל: 050-1234567' })
    expect(isValid(errors)).toBe(false)
  })

  it.each([['ריק', ''], ['רק רווחים', '   '], ['תו אחד', 'נ'], ['61 תווים', 'נ'.repeat(61)]])('שם לאיסוף: %s', (_, name) => {
    expect(validateCheckout({ ...order, name })).toEqual({ name: 'כתבי שם לאיסוף (2 עד 60 תווים).' })
  })

  it('לא נבחר מועד איסוף', () => {
    expect(validateCheckout({ ...order, slotId: null })).toEqual({ slot: 'בחרי מועד איסוף.' })
  })

  it('כרטיס ברכה בלי תבנית', () => {
    expect(validateCheckout({ ...order, ...card, template: null })).toEqual({ template: 'בחרי תבנית לכרטיס.' })
  })

  it('ברכה של 301 תווים', () => {
    expect(validateCheckout({ ...order, ...card, message: 'א'.repeat(301) })).toEqual({ message: 'הברכה ארוכה מדי (עד 300 תווים).' })
  })
})
