(function () {
    if (typeof window === 'undefined' || window.HB_cartGuard) { return; }
    var WINDOW_MS = 6000;
    var OWN_WAIT_MS = 8000;
    var SETTLE_MS = 350;
    var NOTE_KEY = "Your cart app didn't apply the bundle. Open your cart to adjust.";
    var G = {
        intentAt: 0, seq: 0, handled: {}, busy: false,
        own: { state: 'idle', at: 0, doneAt: 0, sent: null, resp: null, seq: -1 },
        foreign: [],
        seenAdds: [],
        builder: null,
        baseline: null,
        bases: {},
        ours: {},
        put: [],
        flying: 0, again: {},
        events: [],
        note: null,
        removed: {},
        timers: {}
    };
    function now() { return Date.now(); }
    function root() { return (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/'; }
    function log() { try { if (typeof consoleLog === 'function') { consoleLog.apply(null, ['[happybundle] cart guard:'].concat([].slice.call(arguments))); } } catch (e) { } }
    function pathOf(url) { try { return new URL(String(url), window.location.href).pathname; } catch (e) { return String(url || ''); } }
    function isCartAdd(url) { return /\/cart\/add(\.js)?$/.test(pathOf(url)); }
    function signedChoice(built) { return !!(built && built.items && built.items.some(function (it) { return hbProps(it && it.properties); })); }
    function hbProps(p) {
        if (!p || typeof p !== 'object') { return false; }
        for (var k in p) { if (Object.prototype.hasOwnProperty.call(p, k) && /^_{1,2}happybundle|^_hb_offer$/.test(k)) { return true; } }
        return false;
    }
    function bodyText(body) {
        try {
            if (body === null || body === undefined) { return ''; }
            if (typeof body === 'string') { return body; }
            if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) { return body.toString(); }
            if (typeof FormData !== 'undefined' && body instanceof FormData) {
                var parts = [];
                body.forEach(function (v, k) { parts.push(k + '=' + (typeof v === 'string' ? v : '')); });
                return parts.join('&');
            }
        } catch (e) { }
        return '';
    }
    function bodyItems(body) {
        var t = bodyText(body), out = [];
        try {
            var j = JSON.parse(t);
            var list = j && Array.isArray(j.items) ? j.items : (j && j.id ? [j] : []);
            list.forEach(function (it) { out.push({ id: String(it.id), quantity: Number(it.quantity) || 1 }); });
            return out;
        } catch (e) { }
        try {
            var q = new URLSearchParams(t);
            if (q.get('id')) { out.push({ id: String(q.get('id')), quantity: Number(q.get('quantity')) || 1 }); }
            var i = 0;
            while (q.get('items[' + i + '][id]')) { out.push({ id: String(q.get('items[' + i + '][id]')), quantity: Number(q.get('items[' + i + '][quantity]')) || 1 }); i++; }
        } catch (e) { }
        return out;
    }
    function respItems(j) {
        if (!j || typeof j !== 'object') { return null; }
        var list = Array.isArray(j.items) ? j.items : (j.key ? [j] : []);
        return list.map(function (it) { return { key: it.key, id: String(it.variant_id || it.id), quantity: Number(it.quantity) || 0, properties: it.properties || {} }; });
    }
    function sansRide(body) {
        try {
            var j = JSON.parse(bodyText(body)), nd = window.HB_noDelay;
            if (j && Array.isArray(j.items) && nd && typeof nd.rodeAlong === 'function') {
                return j.items.filter(function (it) { return !nd.rodeAlong(it); }).map(function (it) { return { id: String(it.id), quantity: Number(it.quantity) || 1 }; });
            }
        } catch (e) { }
        return bodyItems(body);
    }
    function isOurs(body) {
        var t = bodyText(body);
        try {
            var j = JSON.parse(t);
            var nd = window.HB_noDelay;
            if (j && Array.isArray(j.items) && nd && typeof nd.rodeAlong === 'function') {
                var rest = j.items.filter(function (it) { return !nd.rodeAlong(it); });
                if (rest.length < j.items.length) { return /_{1,2}happybundle|_hb_offer/.test(JSON.stringify(rest)); }
            }
        } catch (e) { }
        return /_{1,2}happybundle|_hb_offer/.test(t);
    }
    function json(url, body) {
        G.selfReq = (G.selfReq || 0) + 1;
        var opts = body ? { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin', headers: { Accept: 'application/json' } };
        var once = function (n) {
            G.mine = true;
            var sent;
            try { sent = window.fetch(url, opts); } finally { G.mine = false; }
            return sent.then(function (r) {
                if (r && r.status === 429 && n === 0) {
                    var ms = 1200;
                    try { var ra = r.headers && r.headers.get ? r.headers.get('Retry-After') : null; if (ra !== null && /^\s*\d+(\.\d+)?\s*$/.test(String(ra))) { ms = Number(ra) * 1000; } } catch (e) { }
                    return new Promise(function (ok) { setTimeout(ok, Math.max(0, Math.min(2000, ms))); }).then(function () { return once(1); });
                }
                return r;
            });
        };
        return once(0)
            .then(function (r) { if (!r.ok) { throw new Error(url + ' ' + r.status); } return r.json(); })
            .then(function (j) { G.selfReq--; return j; }, function (e) { G.selfReq--; throw e; });
    }
    function getCart() { return json(root() + 'cart.js'); }
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    function itemsSig(items) {
        return (items || []).map(function (it) { return String(it.id) + ':' + (Number(it.quantity) || 1); }).sort().join(',');
    }
    function sawAdd(url, body, respJson, seq) {
        G.seenAdds.push(now());
        if (G.seenAdds.length > 20) { G.seenAdds.shift(); }
        if (isOurs(body)) {
            if (!G.busy || seq !== G.busySeq) { try { G.ours[seq] = (G.ours[seq] || []).concat(JSON.parse(bodyText(body)).items || []); } catch (e) { } }
            return;
        }
        if (G.own.sending && (itemsSig(bodyItems(body)) === G.own.sending || itemsSig(sansRide(body)) === G.own.sending)) { G.own.sending = null; return; }
        if (G.busy && seq === G.busySeq) { return; }
        foreignAdd({ items: bodyItems(body), resp: respItems(respJson), unseen: false }, seq);
    }
    function takeoverButton(el) {
        try {
            var b = el && typeof el.closest === 'function' ? el.closest('button') : null;
            if (!b || (b.getAttribute('type') || 'submit') === 'submit' || b.getAttribute('name') === 'add') { return null; }
            if (typeof HB_isStandInAddButton === 'function' && HB_isStandInAddButton(b)) { return b; }
            if (b.closest('[id^="moose-"], .moose-fbtr, .happybundle-sticky, .shopify-payment-button')) { return null; }
            var form = b.form || b.closest('form');
            if (!form || !/\/cart\/add/.test(form.getAttribute('action') || '')) { return null; }
            if (!b.getClientRects || !b.getClientRects().length) { return null; }
            var words = function (x) { return String(x.className || '').split(/\s+/).filter(function (c) { return c && !/^(button|btn|button--.*|btn--.*)$/.test(c); }); };
            var text = function (x) { return String(x.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase(); };
            var mine = words(b), label = text(b);
            var hidden = [].slice.call(form.querySelectorAll('button[type="submit"], button[name="add"], input[type="submit"]')).filter(function (h) {
                return h !== b && (!h.getClientRects || !h.getClientRects().length);
            });
            return hidden.some(function (h) { return words(h).some(function (c) { return mine.indexOf(c) !== -1; }) || (label && text(h) === label); }) ? b : null;
        } catch (e) { return null; }
    }
    function bodyProps(body) {
        var out = [];
        try {
            var j = JSON.parse(bodyText(body));
            (j && Array.isArray(j.items) ? j.items : (j ? [j] : [])).forEach(function (it, i) { out[i] = (it && it.properties) || {}; });
            return out;
        } catch (e) { }
        try {
            new URLSearchParams(bodyText(body)).forEach(function (v, k) {
                var m = /^items\[(\d+)\]\[properties\]?\[([^\]]+)\]\]?$/.exec(k) || /^items\[(\d+)\]\[properties\[([^\]]+)\]\]$/.exec(k);
                var single = /^properties\[([^\]]+)\]$/.exec(k);
                if (m) { (out[+m[1]] = out[+m[1]] || {})[m[2]] = v; } else if (single) { (out[0] = out[0] || {})[single[1]] = v; }
            });
        } catch (e) { }
        return out;
    }
    function rewriteWanted(url, init) {
        if (!isCartAdd(url) || !G.builder || !G.intentEl || !G.intentAt || now() - G.intentAt > WINDOW_MS) { return false; }
        if (G.own.state === 'busy' || G.busy || G.rewrote === G.seq) { return false; }
        var body = init && init.body;
        if (!body || isOurs(body)) { return false; }
        var items = bodyItems(body), ids = variantSet([]);
        return items.length > 0 && items.every(function (it) { return ids[String(it.id)]; });
    }
    function rewritten(url, init, built, origBody) {
        var props = bodyProps(origBody), carry = {};
        props.forEach(function (p) { Object.keys(p || {}).forEach(function (k) { if (!/^_{1,2}happybundle|^_hb_offer$/.test(k) && !(k in carry)) { carry[k] = p[k]; } }); });
        var ids = variantSet([]);
        var items = built.items.map(function (it) {
            var c = Object.assign({}, it, { properties: Object.assign({}, it.properties || {}) });
            if (ids[String(c.id)]) { Object.keys(carry).forEach(function (k) { if (!(k in c.properties)) { c.properties[k] = carry[k]; } }); }
            return c;
        });
        var body = { items: items };
        try {
            var q = new URLSearchParams(bodyText(origBody));
            if (q.get('sections')) { body.sections = q.get('sections'); body.sections_url = q.get('sections_url') || window.location.pathname; }
        } catch (e) { }
        var headers = {};
        try { new Headers((init && init.headers) || {}).forEach(function (v, k) { if (!/content-type|content-length/i.test(k)) { headers[k] = v; } }); } catch (e) { }
        headers['Content-Type'] = 'application/json';
        return Object.assign({}, init, { body: JSON.stringify(body), headers: headers });
    }
    function counted(items) { try { window.HB_atcBeacon(items); } catch (e) { } }
    function pressNow() { return G.mine && G.busy ? G.busySeq : G.seq; }
    function fly(p) { G.flying++; var end = function () { G.flying--; }; p.then(end, end); }
    var nativeFetch = window.fetch;
    if (typeof nativeFetch === 'function') {
        window.fetch = function (input, init) {
            var url = input && typeof input === 'object' && input.url ? input.url : input;
            if (rewriteWanted(url, init)) {
                var self = this, args = arguments, seq = G.seq, app0 = HB_cartAppIdentity();
                G.rewrote = seq;
                return Promise.resolve(G.builder.build()).then(function (built) {
                    if (!built || built.skip || built.error || !built.items || !built.items.length || !signedChoice(built)) { return window.fetch.apply(self, args); }
                    return giftStep(built.items).then(function () { return send(built); });
                }, function () { return window.fetch.apply(self, args); });
                function send(built) {
                    var init2 = rewritten(url, init, built, init.body);
                    G.events.push({ ev: 'rewrite', items: built.items.length });
                    log('another app\'s add of this product, sent as our signed lines');
                    report({ outcome: 'rewritten' }, app0);
                    return window.fetch.call(self, input && typeof input === 'object' && input.url ? input.url : input, init2).then(function (res) {
                        if (!res || !res.ok) { return giftBack(built.items).then(function () { return res; }); }
                        counted(built.items);
                        if (!res || !res.ok || typeof window.HB_giftSettle !== 'function' || !document.getElementById('hb-gift')) { return res; }
                        return Promise.race([Promise.resolve(window.HB_giftSettle()).catch(function () { }), sleep(4000)]).then(function () { return res; });
                    }, function (e) {
                        return giftBack(built.items).then(function () { throw e; });
                    });
                }
            }
            var p = nativeFetch.apply(this, arguments);
            try {
                if (isCartAdd(url)) {
                    var body = init && init.body, at = pressNow();
                    fly(p);
                    p.then(function (r) {
                        if (!r || !r.ok) { return; }
                        var c = null;
                        try { c = r.clone(); } catch (e) { c = null; }
                        (c ? c.json() : Promise.resolve(null)).then(function (j) { sawAdd(url, body, j, at); }, function () { sawAdd(url, body, null, at); });
                    }, function () { });
                }
            } catch (e) { }
            return p;
        };
        window.fetch.__hbGuard = true;
    }
    if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype) {
        var xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.open = function (m, url) { try { this.__hbUrl = url; } catch (e) { } return xo.apply(this, arguments); };
        XMLHttpRequest.prototype.send = function (body) {
            try {
                if (isCartAdd(this.__hbUrl)) {
                    var x = this, url = this.__hbUrl, at = pressNow();
                    fly(new Promise(function (ok) { x.addEventListener('loadend', ok); }));
                    x.addEventListener('load', function () {
                        if (x.status < 200 || x.status >= 300) { return; }
                        var j = null;
                        try { j = JSON.parse(x.responseText); } catch (e) { j = null; }
                        sawAdd(url, body, j, at);
                    });
                }
            } catch (e) { }
            return xs.apply(this, arguments);
        };
    }
    try {
        if (typeof PerformanceObserver === 'function' && window.performance && performance.timeOrigin) {
            new PerformanceObserver(function (list) {
                list.getEntries().forEach(function (e) {
                    if (!isCartAdd(e.name)) { return; }
                    var at = performance.timeOrigin + e.responseEnd;
                    setTimeout(function () {
                        var seen = G.seenAdds.some(function (t) { return Math.abs(t - at) < 300; });
                        var own = G.own.at && at >= G.own.at - 200 && at <= (G.own.doneAt || now()) + 1500;
                        if (!seen && !own && !G.busy && !(G.selfReq > 0)) { foreignAdd({ items: [], resp: null, unseen: true }); }
                    }, 400);
                });
            }).observe({ type: 'resource', buffered: false });
        }
    } catch (e) { }
    function isAtcTarget(t) {
        if (!t || typeof t.closest !== 'function' || !G.builder) { return false; }
        try {
            if (typeof HB_matchThemeAddToCartButton === 'function' && HB_matchThemeAddToCartButton(t)) { return true; }
            var form = G.builder.form;
            var b = t.closest('button, input[type="submit"], [role="button"]');
            if (form && b && (form.contains(b) || b.form === form || (form.getAttribute('id') && b.getAttribute('form') === form.getAttribute('id')))) { return true; }
            if (b && typeof HB_isStandInAddButton === 'function' && HB_isStandInAddButton(b)) { return true; }
            if (t.closest('.happybundle-sticky button, .moose-fbtr button')) { return true; }
        } catch (e) { }
        return false;
    }
    function intent(e) {
        try {
            if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') { return; }
            var hit = e.type === 'submit' ? (G.builder && e.target === G.builder.form) : isAtcTarget(e.target);
            if (!hit) { return; }
            G.intentEl = e.type === 'submit' ? null : takeoverButton(e.target);
            if (now() - G.intentAt > 1500) {
                G.seq++;
                G.again[G.seq] = (G.flying > 0 || G.busy || !!Object.keys(G.timers).length || G.own.state === 'busy' || Object.keys(G.handled).some(function (k) { return G.handled[k].outcome === 'pending'; })) && now();
                G.foreign = G.foreign.filter(function (f) { return !f.done && f.seq > G.seq - 3; });
                G.baseline = null;
                var seq = G.seq, asked = now();
                G.bases[seq] = getCart().then(function (c) { if (G.seq === seq) { G.baseline = c; } return { cart: c, at: asked }; }, function () { return null; });
            }
            G.intentAt = now();
        } catch (err) { }
    }
    ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown', 'submit'].forEach(function (type) {
        window.addEventListener(type, intent, { capture: true, passive: true });
    });
    function foreignAdd(f, at) {
        if (!G.builder || !G.intentAt || now() - G.intentAt > WINDOW_MS) { return; }
        try {
            var nd = window.HB_noDelay;
            var fresh = nd && typeof nd.raisedRecently === 'function' && nd.state && nd.state.raised ? Object.keys(nd.state.raised).some(function (v) { return nd.raisedRecently(v); }) : false;
            var pairsAny = nd && typeof nd.pairs === 'function' && ((f.items || []).some(function (i) { return nd.pairs(i.id); })
                || (f.resp || []).some(function (r) { return !hbProps(r.properties) && nd.pairs(r.id); }));
            if (nd && typeof nd.raisedRecently === 'function' && ((f.items || []).some(function (i) { return nd.raisedRecently(i.id); }) || pairsAny || (!(f.items || []).length && fresh))) {
                G.events.push({ ev: 'same-item-add', items: f.items });
                return;
            }
        } catch (e) { }
        f.at = now(); f.seq = at && !G.handled['f' + at] ? at : G.seq;
        G.foreign.push(f);
        G.events.push({ ev: 'foreign-add', unseen: !!f.unseen, items: f.items });
        log('another app added to the cart', f);
        schedule(f.seq);
    }
    function schedule(seq) {
        if (G.handled['f' + seq] || G.timers[seq]) { return; }
        G.timers[seq] = setTimeout(function () { delete G.timers[seq]; check(seq, 'foreign'); }, SETTLE_MS);
    }
    function variantSet(extra) {
        var ids = {};
        try { (G.builder && typeof G.builder.variants === 'function' ? G.builder.variants() : []).forEach(function (v) { ids[String(v)] = 1; }); } catch (e) { }
        (extra || []).forEach(function (v) { ids[String(v)] = 1; });
        return ids;
    }
    function ownPlainUnits(items) {
        var ids = variantSet([]);
        return (items || []).filter(function (it) { return it && ids[String(it.id)] && !hbProps(it.properties); }).reduce(function (n, it) { return n + (Number(it.quantity) || 1); }, 0);
    }
    function plainUnits(cart) {
        var ids = variantSet([]);
        return (cart.items || []).filter(function (l) { return ids[String(l.variant_id || l.id)] && !hbProps(l.properties); }).reduce(function (n, l) { return n + l.quantity; }, 0);
    }
    function lineFor(cart, r) {
        var byKey = lineByKey(cart, r.key);
        if (byKey) { return byKey; }
        var want = JSON.stringify(r.properties || {});
        return (cart.items || []).filter(function (l) { return String(l.variant_id || l.id) === String(r.id) && JSON.stringify(l.properties || {}) === want; })[0] || null;
    }
        function lineByKey(cart, key) { return (cart.items || []).filter(function (l) { return l.key === key; })[0] || null; }
    function foreignUnits(cart, seq, expectedIds) {
        var ids = variantSet(expectedIds), out = {}, any = false;
        G.foreign.filter(function (f) { return f.seq === seq && !f.done; }).forEach(function (f) {
            if (f.resp && f.resp.length) {
                f.resp.forEach(function (r) {
                    var asked = f.items.filter(function (i) { return String(i.id) === r.id; }).reduce(function (s, i) { return s + i.quantity; }, 0) || 1;
                    if (!ids[r.id] || hbProps(r.properties)) { return; }
                    var line = lineFor(cart, r);
                    if (!line) { return; }
                    out[line.key] = (out[line.key] || 0) + asked;
                    any = true;
                });
            } else if (G.baseline) {
                var nd = window.HB_noDelay;
                (cart.items || []).forEach(function (l) {
                    if (!ids[String(l.variant_id || l.id)] || hbProps(l.properties)) { return; }
                    try { if (nd && typeof nd.pairs === 'function' && nd.pairs(l.variant_id || l.id)) { return; } } catch (e) { }
                    var before = lineByKey(G.baseline, l.key);
                    var grew = l.quantity - (before ? before.quantity : 0);
                    if (grew > 0 && !(l.key in out)) { out[l.key] = grew; any = true; }
                });
            }
        });
        if (!any) { return []; }
        return Object.keys(out).map(function (k) {
            var l = lineByKey(cart, k);
            return l ? { key: k, to: Math.max(0, l.quantity - out[k]), had: l.quantity } : null;
        }).filter(Boolean).filter(function (u) { return u.to < u.had; });
    }
    function ownShortfall(cart, resp) {
        var want = {};
        (resp || []).forEach(function (r) { if (r.key && hbProps(r.properties) && (!want[r.key] || want[r.key].quantity < r.quantity)) { want[r.key] = r; } });
        var out = [];
        Object.keys(want).forEach(function (k) {
            var r = want[k], l = lineFor(cart, r);
            var have = l && hbProps(l.properties) ? sameUnits(cart, l) : 0;
            if (have < r.quantity) { out.push({ id: r.id, quantity: r.quantity - have, properties: r.properties }); }
        });
        return out;
    }
    function sameUnits(cart, l) {
        var want = JSON.stringify(l.properties || {}), vid = String(l.variant_id || l.id);
        return (cart.items || []).reduce(function (s, x) { return s + (String(x.variant_id || x.id) === vid && JSON.stringify(x.properties || {}) === want ? Number(x.quantity) || 0 : 0); }, 0);
    }
    function alreadyThere(cart, items) {
        return items.every(function (it) {
            if (!hbProps(it.properties)) { return true; }
            return signedUnits(cart.items, it) >= (Number(it.quantity) || 1);
        });
    }
    function signedUnits(lines, it) {
        var offer = function (p) { return JSON.stringify(p.__happybundle_id || p.__happybundle_fixed_bundle || ''); };
        return (lines || []).filter(function (l) {
            return String(l.variant_id || l.id) === String(it.id) && hbProps(l.properties) && offer(l.properties) === offer(it.properties);
        }).reduce(function (s, l) { return s + (Number(l.quantity) || 1); }, 0);
    }
    function whose(cart, items, seq) {
        var mine = items.filter(function (it) { return hbProps(it.properties) && !/#gift$/.test(it.properties.__happybundle_id || ''); });
        var all = function (have) { return mine.every(function (it) { return have(it) >= (Number(it.quantity) || 1); }); };
        if (!mine.length || !alreadyThere(cart, items)) { return Promise.resolve('new'); }
        if (all(function (it) { return signedUnits(G.ours[seq], it); })) { return Promise.resolve('double'); }
        if (G.put.some(function (p) { var t = G.again[Math.max(seq, p.seq)]; return p.seq !== seq && t && p.at >= t && itemsSig(p.items) === itemsSig(items); })) { return Promise.resolve('double'); }
        return Promise.resolve(G.bases[seq]).then(function (b) {
            if (!b) { return 'unknown'; }
            var since = [].concat.apply([], G.put.filter(function (p) { return p.seq !== seq && p.at >= b.at; }).map(function (p) { return p.items; }));
            return all(function (it) { return signedUnits(cart.items, it) - signedUnits(b.cart.items, it) - signedUnits(since, it); }) ? 'double' : 'new';
        });
    }
    function putDown(seq, items) { G.put = G.put.slice(-9).concat({ at: now(), seq: seq, items: items || [] }); }
    function discounted(l) {
        return Number(l.total_discount) > 0 || (l.line_level_discount_allocations || []).some(function (d) { return Number(d.amount) > 0; })
            || (l.original_line_price !== undefined && l.final_line_price !== undefined && Number(l.final_line_price) < Number(l.original_line_price));
    }
    function zeroTierAlone(built, cart, units) {
        try {
            var data = window.HB_DATA, cfg = data && data.cfg;
            if (!cfg || cfg.vdAutoApply !== true || (window.HB_BOOT && window.HB_BOOT.vdAuto === false)) { return false; }
            if (!built || built.skip || built.error || !Array.isArray(built.items) || !built.items.length || !units || !units.length) { return false; }
            if (document.querySelector('.moose-mm')) { return false; }
            var radios = document.querySelectorAll('input[name="moose-vd__radio_button"]:checked');
            if (radios.length !== 1) { return false; }
            var block = radios[0].closest('.moose-vd__option-block[data-hb-tier]');
            var af = block ? JSON.parse(block.getAttribute('data-hb-af') || 'null') : null;
            if (!af || !af.o || af.a === 0 || af.u === 0 || !Array.isArray(af.t)) { return false; }
            var idx = parseInt(block.getAttribute('data-hb-tier'), 10), oid = String(af.o);
            var row = af.t[idx];
            if (!Array.isArray(row) || row[1] !== 'no_discount' || row.length > 3) { return false; }
            var offer = ((data.offers && Array.isArray(data.offers.vd)) ? data.offers.vd : []).filter(function (o) { return o && String(o.id) === oid; })[0];
            if (!offer || offer.tg || offer.builder === true || offer.abPlain === false) { return false; }
            var tier = Array.isArray(offer.tiers) ? offer.tiers[idx] : null;
            if (!tier || tier.discountType !== 'no_discount' || tier.gift || (Array.isArray(tier.gifts) && tier.gifts.length) || tier.giftChoice) { return false; }
            var want = {};
            var mine = built.items.every(function (it) {
                var p = it && it.properties;
                if (!hbProps(p) || String(p.__happybundle_id || '') !== oid) { return false; }
                want[String(it.id)] = (want[String(it.id)] || 0) + (Number(it.quantity) || 1);
                return true;
            });
            if (!mine) { return false; }
            var got = {};
            var plainOnly = units.every(function (u) {
                var l = lineByKey(cart, u.key);
                if (!l) { return false; }
                var v = String(l.variant_id || l.id);
                got[v] = (got[v] || 0) + (u.had - u.to);
                return true;
            });
            if (!plainOnly || Object.keys(want).length !== Object.keys(got).length || Object.keys(want).some(function (v) { return want[v] !== got[v]; })) { return false; }
            var same = built.items.every(function (it) {
                var plan = it.selling_plan ? String(it.selling_plan) : '';
                return units.every(function (u) {
                    var l = lineByKey(cart, u.key);
                    if (String(l.variant_id || l.id) !== String(it.id)) { return true; }
                    var lp = l.selling_plan_allocation && l.selling_plan_allocation.selling_plan ? String(l.selling_plan_allocation.selling_plan.id || '') : '';
                    if (lp !== plan) { return false; }
                    var theirs = l.properties || {}, ours = it.properties || {};
                    return Object.keys(ours).every(function (k) { return /^_{1,2}happybundle|^_hb_/.test(k) || String(theirs[k]) === String(ours[k]); });
                });
            });
            if (!same) { return false; }
            return !(cart.items || []).some(function (l) {
                var id = String(((l && l.properties) || {}).__happybundle_id || '');
                return id === oid || id.indexOf(oid + '#') === 0;
            });
        } catch (e) { return false; }
    }
        function waitOwn() {
        var t0 = now();
        return new Promise(function (resolve) {
            (function poll() {
                if (G.own.state !== 'busy' || now() - t0 > OWN_WAIT_MS) { resolve(); return; }
                setTimeout(poll, 100);
            })();
        });
    }
    function removeUnits(units, seq) {
        return units.reduce(function (p, u) { return p.then(function () { G.removed[u.key] = u.to; return json(root() + 'cart/change.js', { id: u.key, quantity: u.to }); }); }, Promise.resolve())
            .then(function () { G.foreign.forEach(function (f) { if (f.seq === seq) { f.done = true; } }); });
    }
    function giftStep(items, leaving) {
        if (typeof window.HB_dropHeldGifts !== 'function') { return Promise.resolve(items); }
        var exclude = {};
        (leaving || []).forEach(function (u) { exclude[u.key] = (exclude[u.key] || 0) + Math.max(0, u.had - u.to); });
        return Promise.resolve(window.HB_dropHeldGifts(items, { tgChecked: true, exclude: exclude })).catch(function () { return items; });
    }
    function giftBack(items) {
        if (typeof window.HB_giftRestore !== 'function') { return Promise.resolve(false); }
        return Promise.resolve(window.HB_giftRestore(items)).catch(function () { return false; });
    }
    function repairGifts(cart) {
        try {
            if (typeof window.HB_tierGiftSteps !== 'function') { return null; }
            var vd = (window.HB_DATA && window.HB_DATA.offers && Array.isArray(window.HB_DATA.offers.vd)) ? window.HB_DATA.offers.vd : [];
            var mine = {};
            vd.forEach(function (o) { if (o && o.id) { mine[String(o.id) + '#gift'] = 1; } });
            var keys = {};
            (cart.items || []).forEach(function (l) { if (mine[String(((l && l.properties) || {}).__happybundle_id || '')]) { keys[l.key] = 1; } });
            var updates = {}, any = false;
            window.HB_tierGiftSteps(cart, { gifts: [] }).forEach(function (st) { if (st.op === 'set' && keys[st.key]) { updates[st.key] = st.quantity; any = true; } });
            if (!any) { return null; }
            G.events.push({ ev: 'gift-repair', updates: updates });
            return json(root() + 'cart/update.js', { updates: updates }).then(null, function () { });
        } catch (e) { return null; }
    }
    function addItems(items) {
        var body = { items: items };
        try {
            var s = typeof HB_cartSectionsToRender === 'function' && typeof HB_cartAdapter === 'function' && HB_cartAdapter() && HB_cartAdapter().kind !== 'app' ? HB_cartSectionsToRender() : '';
            if (s) { body.sections = s; body.sections_url = window.location.pathname; }
        } catch (e) { }
        return json(root() + 'cart/add.js', body);
    }
    function tell(addRes, items, cart) {
        var told = false;
        try {
            var a = typeof HB_cartAdapter === 'function' ? HB_cartAdapter() : null;
            if (a && a.kind === 'app') { told = !!(a.app.update ? a.app.update() : a.app.refresh()); }
            else if (a && typeof HB_notifyThemeCartUpdated === 'function') {
                var res = addRes;
                if (Object.keys(G.removed).length && (res || !a.el || a.el.tagName !== 'CART-NOTIFICATION')) { res = Object.assign({}, res || cart, { sections: undefined }); }
                if (res) { told = !!HB_notifyThemeCartUpdated(res, items); }
            }
            ['cart:refresh', 'cart:updated', 'cart:change', 'theme:cart:reload'].forEach(function (n) {
                try { document.dispatchEvent(new CustomEvent(n, { bubbles: true, detail: { source: 'happybundle' } })); } catch (e) { }
            });
            [document.querySelector('cart-items'), window.cart].forEach(function (c) { if (c && c.getCart && c.build) { c.getCart(); } });
        } catch (e) { }
        return told;
    }
    function check(seq, why) {
        var id = (why === 'own' ? 'o' : 'f') + seq;
        if (G.handled[id]) { return G.handled[id].promise; }
        var result = G.handled[id] = { outcome: 'pending' };
        result.promise = G.chain = (G.chain || Promise.resolve()).then(function () { return run(seq, why, result); });
        return result.promise;
    }
    function run(seq, why, result) {
        G.removed = {};
        var app = HB_cartAppIdentity();
        return waitOwn().then(function () { return sleep(why === 'own' ? 250 : 50); }).then(function () {
            G.busy = true; G.busySeq = seq;
            return getCart().then(function (cart) {
                var ownRan = G.own.state === 'done' && G.own.seq === seq;
                result.exp = G.own.seq === seq ? (G.own.resp || G.own.sent) : null;
                if (ownRan) {
                    var units = foreignUnits(cart, seq, (G.own.resp || []).map(function (r) { return r.id; }));
                    var short = ownShortfall(cart, G.own.resp);
                    if (!units.length && !short.length) { result.outcome = 'ok'; return null; }
                    result.outcome = units.length ? 'dup_removed' : 'readded';
                    return removeUnits(units, seq).then(function () { return short.length ? addItems(short) : null; }).then(function (res) {
                        putDown(seq, short);
                        return { expect: G.own.resp, extra: short, res: res, items: short };
                    });
                }
                if (G.own.state === 'failed' && G.own.seq === seq) { result.outcome = 'own_failed'; return null; }
                var units0 = foreignUnits(cart, seq, []);
                if (!units0.length) { result.outcome = 'ok'; return null; }
                if (!G.builder) { result.outcome = 'no_widget'; return null; }
                return Promise.resolve(G.builder.build()).then(function (built) {
                    if (!built || built.skip || (built.items && built.items.length && !signedChoice(built))) { result.outcome = 'plain'; return null; }
                    if (zeroTierAlone(built, cart, units0)) { result.outcome = 'plain'; G.events.push({ ev: 'zero-tier' }); return null; }
                    result.exp = built.items || result.exp;
                    if (built.error || !built.items || !built.items.length) { result.outcome = 'unfixed'; result.reason = built && built.error || 'nothing to add'; return 'fail'; }
                    if (G.own.state !== 'idle' && G.own.seq === seq) { result.outcome = 'own_late'; return null; }
                    if (seq !== G.seq && G.foreign.some(function (f) { return f.seq === seq && f.items.some(function (i) { return !built.items.some(function (b) { return String(b.id) === String(i.id); }); }); })) { result.outcome = 'unfixed'; result.reason = 'another choice picked meanwhile'; return null; }
                    return getCart().then(function (cart2) { return whose(cart2, built.items, seq).then(function (is) {
                        var units = foreignUnits(cart2, seq, built.items.map(function (i) { return i.id; }));
                        if (is === 'unknown') { result.outcome = 'unfixed'; result.reason = 'cart at the press unknown'; return null; }
                        if (is === 'double') {
                            result.outcome = 'dup_removed';
                            return removeUnits(units, seq).then(function () { return { expect: null, built: built.items, res: null, items: [] }; });
                        }
                        result.outcome = 'fixed'; var t0 = now();
                        var plainMax = plainUnits(cart2) - units.reduce(function (n, u) { return n + (u.had - u.to); }, 0) + ownPlainUnits(built.items);
                        return giftStep(built.items, units).then(function () { return addItems(built.items); }).then(function (res) {
                            putDown(seq, built.items);
                            return res;
                        }, function (e) {
                            return giftBack(built.items).then(function () { throw e; });
                        }).then(function (res) {
                            return getCart().then(function (cart3) {
                                return removeUnits(foreignUnits(cart3, seq, built.items.map(function (i) { return i.id; })), seq);
                            }).then(function () { return { expect: respItems(res), built: built.items, res: res, items: built.items, plainMax: plainMax, t0: t0 }; });
                        });
                    }); });
                });
            }).then(function (fix) {
                if (!fix) { return; }
                if (fix === 'fail') { return; }
                return getCart().then(function (after) {
                    var short = fix.expect ? ownShortfall(after, fix.expect) : [];
                    var mine = fix.built ? alreadyThere(after, fix.built) : true;
                    var gone = Object.keys(G.removed).every(function (k) { var l = lineByKey(after, k); return !l || l.quantity <= G.removed[k]; })
                        && (fix.plainMax === undefined || plainUnits(after) <= fix.plainMax + G.foreign.reduce(function (n, f) { return n + (f.seq !== seq && f.at >= fix.t0 && !f.done ? f.items.reduce(function (q, i) { return q + i.quantity; }, 0) : 0); }, 0));
                    if (short.length || !mine || !gone) { result.outcome = 'unfixed'; result.reason = 'cart still differs'; }
                    if (fix.built && mine && fix.items.length) { counted(fix.built); }
                    tell(fix.res, fix.items, after);
                });
            });
        }).catch(function (e) {
            result.outcome = 'unfixed'; result.reason = String(e && e.message || e);
        }).then(function () {
            if (result.outcome !== 'unfixed') { return; }
            return getCart().then(function (c) {
                var ids = variantSet([]);
                var theirs = (c.items || []).filter(function (l) { return ids[String(l.variant_id || l.id)] && !hbProps(l.properties); });
                if (theirs.length && theirs.every(discounted)) { result.outcome = 'other_discount'; }
                return repairGifts(c);
            }, function () { });
        }).then(function () {
            G.busy = false;
            G.events.push({ ev: 'check', outcome: result.outcome, reason: result.reason || null, app: app ? app.k : null });
            log('check', result.outcome, result.reason || '');
            if (result.outcome === 'unfixed' || result.outcome === 'own_failed' && G.foreign.some(function (f) { return f.seq === seq; })) { showNote(); }
            if (result.outcome !== 'ok' && result.outcome !== 'pending' && result.outcome !== 'plain') { report(result, app); }
            return result;
        });
    }
    function text(key) {
        try {
            var t = (window.HB_DATA && window.HB_DATA.cfg && window.HB_DATA.cfg.t) || {};
            if (t[key]) { return t[key]; }
            var a = window.HappyBundleOffers && window.HappyBundleOffers.allTranslations;
            if (a && a[key]) { return a[key]; }
        } catch (e) { }
        return key;
    }
    function widgetRoot() {
        var ids = ['moose-vd__container', 'moose-vd__container-default', 'moose-fb__container', 'moose-fb__container-default', 'moose-addons__container', 'moose-addons__container-default'];
        for (var i = 0; i < ids.length; i++) { var el = document.getElementById(ids[i]); if (el && el.children.length) { return el; } }
        return null;
    }
    function showNote() {
        try {
            var w = widgetRoot();
            var n = document.getElementById('hb-cart-note');
            if (!n) {
                n = document.createElement('p');
                n.id = 'hb-cart-note';
                n.className = 'hb-cart-note';
                n.setAttribute('role', 'alert');
                n.style.cssText = 'margin:8px 0;font-size:14px;line-height:1.4;';
                if (w && w.parentNode) { w.parentNode.insertBefore(n, w.nextSibling); }
                else { var f = G.builder && G.builder.form; if (f && f.parentNode) { f.parentNode.insertBefore(n, f); } else { return; } }
            }
            n.textContent = text(NOTE_KEY);
            G.note = n;
            if (typeof HB_inkGuard === 'function') { HB_inkGuard(n); }
        } catch (e) { }
    }
    function report(result, app) {
        try {
            if (!navigator.sendBeacon || window.HB_PREVIEW || !window.HB_BOOT) { return; }
            var url = (window.appUrl || '') + '/api/cart_signal';
            navigator.sendBeacon(url, JSON.stringify({
                shop_permanent_domain: window.HB_BOOT.shopDomain, ev: 'guard', outcome: result.outcome,
                reason: result.reason ? String(result.reason).slice(0, 120) : null, cart_app: app || null
            }));
            if (result.outcome === 'unfixed' || result.outcome === 'own_failed') { diag(result, app); }
        } catch (e) { }
    }
    function diag(result, app) {
        if (G.diagSent) { return; }
        G.diagSent = 1;
        (window.HB_cartDiagQ = window.HB_cartDiagQ || []).push({ r: result, app: app || null, G: G });
        if (typeof window.HB_cartDiag === 'function') { window.HB_cartDiag(); return; }
        if (!window.HB_BOOT || !window.HB_BOOT.assets || !/happybundle\.js(?=\?|$)/.test(window.HB_BOOT.assets.happybundleJs || '')) { return; }
        var s = document.createElement('script');
        s.async = true;
        s.src = window.HB_BOOT.assets.happybundleJs.replace(/happybundle\.js(?=\?|$)/, 'happybundle-cartdiag.js');
        document.head.appendChild(s);
    }
    var api = {
        register: function (b) { G.builder = b; },
        ownStart: function () { G.own = { state: 'busy', at: now(), doneAt: 0, sent: null, resp: null, seq: G.seq, sending: null }; },
        ownSending: function (items) { G.own.sending = itemsSig(items); },
        ownDone: function (sent, respJson) {
            G.own.state = 'done'; G.own.doneAt = now(); G.own.sent = sent; G.own.resp = respItems(respJson);
            putDown(G.own.seq, sent);
            var seq = G.own.seq;
            setTimeout(function () { check(seq, 'own'); }, 0);
        },
        ownFail: function () { G.own.state = 'failed'; G.own.doneAt = now(); },
        check: function () { return check(G.seq, 'manual'); },
        state: function () { return G; },
        identity: function () { return HB_cartAppIdentity(); }
    };
    window.HB_cartGuard = api;
    var STOP = /happy-?bundle|shopify-?(chat|inbox)|\/t\/\d+\/assets\//i;
    function scriptCartApp() {
        var ss = document.querySelectorAll('script[src]');
        for (var i = 0; i < ss.length; i++) {
            var src = ss[i].getAttribute('src') || '';
            if (STOP.test(src)) { continue; }
            var ext = HB_extApp(src);
            if (ext) {
                var handle = ext.app;
                if (/cartspy|sticky|add-to-cart|bundle/.test(handle)) { continue; }
                if (/terms|condition|agree|checkbox/.test(handle)) { continue; }
                if (/cart|drawer/.test(handle) || /cart[-_]?drawer|slide[-_]?cart|side[-_]?cart/i.test(ext.file)) { return { k: 'x:' + handle.slice(0, 60), n: handle, s: 'embed' }; }
                continue;
            }
            try {
                var u = new URL(src, window.location.href);
                if (/(^|\.)shopify(cdn)?\.com$|shopifycloud|shop\.app$/.test(u.hostname) || u.hostname === window.location.hostname) { continue; }
                if (/cart[-_.]?drawer|slide[-_.]?cart|side[-_.]?cart|cartdrawer|upcart|rebuy|cart/i.test(u.hostname + u.pathname)) {
                    var host = u.hostname.replace(/^(www|cdn|static|assets|app|js)\./, '').toLowerCase();
                    return { k: 'x:' + host.slice(0, 60), n: host, s: 'script' };
                }
            } catch (e) { }
        }
        return null;
    }
    var identityMemo;
    function HB_cartAppIdentity() {
        if (identityMemo !== undefined && identityMemo !== null) { return identityMemo; }
        var out = null;
        try {
            var a = typeof HB_cartDrawerApp === 'function' ? HB_cartDrawerApp() : null;
            if (a) { out = { k: a.key || ('x:' + String(a.name).toLowerCase()), n: a.name, s: 'known' }; }
            else { out = scriptCartApp(); }
        } catch (e) { out = null; }
        identityMemo = out;
        return out;
    }
    var reported = false;
    window.HB_cartAppReport = function () {
        if (reported) { return null; }
        var id = HB_cartAppIdentity();
        if (!id) { return null; }
        reported = true;
        return id;
    };
    window.HB_cartAppIdentity = HB_cartAppIdentity;
    var HB_CHECKOUT_HOSTS = ['pickrr.com', 'fastrr', 'sr-cdn.shiprocket.in', 'gokwik', 'kwikpass', 'magic-checkout', 'magiccheckout', 'cashfree', 'shopflo', 'getsimpl', 'simpl-checkout'];
    function checkoutAppIdentity() {
        var els = document.querySelectorAll('script[src], link[rel="stylesheet"][href]');
        for (var i = 0; i < els.length; i++) {
            var src = els[i].getAttribute('src') || els[i].getAttribute('href') || '';
            var u;
            try { u = new URL(src, window.location.href); } catch (e) { continue; }
            if (u.hostname === window.location.hostname) { continue; }
            var host = u.hostname.toLowerCase();
            var path = u.pathname.toLowerCase().replace(/_/g, '-');
            for (var j = 0; j < HB_CHECKOUT_HOSTS.length; j++) {
                var n = HB_CHECKOUT_HOSTS[j];
                if (host.indexOf(n) !== -1) { return { k: ('x:' + host).slice(0, 60), n: host, s: 'checkout' }; }
                if (path.indexOf(n) !== -1) { return { k: ('x:' + n + '.' + host).slice(0, 60), n: host, s: 'checkout' }; }
            }
        }
        return null;
    }
    var checkoutReported = false;
    window.HB_checkoutAppReport = function () {
        if (checkoutReported) { return null; }
        var id = null;
        try { id = checkoutAppIdentity(); } catch (e) { id = null; }
        if (!id) { return null; }
        checkoutReported = true;
        return id;
    };
})();
(function () {
    if (typeof window === 'undefined' || typeof document === 'undefined' || window.HB_hideProps) { return; }
    var ATTR = 'data-hb-prop-hidden';
    var KEY = /^(?:__happybundle(?:_[a-z0-9_]*)?|_hb_[a-z0-9_]+)$/;
    var KEY_COLON = /^(?:__happybundle(?:_[a-z0-9_]*)?|_hb_[a-z0-9_]+)\s*:/;
    var KEY_COLON_ONLY = /^(?:__happybundle(?:_[a-z0-9_]*)?|_hb_[a-z0-9_]+)\s*:\s*$/;
    var MAX_TEXT = 2000;
    var MAX_QUEUE = 300;
    var SKIP = { SCRIPT: 1, STYLE: 1, TEMPLATE: 1, NOSCRIPT: 1, TEXTAREA: 1, OPTION: 1, TITLE: 1 };
    var styled = false;
    function mightBeOurs(s) { return !!s && (s.indexOf('_hb_') !== -1 || s.indexOf('__happybundle') !== -1); }
    function addStyle() {
        if (styled) { return; }
        styled = true;
        var st = document.createElement('style');
        st.setAttribute('data-hb-prop-style', '');
        st.textContent = '[' + ATTR + ']{display:none !important}';
        (document.head || document.documentElement).appendChild(st);
    }
    function hide(el) { if (!el.hasAttribute(ATTR)) { addStyle(); el.setAttribute(ATTR, ''); } }
    function isLeaf(el) { return el && el.nodeType === 1 && el.children.length === 0 && !SKIP[el.tagName]; }
    function check(el) {
        if (!isLeaf(el) || el.hasAttribute(ATTR)) { return 0; }
        var raw = el.textContent || '';
        if (raw.length > MAX_TEXT || !mightBeOurs(raw)) { return 0; }
        var txt = raw.trim();
        if (KEY.test(txt) || KEY_COLON_ONLY.test(txt)) {
            hide(el);
            var v = el.nextElementSibling;
            if (isLeaf(v) && (v.tagName === el.tagName || v.tagName === 'DD') && !KEY.test((v.textContent || '').trim())) { hide(v); }
            return 1;
        }
        if (KEY_COLON.test(txt)) { hide(el); return 1; }
        return 0;
    }
    function scan(root) {
        if (!root) { return 0; }
        if (root.nodeType === 3) { return root.parentElement ? check(root.parentElement) : 0; }
        if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) { return 0; }
        if (root.nodeType === 1 && SKIP[root.tagName]) { return 0; }
        if (root.nodeType === 1 && !mightBeOurs(root.textContent)) { return 0; }
        var n = 0, w = document.createTreeWalker(root, 4 , null), t;
        while ((t = w.nextNode())) {
            if (mightBeOurs(t.data) && t.parentElement) { n += check(t.parentElement); }
        }
        return n;
    }
    var queue = [], full = false, pending = false;
    var later = typeof window.requestAnimationFrame === 'function'
        ? function (f) { window.requestAnimationFrame(f); }
        : function (f) { setTimeout(f, 16); };
    function flush() {
        pending = false;
        var q = queue, all = full;
        queue = []; full = false;
        try {
            if (all) { scan(document.body); return; }
            for (var i = 0; i < q.length; i++) { if (q[i].isConnected !== false) { scan(q[i]); } }
        } catch (e) { }
    }
    function schedule() { if (!pending) { pending = true; later(flush); } }
    function start() {
        try { scan(document.body); } catch (e) { }
        if (typeof MutationObserver !== 'function' || !document.body) { return; }
        new MutationObserver(function (records) {
            for (var i = 0; i < records.length; i++) {
                var r = records[i];
                if (r.type === 'characterData') { if (mightBeOurs(r.target.data)) { queue.push(r.target); } continue; }
                for (var j = 0; j < r.addedNodes.length; j++) {
                    var a = r.addedNodes[j];
                    if (a.nodeType === 3 ? mightBeOurs(a.data) : a.nodeType === 1) { queue.push(a); }
                }
            }
            if (queue.length > MAX_QUEUE) { queue = []; full = true; }
            if (queue.length || full) { schedule(); }
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    window.HB_hideProps = { scan: scan, flush: flush };
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start); } else { start(); }
})();
(function () {
    if (typeof window === 'undefined' || window.HB_cartShare) { return; }
    var snap = null, snapSeq = -1, seq = 0, out = 0, inflight = null, inflightSeq = -1, lastWrote = 0;
    var FRESH_MS = 2000, WAIT_MS = 6000;
    function copy(c) { return JSON.parse(JSON.stringify(c)); }
    function isCart(c) { return !!c && typeof c === 'object' && Array.isArray(c.items) && c.token !== undefined; }
    function put(c) { if (isCart(c) && out === 0) { snap = { cart: copy(c), at: Date.now() }; snapSeq = seq; try { if (seq > 0 && window.HB_stockRecheck) { window.HB_stockRecheck(); } } catch (e) { } } }
    var S = {
        wrote: function () { seq++; out++; lastWrote = Date.now(); },
        learnt: function (c) { out = Math.max(0, out - 1); if (c) { put(c); } },
        put: put,
        forget: function () { snap = null; },
        adopt: function (p) {
            if (inflight || !p || typeof p.then !== 'function') { return; }
            var mySeq = seq, mine;
            mine = inflight = p.then(function (j) { if (!isCart(j)) { throw new Error('no cart'); } if (seq === mySeq) { put(j); } if (inflight === mine) { inflight = null; } return j; }, function (e) { if (inflight === mine) { inflight = null; } throw e; });
            inflightSeq = mySeq;
            inflight.then(null, function () { });
            S.reads = (S.reads || 0) + 1;
        },
        fresh: function () { return seq > 0 && !!snap && snapSeq === seq && out === 0 && Date.now() - snap.at < FRESH_MS ? copy(snap.cart) : null; },
        units: function (vid) {
            if (!(seq > 0 && snap && snapSeq === seq && out === 0)) { return 0; }
            return snap.cart.items.reduce(function (n, i) { return n + (String(i.variant_id || i.id) === String(vid) ? (parseInt(i.quantity, 10) || 0) : 0); }, 0);
        },
        read: function (f, url) {
            var t0 = Date.now();
            if (out > 0 && Date.now() - lastWrote > 8000) { out = 0; }
            return new Promise(function (ok) { (function wait() { if (out === 0 || Date.now() - t0 > WAIT_MS) { ok(); } else { setTimeout(wait, 25); } })(); }).then(function () {
                var c = S.fresh();
                if (c) { S.shared = (S.shared || 0) + 1; return c; }
                if (!inflight || inflightSeq !== seq) {
                    var mySeq = seq, mine;
                    mine = inflight = Promise.resolve(f(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } }))
                        .then(function (r) { if (!r || !r.ok) { throw new Error('cart.js ' + (r && r.status)); } return r.json(); })
                        .then(function (j) { if (!isCart(j)) { throw new Error('no cart'); } if (seq === mySeq) { put(j); } if (inflight === mine) { inflight = null; } return j; }, function (e) { if (inflight === mine) { inflight = null; } throw e; });
                    inflightSeq = mySeq;
                    S.reads = (S.reads || 0) + 1;
                }
                return inflight.then(copy);
            });
        }
    };
    window.HB_cartShare = S;
})();
