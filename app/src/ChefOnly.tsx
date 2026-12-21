import { CustomerHeader, Footer } from './CustomerHeader'
import { signOut, userName, useSession } from './useSession'

// מסך למי שנכנסה, אבל אינה הקונדיטורית, ופתחה מסך ניהול (גם בכתובת ישירה). המסד חוסם את המידע בכל מקרה.
export default function ChefOnly() {
  const { session } = useSession()
  return (
    <>
      <CustomerHeader />
      <main id="main-content" tabIndex={-1} className="soon">
        <h1>המסך הזה פתוח רק לקונדיטורית</h1>
        <p>
          נכנסת עם <bdi>{session ? session.user.email ?? userName(session) : ''}</bdi>. זה חשבון של לקוחה.
        </p>
        <p className="soon-actions">
          <a className="btn" href="#/">לדף הבית</a>{' '}
          <button type="button" className="btn" onClick={signOut}>יציאה, וכניסה עם חשבון אחר</button>
        </p>
      </main>
      <Footer />
    </>
  )
}
