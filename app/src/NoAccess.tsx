import { BareHeader, Footer } from './CustomerHeader'
import { signOut, userName, useSession } from './useSession'

// מי שהורדה לה הגישה במסך "משתמשות". בלי תפריט ובלי שום מסך פנימי, גם בכתובת ישירה. המסד חוסם את המידע בכל מקרה.
// נשארים רק תפריט הנגישות, והקישורים לפרטיות, לתנאי השימוש ולהצהרת הנגישות.
export default function NoAccess() {
  const { session } = useSession()
  return (
    <>
      <BareHeader />
      <main id="main-content" tabIndex={-1} className="soon">
        <h1>אין לך גישה למערכת הזו</h1>
        <p>
          נכנסת עם <bdi>{session ? session.user.email ?? userName(session) : ''}</bdi>.
          הגישה של החשבון הזה הורדה. אם זו טעות, פני לקונדיטורית.
        </p>
        <p className="soon-actions">
          <button type="button" className="btn" onClick={signOut}>יציאה, וכניסה עם חשבון אחר</button>
        </p>
      </main>
      <Footer bare />
    </>
  )
}
