import { FAQ_INTRO, FAQ_ITEMS } from '../content/search-pages'
import SearchLayout, { Txt } from './SearchLayout'

// דף השאלות הנפוצות בכתובת /faq. כל התשובות גלויות בדף, והנתונים המובנים נבנים מאותן שאלות.
export default function FaqPage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  }

  return (
    <SearchLayout current="/faq">
      <h1>שאלות נפוצות</h1>
      <p className="search-answer"><Txt>{FAQ_INTRO}</Txt></p>
      {FAQ_ITEMS.map((f) => (
        <section key={f.question}>
          <h2>{f.question}</h2>
          <p><Txt>{f.answer}</Txt></p>
        </section>
      ))}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </SearchLayout>
  )
}
