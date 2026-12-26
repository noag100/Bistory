import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { configError, supabase } from './supabase';
import { BareHeader, Footer } from './CustomerHeader';
import GreetingCard from './components/GreetingCard';
const tokenFrom = (hash) => {
    const t = decodeURIComponent(hash.replace(/^#\/card\/?/, '')).trim();
    return /^[0-9a-f]{32,128}$/i.test(t) ? t : null;
};
export default function CardScreen({ hash }) {
    const token = tokenFrom(hash);
    const [card, setCard] = useState(null);
    const [state, setState] = useState(token && supabase ? 'loading' : 'missing');
    const [error, setError] = useState(configError);
    const load = useCallback(async () => {
        if (!supabase || !token)
            return;
        setState('loading');
        const { data, error: e } = await supabase.rpc('read_greeting', { p_token: token });
        if (e) {
            setError(friendlyErrorText(e, { source: 'card_screen', action: 'load', what: 'את הכרטיס' }));
            setState('error');
            return;
        }
        const row = (data ?? [])[0];
        if (!row) {
            setState('missing');
            return;
        }
        setCard(row);
        setState('ok');
    }, [token]);
    useEffect(() => { void load(); }, [load]);
    return (_jsxs(_Fragment, { children: [_jsx(BareHeader, {}), _jsxs("main", { id: "main-content", tabIndex: -1, className: "card-page", children: [state === 'loading' && _jsx("p", { role: "status", children: "\u05E4\u05D5\u05EA\u05D7\u05EA \u05D0\u05EA \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1\u2026" }), state === 'ok' && card && (_jsxs(_Fragment, { children: [_jsx("h1", { className: "card-title", children: "\u05D1\u05E8\u05DB\u05D4 \u05D1\u05E9\u05D1\u05D9\u05DC\u05DA" }), _jsx("div", { className: "card-open", children: _jsx(GreetingCard, { template: card.template, recipient: card.recipient_name, sender: card.sender_name, message: card.message, big: true, label: "\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D4\u05D1\u05E8\u05DB\u05D4" }) }), _jsx("p", { className: "small card-from-note", children: "\u05D4\u05DB\u05E8\u05D8\u05D9\u05E1 \u05E0\u05E9\u05DC\u05D7 \u05E2\u05DD \u05DE\u05D0\u05E8\u05D6 \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD \u05DE\u05BEBISTORY." }), _jsx("a", { className: "btn secondary-btn", href: "#/", children: "\u05DC\u05D4\u05DB\u05D9\u05E8 \u05D0\u05EA BISTORY" })] })), state === 'missing' && (_jsxs("div", { className: "card card-missing", children: [_jsx("h1", { children: "\u05D4\u05DB\u05E8\u05D8\u05D9\u05E1 \u05DC\u05D0 \u05D6\u05DE\u05D9\u05DF" }), _jsx("p", { children: "\u05D9\u05D9\u05EA\u05DB\u05DF \u05E9\u05D4\u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC\u05D0 \u05D4\u05D5\u05E2\u05EA\u05E7 \u05D1\u05DE\u05DC\u05D5\u05D0\u05D5, \u05D0\u05D5 \u05E9\u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D1\u05D5\u05D8\u05DC\u05D4." }), _jsx("a", { className: "btn secondary-btn", href: "#/", children: "\u05DC\u05D3\u05E3 \u05D4\u05D1\u05D9\u05EA" })] })), state === 'error' && (_jsxs("div", { className: "card error card-missing", role: "alert", children: [_jsx("h1", { children: "\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05E4\u05EA\u05D5\u05D7 \u05D0\u05EA \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1" }), _jsx("p", { children: error }), supabase && _jsx("button", { type: "button", onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] }))] }), _jsx(Footer, { bare: true })] }));
}
