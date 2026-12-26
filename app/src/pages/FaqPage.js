import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { FAQ_INTRO, FAQ_ITEMS } from '../content/search-pages';
import SearchLayout, { Txt } from './SearchLayout';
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
    };
    return (_jsxs(SearchLayout, { current: "/faq", children: [_jsx("h1", { children: "\u05E9\u05D0\u05DC\u05D5\u05EA \u05E0\u05E4\u05D5\u05E6\u05D5\u05EA" }), _jsx("p", { className: "search-answer", children: _jsx(Txt, { children: FAQ_INTRO }) }), FAQ_ITEMS.map((f) => (_jsxs("section", { children: [_jsx("h2", { children: f.question }), _jsx("p", { children: _jsx(Txt, { children: f.answer }) })] }, f.question))), _jsx("script", { type: "application/ld+json", dangerouslySetInnerHTML: { __html: JSON.stringify(structuredData) } })] }));
}
