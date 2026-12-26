import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { configError, supabase } from './supabase';
import { CustomerHeader, Footer } from './CustomerHeader';
import { friendlyErrorText } from './lib/error-logging/friendly-error';
import { startBox } from './boxDraft';
const TZ = 'Asia/Jerusalem';
const money = (n) => `${Number(n).toLocaleString('he-IL')} ₪`;
const dayDate = (d) => `${d.toLocaleDateString('he-IL', { weekday: 'long', timeZone: TZ })}, ${d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', timeZone: TZ })}`;
const hour = (d) => d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const plainDate = (s) => {
    const [, m, d] = s.split('-').map(Number);
    return `${d}.${m}`;
};
export default function HomeScreen() {
    const [collection, setCollection] = useState(null);
    const [items, setItems] = useState([]);
    const [boxes, setBoxes] = useState([]);
    const [pickups, setPickups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(configError);
    const load = useCallback(async () => {
        if (!supabase)
            return;
        setLoading(true);
        setError(null);
        const [c, i, b, p] = await Promise.all([
            supabase.rpc('catalog_collections'),
            supabase.rpc('catalog_items'),
            supabase.rpc('catalog_boxes'),
            supabase.rpc('catalog_pickups'),
        ]);
        const failed = [c, i, b, p].find(r => r.error);
        if (failed?.error) {
            setError(friendlyErrorText(failed.error, { source: 'home_screen', action: 'load', what: 'את התפריט' }));
            setLoading(false);
            return;
        }
        // הקולקציה הפעילה: האחרונה שפורסמה.
        const cols = (c.data ?? []).sort((a, z) => z.starts_on.localeCompare(a.starts_on));
        const col = cols[0] ?? null;
        setCollection(col);
        setItems((i.data ?? []).filter(x => x.collection_id === col?.id));
        setBoxes((b.data ?? []).filter(x => x.collection_id === col?.id));
        setPickups((p.data ?? []).filter(x => x.collection_id === col?.id).sort((a, z) => a.pickup_at.localeCompare(z.pickup_at)));
        setLoading(false);
    }, []);
    useEffect(() => { if (supabase)
        void load();
    else
        setLoading(false); }, [load]);
    const stock = new Map(items.map(i => [i.id, i.available_quantity]));
    const open = !!collection && new Date(collection.closes_at) > new Date();
    return (_jsxs(_Fragment, { children: [_jsx(CustomerHeader, { current: "#/" }), _jsxs("main", { id: "main-content", tabIndex: -1, className: "home", children: [_jsxs("section", { className: "hero", "aria-labelledby": "hero-title", children: [_jsx("span", { className: "pill", children: "\u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05D4\u05E9\u05D1\u05D5\u05E2\u05D9\u05EA" }), _jsx("h1", { id: "hero-title", children: "\u05DC\u05DB\u05DC \u05DE\u05D0\u05E8\u05D6 \u05D9\u05E9 \u05E1\u05D9\u05E4\u05D5\u05E8." }), _jsx("p", { children: "\u05D1\u05D7\u05E8\u05D9 \u05D0\u05EA \u05D4\u05D1\u05D9\u05E1\u05D9\u05DD \u05E9\u05DC\u05DA, \u05D4\u05D5\u05E1\u05D9\u05E4\u05D9 \u05D1\u05E8\u05DB\u05D4 \u05D5\u05E6\u05E8\u05D9 \u05DE\u05D0\u05E8\u05D6 \u05D0\u05D9\u05E9\u05D9." }), _jsx("a", { className: "btn", href: "#/build", children: "\u05DC\u05D4\u05E8\u05DB\u05D1\u05EA \u05DE\u05D0\u05E8\u05D6" }), collection && !open && (_jsx("p", { className: "hero-note", children: "\u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05E9\u05DC \u05D4\u05E9\u05D1\u05D5\u05E2 \u05D4\u05E1\u05EA\u05D9\u05D9\u05DE\u05D4. \u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05D4\u05D1\u05D0\u05D4 \u05EA\u05E2\u05DC\u05D4 \u05D1\u05E7\u05E8\u05D5\u05D1." }))] }), _jsxs("div", { className: "size-grid", children: [_jsxs("article", { className: "card size-card", children: [_jsx("div", { className: "art", "aria-hidden": "true", children: _jsx("span", { children: "6" }) }), _jsx("h2", { children: "6 \u05D1\u05D9\u05E1\u05D9\u05DD \u05E9\u05DC \u05E9\u05DE\u05D7\u05D4" }), _jsx("p", { children: "\u05DE\u05D0\u05E8\u05D6 \u05D0\u05D9\u05E9\u05D9 \u05D1\u05D4\u05E8\u05DB\u05D1 \u05E9\u05DC\u05DA. \u05D4\u05DE\u05D7\u05D9\u05E8 \u05DC\u05E4\u05D9 \u05D4\u05D1\u05D7\u05D9\u05E8\u05D4." }), _jsx("a", { className: "btn", href: "#/build", onClick: () => startBox(6), children: "\u05DC\u05D1\u05D7\u05D9\u05E8\u05EA \u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD" })] }), _jsxs("article", { className: "card size-card", children: [_jsx("div", { className: "art", "aria-hidden": "true", children: _jsx("span", { children: "12" }) }), _jsx("h2", { children: "12 \u05E8\u05D2\u05E2\u05D9\u05DD \u05DE\u05EA\u05D5\u05E7\u05D9\u05DD" }), _jsx("p", { children: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05DC\u05D1 \u05E1\u05D5\u05D2\u05D9\u05DD \u05D0\u05D5 \u05DC\u05D1\u05D7\u05D5\u05E8 \u05DE\u05D0\u05D5\u05EA\u05D5 \u05E7\u05D9\u05E0\u05D5\u05D7." }), _jsx("a", { className: "btn", href: "#/build", onClick: () => startBox(12), children: "\u05DC\u05D4\u05E8\u05DB\u05D1\u05EA \u05DE\u05D0\u05E8\u05D6 12" })] })] }), loading && _jsx("p", { role: "status", children: "\u05D8\u05D5\u05E2\u05E0\u05EA \u05D0\u05EA \u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4\u2026" }), error && (_jsxs("div", { className: "card error", role: "alert", children: [_jsxs("p", { children: ["\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05D8\u05E2\u05D5\u05DF \u05D0\u05EA \u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4. ", error] }), supabase && _jsx("button", { onClick: () => void load(), children: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1" })] })), !loading && !error && !collection && (_jsx("p", { className: "card", children: "\u05D4\u05E7\u05D5\u05DC\u05E7\u05E6\u05D9\u05D4 \u05E9\u05DC \u05D4\u05E9\u05D1\u05D5\u05E2 \u05EA\u05E2\u05DC\u05D4 \u05D1\u05E7\u05E8\u05D5\u05D1." })), !loading && !error && collection && (_jsxs(_Fragment, { children: [_jsxs("section", { "aria-labelledby": "menu-title", className: "block", children: [_jsx("h2", { id: "menu-title", children: "\u05D4\u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD \u05E9\u05DC \u05D4\u05E9\u05D1\u05D5\u05E2" }), _jsxs("p", { className: "sub", children: [collection.name, " \u00B7 \u05DE\u05BE", plainDate(collection.starts_on), " \u05E2\u05D3 ", plainDate(collection.ends_on)] }), items.length === 0 ? _jsx("p", { children: "\u05D4\u05E7\u05D9\u05E0\u05D5\u05D7\u05D9\u05DD \u05E9\u05DC \u05D4\u05E9\u05D1\u05D5\u05E2 \u05D9\u05E2\u05DC\u05D5 \u05D1\u05E7\u05E8\u05D5\u05D1." }) : (_jsx("ul", { className: "menu", children: items.map(it => (_jsxs("li", { className: `card menu-item${it.available_quantity === 0 ? ' out' : ''}`, children: [_jsxs("div", { className: "menu-head", children: [_jsx("h3", { children: it.name }), _jsxs("strong", { className: "price", children: [money(it.price), " ", _jsx("span", { className: "small", children: "\u05DC\u05D9\u05D7\u05D9\u05D3\u05D4" })] })] }), it.description && _jsx("p", { children: it.description }), it.available_quantity === 0 && _jsx("span", { className: "pill sold", children: "\u05D0\u05D6\u05DC \u05D4\u05E9\u05D1\u05D5\u05E2" }), it.available_quantity > 0 && it.available_quantity <= 5 && _jsxs("span", { className: "pill", children: ["\u05E0\u05E9\u05D0\u05E8\u05D5 ", it.available_quantity] })] }, it.id))) }))] }), boxes.length > 0 && (_jsxs("section", { "aria-labelledby": "boxes-title", className: "block", children: [_jsx("h2", { id: "boxes-title", children: "\u05DE\u05D0\u05E8\u05D6\u05D9\u05DD \u05DE\u05D5\u05DB\u05E0\u05D9\u05DD" }), _jsx("p", { className: "sub", children: "\u05D4\u05E8\u05DB\u05D1 \u05E7\u05D1\u05D5\u05E2 \u05E9\u05D1\u05D7\u05E8\u05E0\u05D5 \u05D1\u05E9\u05D1\u05D9\u05DC\u05DA, \u05D1\u05DE\u05D7\u05D9\u05E8 \u05D0\u05D7\u05D3." }), _jsx("ul", { className: "menu", children: boxes.map(b => {
                                            const short = (b.items ?? []).some(x => (stock.get(x.collection_item_id) ?? 0) < x.quantity);
                                            return (_jsxs("li", { className: `card menu-item${short ? ' out' : ''}`, children: [_jsxs("div", { className: "menu-head", children: [_jsxs("h3", { children: [b.name, " ", _jsxs("span", { className: "pill", children: [b.size, " \u05D9\u05D7\u05D9\u05D3\u05D5\u05EA"] })] }), _jsx("strong", { className: "price", children: money(b.box_price) })] }), b.description && _jsx("p", { children: b.description }), _jsx("p", { className: "small", children: (b.items ?? []).map(x => `${x.quantity} ${x.name}`).join(' · ') }), short && _jsx("span", { className: "pill sold", children: "\u05DC\u05D0 \u05D6\u05DE\u05D9\u05DF \u05DB\u05E8\u05D2\u05E2" })] }, b.id));
                                        }) })] })), _jsxs("section", { "aria-labelledby": "pickup-title", className: "block", children: [_jsx("h2", { id: "pickup-title", children: "\u05DE\u05D5\u05E2\u05D3\u05D9 \u05D0\u05D9\u05E1\u05D5\u05E3" }), _jsx("p", { className: "sub", children: "\u05D0\u05D9\u05E1\u05D5\u05E3 \u05E2\u05E6\u05DE\u05D9 \u00B7 \u05D4\u05D6\u05DE\u05E0\u05D4 \u05DC\u05E4\u05D7\u05D5\u05EA 48 \u05E9\u05E2\u05D5\u05EA \u05DE\u05E8\u05D0\u05E9 \u00B7 \u05D4\u05EA\u05E9\u05DC\u05D5\u05DD \u05D1\u05DE\u05D6\u05D5\u05DE\u05DF, \u05D1\u05D0\u05D9\u05E1\u05D5\u05E3" }), !open || pickups.length === 0 ? (_jsx("p", { children: "\u05DE\u05D5\u05E2\u05D3\u05D9 \u05D4\u05D0\u05D9\u05E1\u05D5\u05E3 \u05D4\u05E7\u05E8\u05D5\u05D1\u05D9\u05DD \u05D9\u05E4\u05D5\u05E8\u05E1\u05DE\u05D5 \u05D1\u05E7\u05E8\u05D5\u05D1." })) : (_jsx("ul", { className: "pickups", children: pickups.map(p => {
                                            const d = new Date(p.pickup_at);
                                            return _jsxs("li", { children: [_jsx("strong", { children: dayDate(d) }), " \u00B7 ", hour(d)] }, p.id);
                                        }) }))] })] }))] }), _jsx(Footer, {})] }));
}
