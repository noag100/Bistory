import type { ServicePage as Page } from '../content/search-pages'
import { BUSINESS_NAME } from '../content/search-pages'
import SearchLayout, { SITE, Txt } from './SearchLayout'

// תבנית אחת לכל דפי השירות, בכתובת /services/<slug>. הטקסט מ־src/content/search-pages.ts.
export default function ServicePage({ page }: { page: Page }) {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: page.name,
    description: page.description,
    url: `${SITE}/services/${page.slug}`,
    provider: { '@type': 'Organization', name: BUSINESS_NAME, url: SITE },
  }

  return (
    <SearchLayout current={`/services/${page.slug}`}>
      <h1>{page.name}</h1>
      <p className="search-answer"><Txt>{page.answer}</Txt></p>
      {page.sections.map((s) => (
        <section key={s.heading}>
          <h2>{s.heading}</h2>
          {s.text && <p><Txt>{s.text}</Txt></p>}
          {s.items && (
            <ul>
              {s.items.map((item) => <li key={item}><Txt>{item}</Txt></li>)}
            </ul>
          )}
        </section>
      ))}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </SearchLayout>
  )
}
