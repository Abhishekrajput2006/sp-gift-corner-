(function () {
    'use strict';
    if (typeof window === 'undefined' || window.HB_beacons) { return; }
    var BOOT = window.HB_BOOT;
    if (!BOOT || !BOOT.shopDomain || window.HB_PREVIEW) { return; }
    var T = window.HB_beaconTest || {};
    var PAGE_CAP = 6, SESSION_CAP = 20;
    var SAMPLE = { theme_identity: 0.25, hb_js_error: 1, line_index_risk: 1, no_delay: 1, not_rendered: 1, price_mismatch: 1, unmeasured: 1, silent_add: 1, page_shape: 1 };
    var PS_SAMPLE = 0.25;
    var OUR_FILE = /(?:^|\/)((?:happybundle[a-z0-9-]*|cart-bundle-display)\.js)(?:[?#:]|$)/;
    var KEY_LIKE = /\d{4,}(?::|%3[Aa])[0-9a-f]{16,}/g;
    var CHANGE_URL = /\/cart\/change(\.js|\.json)?(\?|$)/;
    var MUTATE_URL = /\/cart\/(add|change|update|clear)(\.js|\.json)?(\?|$)/;
    var CART_JSON = /\/cart\/(change|update|clear)(\.js|\.json)(\?|$)|\/cart\.js(\?|$)/;
    var ADD_JSON = /\/cart\/add(\.js|\.json)(\?|$)/;
    var pageSent = 0, queue = [], log = [];
    function rnd() { return typeof T.random === 'function' ? T.random() : Math.random(); }
    function now() { return typeof T.now === 'function' ? T.now() : Date.now(); }
    function ss(k, v) {
        try {
            if (v === undefined) { return window.sessionStorage.getItem(k); }
            window.sessionStorage.setItem(k, v);
        } catch (e) { }
        return null;
    }
    function str(v, n) { return typeof v === 'string' && v !== '' ? v.slice(0, n) : null; }
    function theme() {
        var t = (window.Shopify && window.Shopify.theme) || {};
        var id = t.id !== undefined && t.id !== null ? String(t.id).replace(/\D/g, '').slice(0, 20) : '';
        var sid = Number(t.theme_store_id);
        return {
            id: id || null,
            name: str(t.name, 80),
            store_id: sid > 0 && sid < 1e9 ? Math.floor(sid) : null,
            schema: str(t.schema_name, 80),
            version: str(t.schema_version, 40),
            role: str(t.role, 20)
        };
    }
    function scrub(msg) {
        return String(msg || '')
            .replace(/https?:\/\/[^\s'"()]+/g, function (u) { return u.split(/[?#]/)[0]; })
            .replace(/[^\s@'"]+@[^\s@'"]+\.[a-z]{2,}/gi, '<email>')
            .replace(KEY_LIKE, '<key>')
            .replace(/\b[0-9a-f]{20,}\b/gi, '<id>')
            .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '<id>')
            .replace(/\d{7,}/g, '<n>')
            .replace(/\s+/g, ' ')
            .slice(0, 200);
    }
    function flush() {
        var base = window.appUrl;
        if (!base || !navigator.sendBeacon) { return false; }
        while (queue.length) {
            var b = queue.shift();
            try { navigator.sendBeacon(String(base).replace(/\/+$/, '') + '/api/sf_beacon', JSON.stringify(b)); } catch (e) { }
        }
        return true;
    }
    var waiting = false;
    function flushSoon() {
        if (flush() || waiting) { return; }
        waiting = true;
        var tries = 0;
        (function again() {
            tries++;
            if (flush() || tries > 20) { waiting = false; queue = []; return; }
            setTimeout(again, 500);
        })();
    }
    function send(ev, fields) {
        try {
            if (pageSent >= PAGE_CAP) { return false; }
            var n = Number(ss('hb:sfb:n')) || 0;
            if (n >= SESSION_CAP) { return false; }
            if (!(rnd() < SAMPLE[ev])) { return false; }
            var body = { v: 1, ev: ev, shop: String(BOOT.shopDomain).toLowerCase(), theme: theme() };
            Object.keys(fields || {}).forEach(function (k) { body[k] = fields[k]; });
            pageSent++;
            ss('hb:sfb:n', String(n + 1));
            log.push(body);
            queue.push(body);
            flushSoon();
            return true;
        } catch (e) { return false; }
    }
    function identity() {
        var t = theme();
        if (!t.id) { return; }
        var k = 'hb:sfb:ti:' + t.id + ':' + (t.version || '');
        if (ss(k)) { return; }
        ss(k, '1');
        send('theme_identity', {});
    }
    function ourFile(url) {
        var u = String(url || '');
        if (/\/t\/\d+\/assets\//.test(u)) { return ''; }
        var m = OUR_FILE.exec(u.split(/[?#]/)[0]);
        return m ? m[1] : '';
    }
    function ourFrame(stack) {
        var lines = String(stack || '').split('\n');
        for (var i = 0; i < lines.length; i++) {
            var m = /((?:https?:)?\/\/[^\s()]+?|[^\s()]+?\.js[^\s()]*?):(\d+):(\d+)/.exec(lines[i]);
            if (m) {
                var f = ourFile(m[1]);
                if (f) { return { file: f, line: Number(m[2]), col: Number(m[3]) }; }
            }
        }
        return null;
    }
    function thrownInOurs(stack) {
        var lines = String(stack || '').split('\n');
        for (var i = 0; i < lines.length; i++) {
            var m = /((?:https?:)?\/\/[^\s()]+?|[^\s()]+?\.js[^\s()]*?):(\d+):(\d+)/.exec(lines[i]);
            if (m) { return !!ourFile(m[1]); }
        }
        return true;
    }
    function viaWrapper(kind, thrownHere, at) {
        return !thrownHere && at && at.file === 'happybundle-cartguard.js' ? 'page' : kind;
    }
    var NET_FAIL = /^(?:(?:TypeError|NetworkError):\s*)?(?:Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?|The network connection was lost\.?|A network error occurred\.?|Failed to execute 'send' on 'XMLHttpRequest'.*)$/i;
    function leaving() {
        try { return left || document.visibilityState === 'hidden'; } catch (e) { return left; }
    }
    function jsError(kind, msg, at, host) {
        if (!at || !at.file) { return false; }
        if (NET_FAIL.test(String(msg || '').trim()) && leaving()) { return false; }
        var m = scrub(msg) || 'error';
        var sig = 'hb:sfb:e:' + at.file + ':' + (at.line || 0) + ':' + m.slice(0, 60);
        if (ss(sig)) { return false; }
        ss(sig, '1');
        var body = { kind: kind, file: at.file, line: Math.max(0, Math.min(1e7, at.line | 0)), col: Math.max(0, Math.min(1e7, at.col | 0)), msg: m };
        if (kind === 'listener') { body.host = host || ''; }
        return send('hb_js_error', body);
    }
    var synth = [];
    ['change', 'input', 'click', 'submit'].forEach(function (t) {
        window.addEventListener(t, function (e) {
            if (!e || e.isTrusted !== false) { return; }
            synth = synth.filter(function (x) { return x.eventPhase !== 0; });
            if (synth.length < 8) { synth.push(e); }
        }, true);
    });
    function inSyntheticDispatch() {
        for (var i = 0; i < synth.length; i++) { if (synth[i].eventPhase !== 0) { return true; } }
        return false;
    }
    function throwerHost(filename, stack) {
        if (filename && !ourFile(filename)) { return callerHost(filename); }
        var lines = String(stack || '').split('\n');
        for (var i = 0; i < lines.length; i++) {
            var m = /((?:https?:)?\/\/[^\s()]+?):\d+:\d+/.exec(lines[i]);
            if (m && !ourFile(m[1])) { return callerHost(m[1]); }
        }
        return '';
    }
    window.addEventListener('error', function (e) {
        try {
            var f = ourFile(e && e.filename);
            var at = f ? { file: f, line: e.lineno, col: e.colno } : ourFrame(e && e.error && e.error.stack);
            var here = f ? true : (e && e.filename ? false : thrownInOurs(e && e.error && e.error.stack));
            if (!at) { return; }
            if (!here && inSyntheticDispatch()) {
                jsError('listener', (e && e.message) || (e && e.error && e.error.message), at, throwerHost(e && e.filename, e && e.error && e.error.stack));
                return;
            }
            jsError(viaWrapper('error', here, at), (e && e.message) || (e && e.error && e.error.message), at);
        } catch (x) { }
    });
    window.addEventListener('unhandledrejection', function (e) {
        try {
            var r = e && e.reason;
            var at = ourFrame(r && r.stack);
            if (at) { jsError(viaWrapper('rejection', thrownInOurs(r && r.stack), at), (r && r.message) || String(r), at); }
        } catch (x) { }
    });
    window.HB_reportError = function (err, file) {
        try {
            var at = ourFrame(err && err.stack) || (ourFile(file) ? { file: ourFile(file), line: 0, col: 0 } : null);
            return jsError('caught', (err && err.message) || String(err), at);
        } catch (x) { return false; }
    };
    var mut = { open: 0, okAt: 0, failAt: 0, failStatus: 0 };
    function mutStart() { mut.open++; }
    function mutEnd(status) {
        mut.open = Math.max(0, mut.open - 1);
        var st = Number(status) || 0;
        if (st >= 200 && st < 300) { mut.okAt = now(); } else { mut.failAt = now(); mut.failStatus = st; }
    }
    var lastCart = null;
    var snap = null;
    var stale = false;
    var seenUrls = [];
    function abs(u) { try { return new URL(String(u), window.location.href).href.split('#')[0]; } catch (e) { return String(u); } }
    function saw(u) { seenUrls.push({ u: abs(u), at: now() }); if (seenUrls.length > 50) { seenUrls.shift(); } }
    function seen(name) {
        var n = String(name || '').split('#')[0];
        for (var i = 0; i < seenUrls.length; i++) {
            if (seenUrls[i].u === n && now() - seenUrls[i].at < 60000) { seenUrls.splice(i, 1); return true; }
        }
        return false;
    }
    function ours(i) {
        var p = (i && i.properties) || {};
        return Object.keys(p).some(function (k) { return /^_{1,2}happybundle/.test(k) && p[k] !== '' && p[k] !== null && p[k] !== undefined; });
    }
    function fromItems(items) {
        if (!Array.isArray(items)) { return null; }
        return { keys: items.map(function (i) { return String((i && i.key) || ''); }), hb: items.some(ours) };
    }
    (function initial() {
        try {
            var g = document.getElementById('hb-gift');
            var d = g ? (function (d) { return typeof d === 'string' ? JSON.parse(d.replace(/<!--[\s\S]*?-->/g, '')) : d; })(JSON.parse((g.textContent || '').replace(/<!--[\s\S]*?-->/g, ''))) : null;
            if (d && d.cart && Array.isArray(d.cart.lines) && d.cart.lines.length) { snap = fromItems(d.cart.lines); }
        } catch (e) { }
    })();
    function sawResponse(url, json) {
        var u = String(url).split('#')[0];
        if (json && Array.isArray(json.items) && json.token !== undefined && CART_JSON.test(u)) {
            lastCart = { cart: json, at: now() };
            var s = fromItems(json.items);
            if (s) { snap = s; stale = false; return; }
        }
        if (ADD_JSON.test(u) && json && snap && !stale) {
            var added = Array.isArray(json.items) ? json.items : (json.key ? [json] : null);
            var fresh = (added || []).filter(function (i) { return i && i.key && snap.keys.indexOf(String(i.key)) === -1; });
            if (added && fresh.length <= 1) {
                if (fresh.length) { snap.keys.unshift(String(fresh[0].key)); }
                if (added.some(ours)) { snap.hb = true; }
                return;
            }
        }
        if (MUTATE_URL.test(u)) { stale = true; }
    }
    var QTY_INPUT = 'input[type="number"], input[name="updates[]"], input[name^="updates["], input.quantity__input, input.cart-qty, input[data-quantity-line-key]';
    var ROW = 'tr, li, cart-item, .cart-item, .cart__item, .cart-drawer-item, .cart-drawer__item, .line-item, [data-cart-item], [data-line-item]';
    var POS_CALL = /\(\s*['"`](\d{4,}(?::|%3[Aa])[0-9a-f]{16,})['"`]\s*,\s*['"`]?(\d+)/g;
    var POS_CALL_REV = /\(\s*\$el\s*,\s*[`'"](\d+)[`'"]\s*,\s*[`'"]\d+[`'"]\s*,\s*[`'"](\d{4,}(?::|%3[Aa])[0-9a-f]{16,})[`'"]/g;
    var lastClick = { el: null, at: 0 };
    function plainKey(k) { return String(k).replace(/%3[Aa]/, ':'); }
    function rowOf(el) {
        var r = el.closest(ROW);
        if (r) { return r; }
        var p = el.parentElement;
        for (var i = 0; p && p !== document.body && i < 8; i++, p = p.parentElement) {
            if (p.querySelector('cart-remove-button, [href*="quantity=0"], [class*="remove"]')) { return p; }
        }
        return null;
    }
    function rowFacts(row) {
        var keys = {}, pos = {};
        var els = [row].concat(Array.prototype.slice.call(row.querySelectorAll('*')));
        for (var e = 0; e < els.length; e++) {
            var at = els[e].attributes;
            for (var a = 0; at && a < at.length; a++) {
                var n = at[a].name, v = at[a].value;
                if (!v || !/\d/.test(v) || /^data-hb-/.test(n)) { continue; }
                var m = v.match(KEY_LIKE);
                if (m) { m.forEach(function (k) { keys[plainKey(k)] = true; }); }
                if (/^(data-index|data-cart-line|data-line|data-line-index)$/.test(n) && /^\d+$/.test(v)) { pos[v] = true; }
                if (n === 'id') { var im = /(?:^|[-_])(?:CartItem|CartDrawer-Item|Item|line-item|LineItem)-(\d+)$/.exec(v); if (im) { pos[im[1]] = true; } }
                var om = /onLineItemRemove\/(\d+)/.exec(v); if (om) { pos[om[1]] = true; }
                var c; POS_CALL.lastIndex = 0; while ((c = POS_CALL.exec(v))) { pos[c[2]] = true; }
                POS_CALL_REV.lastIndex = 0; while ((c = POS_CALL_REV.exec(v))) { pos[c[1]] = true; }
            }
        }
        var k = Object.keys(keys), p = Object.keys(pos);
        return { key: k.length === 1 ? k[0] : null, pos: p.length === 1 ? Number(p[0]) : null };
    }
    function visible(el) { try { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch (e) { return false; } }
    function renderedKeyAt(line) {
        var groups = [], byParent = [];
        var rows = [];
        Array.prototype.forEach.call(document.querySelectorAll(QTY_INPUT), function (i) { var r = rowOf(i); if (r && rows.indexOf(r) === -1) { rows.push(r); } });
        rows.forEach(function (r) {
            var gi = byParent.indexOf(r.parentNode);
            if (gi === -1) { byParent.push(r.parentNode); groups.push([]); gi = groups.length - 1; }
            groups[gi].push(r);
        });
        var answers = groups.map(function (g) {
            var facts = g.map(rowFacts);
            if (facts.some(function (f) { return !f.key; })) { return { g: g, key: null, bad: true }; }
            var explicit = facts.every(function (f) { return f.pos !== null; });
            var hit = facts.filter(function (f, i) { return (explicit ? f.pos : i + 1) === line; });
            return { g: g, key: hit.length === 1 ? hit[0].key : null, bad: false };
        });
        if (!answers.length) { return null; }
        var pick = null;
        if (lastClick.el && now() - lastClick.at < 5000) {
            answers.forEach(function (a) { if (a.g.some(function (r) { return r.parentNode && r.parentNode.contains(lastClick.el); })) { pick = a; } });
        }
        if (!pick) {
            var shown = answers.filter(function (a) { return visible(a.g[0]); });
            if (shown.length === 1) { pick = shown[0]; } else if (answers.length === 1) { pick = answers[0]; }
        }
        if (!pick) {
            var ks = answers.filter(function (a) { return !a.bad; }).map(function (a) { return a.key; });
            if (ks.length && ks.every(function (k) { return k && k === ks[0]; })) { return ks[0]; }
            return null;
        }
        return pick.bad ? null : pick.key;
    }
    function callerHost(u) {
        var m = /^(?:https?:)?\/\/([a-z0-9.-]+)(\/[^?#]*)?/i.exec(String(u));
        if (!m) { return ''; }
        var host = m[1].toLowerCase().slice(0, 80);
        var ext = typeof HB_extApp === 'function' ? HB_extApp(m[2]) : null;
        return ext ? host + '/extensions/' + ext.app.slice(0, 60) : host;
    }
    function caller() {
        if (typeof T.caller === 'function') { var c = T.caller(); return typeof c === 'string' ? { kind: c, host: '' } : c; }
        try {
            var st = String(new Error().stack || '').split('\n');
            for (var i = 0; i < st.length; i++) {
                var m = /((?:https?:)?\/\/[^\s()]+?):\d+:\d+/.exec(st[i]);
                if (!m || ourFile(m[1])) { continue; }
                var host = callerHost(m[1]);
                if (/\/t\/\d+\/assets\//.test(m[1])) { return { kind: 'theme', host: host }; }
                if (/\/extensions\/|\/apps\/|\/s\/files\//.test(m[1]) || m[1].split('/')[2] !== window.location.host) { return { kind: 'app', host: host }; }
                return { kind: 'inline', host: host };
            }
        } catch (e) { }
        return { kind: 'unknown', host: '' };
    }
    function byPosition(url, body) {
        var get = null;
        if (typeof body === 'string') {
            var s = body.trim();
            if (s.charAt(0) === '{') { var j = JSON.parse(s); get = function (k) { return j[k]; }; }
            else { var q = new URLSearchParams(s); get = function (k) { return q.has(k) ? q.get(k) : undefined; }; }
        } else if (body && typeof body.get === 'function' && typeof body.has === 'function') {
            get = function (k) { return body.has(k) ? body.get(k) : undefined; };
        } else if (!body) {
            var u = new URL(String(url), window.location.href);
            get = function (k) { return u.searchParams.has(k) ? u.searchParams.get(k) : undefined; };
        }
        if (!get) { return null; }
        var line = get('line');
        if (get('id') !== undefined || line === undefined || line === null || !/^\d+$/.test(String(line))) { return null; }
        var props = get('properties');
        var hasProps = props !== undefined || (typeof body === 'string' && /(^|&)properties%5B|(^|&)properties\[/.test(body));
        var qty = get('quantity');
        var action = hasProps ? 'props' : (qty !== undefined && Number(qty) === 0 ? 'remove' : 'qty');
        return { line: Number(line), action: action };
    }
    var checked = 0;
    function inspect(url, body, via) {
        try {
            if (!CHANGE_URL.test(String(url).split('#')[0])) { return; }
            var p = byPosition(url, body);
            if (!p) { return; }
            var rendered = renderedKeyAt(p.line);
            if (!rendered) { return; }
            var who = caller();
            checked++;
            if (!snap || stale || !snap.hb) { return; }
            var inCart = snap.keys[p.line - 1] || null;
            if (inCart === rendered) { return; }
            send('line_index_risk', { caller: who.kind, host: who.host, action: p.action, via: via, mismatch: 'yes' });
        } catch (e) { }
    }
    function urlOf(input) {
        try {
            if (typeof input === 'string') { return input; }
            if (input && typeof input.url === 'string') { return input.url; }
            if (input && typeof input.href === 'string') { return input.href; }
        } catch (e) { }
        return '';
    }
    if (window.fetch && !window.fetch.__hbBeacons) {
        var inner = window.fetch;
        var wrapped = function (input, init) {
            var url = urlOf(input);
            var clean = url.split('#')[0];
            var isMut = MUTATE_URL.test(clean);
            if (isMut) { saw(url); inspect(url, init && init.body, 'fetch'); mutStart(); }
            var p = inner.apply(this, arguments);
            if ((isMut || CART_JSON.test(clean)) && p && typeof p.then === 'function') {
                p.then(function (res) {
                    if (isMut) { mutEnd(res && res.status); }
                    try {
                        if (res && res.ok !== false && typeof res.clone === 'function') {
                            res.clone().json().then(function (j) { sawResponse(url, j); }, function () { sawResponse(url, null); });
                        } else { sawResponse(url, null); }
                    } catch (e) { sawResponse(url, null); }
                }, function () { if (isMut) { mutEnd(0); } });
            }
            return p;
        };
        wrapped.__hbBeacons = true;
        window.fetch = wrapped;
    }
    if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype && !XMLHttpRequest.prototype.__hbBeacons) {
        var xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.open = function (m, url) { try { this.__hbSfbUrl = String(url || ''); } catch (e) { } return xo.apply(this, arguments); };
        XMLHttpRequest.prototype.send = function (body) {
            var url = this.__hbSfbUrl || '';
            var mutX = MUTATE_URL.test(url.split('#')[0]);
            if (mutX || CART_JSON.test(url.split('#')[0])) {
                if (mutX) { saw(url); inspect(url, body, 'xhr'); mutStart(); }
                var x = this;
                try {
                    x.addEventListener('loadend', function () {
                        if (mutX) { mutEnd(x.status); }
                        try {
                            var j = x.responseType === 'json' ? x.response : (x.responseType === '' || x.responseType === 'text' ? JSON.parse(x.responseText) : null);
                            sawResponse(url, x.status >= 200 && x.status < 300 ? j : null);
                        } catch (e) { sawResponse(url, null); }
                    });
                } catch (e) { }
            }
            return xs.apply(this, arguments);
        };
        XMLHttpRequest.prototype.__hbBeacons = true;
    }
    if (typeof window.PerformanceObserver === 'function') {
        try {
            new window.PerformanceObserver(function (l) {
                if (l.getEntries().some(function (e) { return MUTATE_URL.test(String(e.name || '').split('#')[0]) && e.initiatorType !== 'navigation' && !seen(e.name); })) { stale = true; mut.okAt = now(); }
            }).observe({ type: 'resource', buffered: false });
        } catch (e) { }
    }
    document.addEventListener('click', function (e) {
        lastClick = { el: e.target, at: now() };
        try {
            var a = e.target && e.target.closest && e.target.closest('a[href*="/cart/change"]');
            if (a) { inspect(a.getAttribute('href'), null, 'link'); }
        } catch (x) { }
    }, true);
    document.addEventListener('change', function (e) { lastClick = { el: e.target, at: now() }; }, true);
    var ND_WHAT = ['stock_ok', 'stock_redo', 'stock_422', 'repair', 'rep_shape', 'shape_err', 'shaped', 'disagr_err', 'pv_apply', 'pv_noclone', 'pv_hold', 'pv_err', 'pv_failed', 'pv_timeout', 'pv_cap', 'pk_retgt', 'pk_drop', 'pk_redraw', 'rt429_ok', 'rt429_fail', 'raise_422', 'held_slow1', 'held_slow2', 'held_slow3', 's4_read', 'rt429_soft', 'rep_hold', 'sadd_422', 'sadd_429', 'sadd_err', 'pk_stale', 'pv_fail429', 'pv_fail5xx', 'pv_fail0', 'rg_auto', 'hz_event'];
    var ND_VIA = ['fetch', 'xhr', 'form', 'page'];
    function noDelay(what, via) {
        try {
            if (ND_WHAT.indexOf(what) < 0 || ND_VIA.indexOf(via) < 0) { return false; }
            var k = 'hb:sfb:nd:' + what + ':' + via;
            if (ss(k)) { return false; }
            ss(k, '1');
            return send('no_delay', { what: what, via: via });
        } catch (x) { return false; }
    }
    var NR_WAIT = typeof T.nrWait === 'number' ? T.nrWait : 8000;
    var SILENT_WAIT = typeof T.silentWait === 'number' ? T.silentWait : 10000;
    var PRICE_WAIT = 6000;
    var NR_SESSION_CAP = 3;
    var left = false;
    window.addEventListener('pagehide', function () { left = true; });
    document.addEventListener('submit', function (e) { setTimeout(function () { try { if (!e.defaultPrevented) { left = true; } } catch (x) { } }, 0); }, false);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { left = true; } });
    var DRAWN = '#moose-fb__container > :not([data-hb-reserved]), #moose-fb__container-default > *, #moose-vd__container > *, #moose-vd__container-default > *, #moose-addons__container > *, #moose-addons__container-default > *, .moose-mm, .moose-ppi, .hb-cp, [data-hb-offer-id], [data-happybundle-id]';
    function drawn() { try { return !!document.querySelector(DRAWN); } catch (e) { return false; } }
    function quietPage() {
        var S = window.Shopify || {};
        if (S.designMode || navigator.webdriver) { return true; }
        if (/bot|crawl|spider|lighthouse|pagespeed|headless/i.test(String(navigator.userAgent || ''))) { return true; }
        try { if (window.top !== window.self) { return true; } } catch (e) { return true; }
        return false;
    }
    function shortId(v) { var s = String(v === undefined || v === null ? '' : v); return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : ''; }
    function hbData() {
        try {
            var el = document.getElementById('hb-data');
            return el ? (function (d) { return typeof d === 'string' ? JSON.parse(d) : d; })(JSON.parse(el.textContent || '')) : null;
        } catch (e) { return { bad: true }; }
    }
    function notRendered() {
        try {
            if (quietPage() || drawn()) { return false; }
            if (!/^product(\.|$)/.test(String(BOOT.pageType || ''))) { return false; }
            var eh = BOOT.earlyHide || {};
            var kinds = [];
            if (eh.price === true) { kinds.push('fb'); }
            if (eh.vd === true) { kinds.push('vd'); }
            if (eh.addon === true) { kinds.push('addon'); }
            if (!kinds.length) { return false; }
            if (typeof window.HB_pageHasProductForm === 'function' && !window.HB_pageHasProductForm(document)) { return false; }
            var pid = BOOT.product && BOOT.product.id ? String(BOOT.product.id).replace(/\D/g, '').slice(0, 20) : '';
            if (!pid) { return false; }
            var d = hbData(), stage, D = window.HB_DATA;
            var has = function (x) { return !!x && !!x.offers && kinds.some(function (k) { return Array.isArray(x.offers[k]) && x.offers[k].length; }); };
            if (D && (D.__fbHidden || D.__noForm)) { return false; }
            if (!d || d.bad) { stage = 'no_data'; }
            else if (!has(d)) { stage = 'no_offer'; }
            else if (D && Array.isArray(D.__unresolved) && D.__unresolved.length) { stage = 'unresolved'; }
            else if (window.HappyBundleOffers === undefined) { stage = 'not_booted'; }
            else if (D && !has(D)) { return false; }
            else if (kinds.length === 1 && kinds[0] === 'addon') { return false; }
            else { stage = 'not_drawn'; }
            var k = 'hb:sfb:nr:' + pid;
            if (ss(k)) { return false; }
            var nrn = Number(ss('hb:sfb:nrn')) || 0;
            if (nrn >= NR_SESSION_CAP) { return false; }
            ss(k, '1');
            ss('hb:sfb:nrn', String(nrn + 1));
            return send('not_rendered', { kind: kinds[0], stage: stage, product: pid });
        } catch (e) { return false; }
    }
    function shownSelection() {
        try {
            var el = null, kind = '', tier = 0;
            var mm = document.querySelector('.moose-mm');
            var fb = document.querySelector('#moose-fb__container, #moose-fb__container-default');
            var ppi = document.querySelector('.moose-ppi .moose-ppi__now');
            var vd = document.querySelector('#moose-vd__container, #moose-vd__container-default');
            if (mm) { el = mm.querySelector('.moose-mm__total-with'); kind = 'mm'; }
            else if (fb && fb.querySelector('.moose-fb__total-price-container')) { el = fb.querySelector('.moose-fb__total-price-with-discount, .moose-fb__total-price-no-discount'); kind = 'fb'; }
            else if (ppi) { el = ppi; kind = 'ppi'; }
            else if (vd) {
                var c = vd.querySelector('input[name=moose-vd__radio_button]:checked');
                var b = c && c.closest('.moose-vd__option-block');
                el = b ? b.querySelector('.moose-vd__price-with-discount, .moose-vd__price-no-discount') : null; kind = 'vd';
                if (c) { tier = Array.prototype.indexOf.call(vd.querySelectorAll('input[name=moose-vd__radio_button]'), c) + 1; }
            }
            var a = el && el.getAttribute('data-hb-amount');
            if (a === null || a === undefined || a === '' || !isFinite(Number(a))) { return null; }
            var amt = Number(a);
            if (kind === 'fb' && typeof window.HB_fbBundleQty === 'function') { var nq = Number(window.HB_fbBundleQty()); if (!(nq >= 1)) { return null; } amt *= nq; }
            if (typeof window.HB_addonsSelected === 'function') { var ao = window.HB_addonsSelected(); if (ao && isFinite(Number(ao.now))) { amt += Number(ao.now); } }
            var holder = el.closest('[data-hb-offer-id], [data-happybundle-id]') || (el.closest('#moose-fb__container, #moose-fb__container-default, #moose-vd__container, #moose-vd__container-default, .moose-mm') || document).querySelector('[data-hb-offer-id], [data-happybundle-id]');
            var offer = holder ? shortId(holder.getAttribute('data-hb-offer-id') || holder.getAttribute('data-happybundle-id')) : '';
            return { cents: Math.round(amt * 100), kind: kind, offer: offer, tier: Math.max(0, Math.min(20, tier | 0)) };
        } catch (e) { return null; }
    }
    function bucket(diff, want) {
        if (diff <= 1) { return 'c1'; }
        var pct = want > 0 ? diff * 100 / want : 100;
        return pct < 1 ? 'lt1pct' : (pct < 5 ? 'lt5pct' : 'ge5pct');
    }
    function cartDelta(before, after, others) {
        if (!before || !Array.isArray(before.items) || !isFinite(Number(before.total_price)) || !isFinite(Number(after.total_price))) { return null; }
        if (Array.isArray(before.discount_codes) && before.discount_codes.length) { return null; }
        if (before.currency && after.currency && String(before.currency) !== String(after.currency)) { return null; }
        if (before.items.length !== others.length) { return null; }
        var was = {};
        for (var i = 0; i < before.items.length; i++) { var b = before.items[i] || {}; was[String(b.key)] = Number(b.quantity) || 0; }
        for (var j = 0; j < others.length; j++) {
            var k = String(others[j].key);
            if (!Object.prototype.hasOwnProperty.call(was, k) || was[k] !== (Number(others[j].quantity) || 0)) { return null; }
        }
        return Number(after.total_price) - Number(before.total_price);
    }
    function priceVerdict(own, cart) {
        if (!own || !own.shown || !cart || !Array.isArray(cart.items) || !Array.isArray(own.resp) || !own.resp.length) { return null; }
        var active = BOOT.currency && BOOT.currency.active;
        if (active && cart.currency && String(cart.currency) !== String(active)) { return null; }
        if (Array.isArray(cart.discount_codes) && cart.discount_codes.length) { return null; }
        var sentQty = {};
        (own.sent || []).forEach(function (it) { var id = String(it && it.id); sentQty[id] = (sentQty[id] || 0) + (Number(it && it.quantity) || 1); });
        var keys = {}, pids = {}, claims = {}, fresh = true;
        var claimOf = function (l) { var c = l && l.properties && l.properties.__happybundle_id; return c ? String(c).split('#')[0] : ''; };
        own.resp.forEach(function (r) {
            var id = String(r.variant_id || r.id);
            if ((Number(r.quantity) || 0) !== (sentQty[id] || -1)) { fresh = false; }
            keys[String(r.key)] = Number(r.quantity) || 0;
            if (claimOf(r)) { claims[claimOf(r)] = true; }
        });
        if (!fresh) { return null; }
        var got = 0, found = 0, mine = [];
        for (var i = 0; i < cart.items.length; i++) {
            var l = cart.items[i] || {};
            if (keys[String(l.key)]) {
                found++;
                mine.push(l);
                if ((Number(l.quantity) || 0) !== keys[String(l.key)]) { return null; }
                var codes = (l.line_level_discount_allocations || []).some(function (x) { return x && x.discount_application && x.discount_application.type && x.discount_application.type !== 'automatic'; });
                if (codes || !isFinite(Number(l.final_line_price))) { return null; }
                got += Number(l.final_line_price);
                pids[String(l.product_id)] = true;
            }
        }
        if (found !== Object.keys(keys).length) { return null; }
        var others = cart.items.filter(function (l) { return l && !keys[String(l.key)]; });
        if (others.length) {
            var delta = cartDelta(own.before, cart, others);
            if (delta !== null) { got = delta; }
            else if (others.some(function (l) {
                return pids[String(l.product_id)] || (claimOf(l) && claims[claimOf(l)])
                    || (l.line_level_discount_allocations || []).some(function (x) { return x && Number(x.amount) > 0; })
                    || (Number(l.original_line_price) > Number(l.final_line_price));
            })) { return null; }
        }
        var want = own.shown.cents, diff = Math.abs(got - want);
        if (diff < 1) { return null; }
        var base = own.before || own.startCart || null;
        var qty = 0;
        Object.keys(sentQty).forEach(function (k) { qty += sentQty[k]; });
        return {
            kind: own.shown.kind, dir: got > want ? 'higher' : 'lower', cents: Math.min(diff, 10000000), band: bucket(diff, want), offer: own.shown.offer,
            other: otherDiscount(cart, own.before, mine), tier: own.shown.tier || 0, qty: Math.max(0, Math.min(999, qty)),
            pre: !base || !Array.isArray(base.items) ? 'na' : (base.items.some(function (l) {
                var c = claimOf(l);
                return l && (pids[String(l.product_id)] || (c && (claims[c] || c === own.shown.offer)));
            }) ? 'yes' : 'no')
        };
    }
    function otherDiscount(after, before, mine) {
        var cartLevel = function (c) { return !!c && Array.isArray(c.cart_level_discount_applications) && c.cart_level_discount_applications.length > 0; };
        if (cartLevel(after) || cartLevel(before)) { return 'order'; }
        var stacked = mine.some(function (l) {
            var seen = {};
            (l.line_level_discount_allocations || []).forEach(function (x) {
                var a = (x && x.discount_application) || {};
                seen[String(a.type || '') + '|' + String(a.title || a.key || '')] = true;
            });
            return Object.keys(seen).length > 1;
        });
        return stacked ? 'app' : 'none';
    }
    var own = null, priceSent = false, silentSent = false;
    window.addEventListener('pagehide', function () {
        try { if (own && own.done && !own.judged && own.shown && !priceSent) { priceSent = true; send('unmeasured', { kind: own.shown.kind, offer: own.shown.offer }); } } catch (e) { }
    });
    function respList(j) { if (!j || typeof j !== 'object') { return null; } return Array.isArray(j.items) ? j.items : (j.key ? [j] : null); }
    function priceCheck(o) {
        var t0 = now();
        (function wait() {
            try {
                if (own !== o || priceSent) { return; }
                if (lastCart && lastCart.at >= o.doneAt) {
                    o.judged = true;
                    var v = priceVerdict(o, lastCart.cart);
                    if (v) { priceSent = true; send('price_mismatch', v); }
                    return;
                }
                if (now() - t0 < PRICE_WAIT) { setTimeout(wait, 250); }
            } catch (e) { }
        })();
    }
    (function hookGuard() {
        var G = window.HB_cartGuard;
        if (!G || G.__hbMon || typeof G.ownStart !== 'function' || typeof G.ownDone !== 'function' || typeof G.ownFail !== 'function') { return; }
        var s0 = G.ownStart, d0 = G.ownDone, f0 = G.ownFail, g0 = G.ownSending;
        if (typeof g0 === 'function') {
            G.ownSending = function () { try { if (own) { own.before = lastCart ? lastCart.cart : null; } } catch (e) { } return g0.apply(this, arguments); };
        }
        G.ownStart = function () { try { own = { at: now(), shown: shownSelection(), done: false, failed: false, startCart: lastCart ? lastCart.cart : null }; } catch (e) { } return s0.apply(this, arguments); };
        G.ownDone = function (sent, resp) {
            try { if (own) { own.done = true; own.doneAt = now(); own.sent = sent; own.resp = respList(resp); priceCheck(own); } } catch (e) { }
            return d0.apply(this, arguments);
        };
        G.ownFail = function () { try { if (own) { own.failed = true; } } catch (e) { } return f0.apply(this, arguments); };
        G.__hbMon = true;
    })();
    var BUILDERS = [
        ['gempages', /apps\/gempages-builder\/|embed-gp-script-head|\/extensions\/[^/]+\/gempages/],
        ['pagefly', /apps\/pagefly-(?:ai-)?page-builder\/|cdn\.pagefly\.io\//],
        ['ecomposer', /apps\/ecomposer-builder\/|cdn\.ecomposer\.app\//],
        ['replo', /replocdn\.com\//],
        ['shogun', /(?:cdn|lib)\.getshogun\.com\/|shgcdn2?\.com\//],
        ['zipify_pages', /\/extensions\/[^/]+\/zipifypages|zipify\.com\/(?:stylesheet\/pages|fr-zipifypages)/],
        ['foxify', /apps\/foxify-page-builder\/|\/extensions\/[^/]+\/foxify-builder/],
        ['instant', /apps\/instant-ai-page-builder\//],
        ['layouthub', /app\.layouthub\.com\/|apps\/layouthub-pagebuilder\//],
        ['dropmagic', /apps\/dropmagic\/|\/extensions\/[^/]+\/dropmagic\//],
        ['atlas', /apps\/atlas-ai-store-builder\/|\/extensions\/[^/]+\/dropshipt/],
        ['pagepilot', /pagepilot\.ai\/|\/extensions\/[^/]+\/pagepilot/],
        ['forge', /\/extensions\/[^/]+\/forge-ai/],
        ['theme_sections', /apps\/(?:ot-theme-sections|smind-sections|puco-sections-blocks|xo-sections|flexi-sections)\//]
    ];
    function haystack() {
        var parts = [];
        try {
            Array.prototype.forEach.call(document.querySelectorAll('script[src], link[href]'), function (e) { parts.push(e.getAttribute('src') || e.getAttribute('href') || ''); });
            var w = document.createTreeWalker(document.documentElement, 128 , null), c, n = 0;
            while ((c = w.nextNode()) && n < 4000) { n++; if (c.data.indexOf('shopify://apps/') !== -1) { parts.push(c.data.slice(0, 300)); } }
        } catch (e) { }
        return parts.join('\n');
    }
    function builders(h) {
        var out = [];
        BUILDERS.forEach(function (b) { if (b[1].test(h) && out.length < 6) { out.push(b[0]); } });
        return out.sort().join(',');
    }
    function pageShape() {
        try {
            if (quietPage() || !/^product(\.|$)/.test(String(BOOT.pageType || ''))) { return false; }
            var k = 'hb:sfb:ps';
            if (ss(k)) { return false; }
            ss(k, '1');
            if (!(rnd() < PS_SAMPLE)) { return false; }
            var std = typeof window.HB_pageHasProductForm === 'function' ? !!window.HB_pageHasProductForm(document) : !!document.querySelector('form[action*="/cart/add"]');
            return send('page_shape', { form: std ? 'std' : 'none', builders: builders(haystack()) });
        } catch (e) { return false; }
    }
    var MSG = '#moose__error-container-default, .moose__error-container, .moose-fb__row-error, [role="alert"], [aria-live="assertive"], .product-form__error-message, .product-form__error-message-wrapper, .form__message, .form-message--error, .errors, .cart-error, .hb-cg-note';
    function messages() {
        var out = [];
        try {
            var els = document.querySelectorAll(MSG);
            for (var i = 0; i < els.length; i++) { var t = String(els[i].textContent || '').trim(); if (t !== '' && visible(els[i])) { out.push(t.slice(0, 80)); } }
        } catch (e) { out.push('?'); }
        return out.join('|');
    }
    function pageState() {
        try {
            return [String(window.location.href), String(document.body && document.body.className), String(document.documentElement.className),
                document.querySelectorAll('dialog[open], [role="dialog"]:not([aria-hidden="true"]), [aria-modal="true"]').length].join('\n');
        } catch (e) { return '?'; }
    }
    var OURS = '[id^="moose-"], [class*="moose-"], .hb-cp, .hb-box, .hb-sticky, .happybundle-sticky';
    function addButton(t) {
        var b = t && t.closest && t.closest('button, input[type="submit"], [role="button"]');
        if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') { return null; }
        if (b.closest('shopify-payment-button, .shopify-payment-button, [class*="quantity"], quantity-input')) { return null; }
        if (b.hasAttribute('aria-haspopup') || b.hasAttribute('aria-expanded') || b.hasAttribute('aria-controls')) { return null; }
        if (b.closest(OURS)) { return null; }
        var f = b.closest('form[action*="/cart/add"]');
        var named = String(b.className || '') + ' ' + String(b.id || '');
        var addish = b.name === 'add' || String(b.getAttribute('type') || '').toLowerCase() === 'submit' || /(^|[-_ ])(add[-_]?to[-_]?cart|addtocart|atc)([-_ ]|$)/i.test(named);
        return f && addish ? { btn: b, form: f } : null;
    }
    function silentVerdict(i) {
        if (left || silentSent) { return null; }
        if (mut.open > 0 || mut.okAt >= i.at || (own && own.at >= i.at && own.done)) { return null; }
        if (messages() !== i.msgs || pageState() !== i.state) { return null; }
        var via = own && own.at >= i.at ? 'own' : 'theme';
        var outcome = mut.failAt >= i.at ? (mut.failStatus >= 400 && mut.failStatus < 500 ? 'refused' : 'error') : 'none';
        return { kind: i.kind, outcome: outcome, via: via, offer: i.offer };
    }
    var SILENT_CHECKS = [0.15, 0.4, 1];
    window.addEventListener('click', function (e) {
        try {
            if (silentSent || quietPage() || !drawn()) { return; }
            var a = addButton(e.target);
            if (!a) { return; }
            if (typeof a.form.checkValidity === 'function' && !a.form.checkValidity()) { return; }
            var sel = shownSelection() || {};
            var i = { at: now(), kind: sel.kind || 'none', offer: sel.offer || '', msgs: messages(), state: pageState(), gone: false };
            SILENT_CHECKS.forEach(function (f, n) {
                setTimeout(function () {
                    try {
                        if (i.gone) { return; }
                        var v = silentVerdict(i);
                        if (!v) { i.gone = true; return; }
                        if (n === SILENT_CHECKS.length - 1) { silentSent = true; send('silent_add', v); }
                    } catch (x) { i.gone = true; }
                }, Math.round(SILENT_WAIT * f));
            });
        } catch (x) { }
    }, true);
    window.HB_beacons = {
        noDelay: noDelay,
        sent: function () { return log.slice(); },
        checked: function () { return checked; },
        snapshot: function () { return snap; },
        renderedKeyAt: renderedKeyAt,
        scrub: scrub,
        callerHost: callerHost,
        reportError: window.HB_reportError,
        notRendered: notRendered,
        shownSelection: shownSelection,
        priceVerdict: priceVerdict,
        silentVerdict: silentVerdict,
        pageShape: pageShape,
        builders: builders
    };
    var start = function () { setTimeout(identity, typeof T.delay === 'number' ? T.delay : 3000); setTimeout(notRendered, NR_WAIT); setTimeout(pageShape, NR_WAIT); };
    if (document.readyState === 'complete') { start(); } else { window.addEventListener('load', start); }
})();
