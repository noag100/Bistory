import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { BUSINESS_NAME } from '../content/search-pages';
import SearchLayout, { SITE, Txt } from './SearchLayout';
// תבנית אחת לכל דפי השירות, בכתובת /services/<slug>. הטקסט מ־src/content/search-pages.ts.
export default function ServicePage({ page }) {
    const structuredData = {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: page.name,
        description: page.description,
        url: `${SITE}/services/${page.slug}`,
        provider: { '@type': 'Organization', name: BUSINESS_NAME, url: SITE },
    };
    return (_jsxs(SearchLayout, { current: `/services/${page.slug}`, children: [_jsx("h1", { children: page.name }), _jsx("p", { className: "search-answer", children: _jsx(Txt, { children: page.answer }) }), page.sections.map((s) => (_jsxs("section", { children: [_jsx("h2", { children: s.heading }), s.text && _jsx("p", { children: _jsx(Txt, { children: s.text }) }), s.items && (_jsx("ul", { children: s.items.map((item) => _jsx("li", { children: _jsx(Txt, { children: item }) }, item)) }))] }, s.heading))), _jsx("script", { type: "application/ld+json", dangerouslySetInnerHTML: { __html: JSON.stringify(structuredData) } })] }));
}
