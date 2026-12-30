(function () {
    'use strict';
    if (typeof window === 'undefined' || window.HB_QA) { return; }
    var QA = window.HB_QA = {};
    var STRIP = 'hb-qa';
    var cache = {};
    var lastTrigger = null;
    function boot() { return window.HB_BOOT || {}; }
    function log() { try { if (typeof consoleLog === 'function') { consoleLog.apply(null, arguments); } } catch (e) { } }
    function bundleIds() {
        var list = boot().bundleProducts;
        return Array.isArray(list) ? list.map(String) : [];
    }
    function isBundle(pid) {
        return !!pid && bundleIds().indexOf(String(pid)) !== -1;
    }
    var CARD = 'product-card, .product-card, .card-wrapper, .product-card-wrapper, .card, .grid__item, .product-item, .product-grid-item, li';
    var CARD_ONLY = 'product-card, .product-card, .card-wrapper, .product-card-wrapper';
    var POPUP = 'dialog, [role="dialog"], [aria-modal="true"], quick-add-modal, quick-add-dialog, .quick-add-modal, [class*="quick-view"], [class*="quickview"], [class*="quick-shop"], [id^="quick-add-modal"]';
    function pidFromIds(root) {
        var el = root && root.querySelector && root.querySelector('[id^="CardLink-"], [id^="title-"], [id^="StandardCardNoMediaLink-"]');
        var m = el && /-(\d{6,})$/.exec(el.id);
        return m ? m[1] : null;
    }
    function pidOf(el) {
        if (!el || !el.closest) { return null; }
        var form = el.tagName === 'FORM' ? el : (el.form || el.closest('form'));
        var inp = form && form.querySelector('input[name="product-id"]');
        if (inp && inp.value) { return String(inp.value); }
        var holder = el.closest('[data-product-id]');
        if (holder) { return String(holder.getAttribute('data-product-id')); }
        var card = el.closest(CARD);
        return card ? pidFromIds(card) : null;
    }
    function urlOf(el) {
        if (!el || !el.closest) { return null; }
        var own = el.closest('[data-product-url]');
        if (own && own.getAttribute('data-product-url')) { return own.getAttribute('data-product-url'); }
        var card = el.closest(CARD) || el.closest(POPUP);
        var a = card && card.querySelector('a[href*="/products/"]:not(.hb-il)');
        if (a) { return a.getAttribute('href'); }
        var link = el.closest('a[href*="/products/"]:not(.hb-il)');
        return link ? link.getAttribute('href') : null;
    }
    function productPath(url) {
        if (!url) { return null; }
        try {
            var u = new URL(url, window.location.href);
            if (u.origin !== window.location.origin || !/\/products\/[^/]+/.test(u.pathname)) { return null; }
            var p = u.pathname.replace(/\/+$/, '');
            var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
            if (root !== '/' && p.indexOf('/products/') === 0) { p = root + p.slice(1); }
            return p;
        } catch (e) { return null; }
    }
    function isOwnPageForm(form, pid) {
        var p = boot().product;
        return !!(p && String(p.id) === String(pid) && !form.closest(POPUP));
    }
    function go(url, why) {
        var path = productPath(url);
        if (!path) { return false; }
        log('[happybundle] quick add: ' + why + ', sending the shopper to ' + path);
        QA.navigate(path);
        return true;
    }
    QA.navigate = function (path) { window.location.assign(path); };
    function popupPath(form, pid) {
        if (lastTrigger && Date.now() - lastTrigger.at < 60000 && (!lastTrigger.pid || String(lastTrigger.pid) === String(pid))) { return lastTrigger.path; }
        return productPath(urlOf(form));
    }
    function isFeaturedForm(form) {
        return typeof window.HB_featuredForms === 'function' && window.HB_featuredForms(document).indexOf(form) !== -1;
    }
    function featuredDrawn(form) {
        var f = window.HB_FEATURED;
        return !!(f && f.state === 'drawn' && f.root && f.root.contains(form) && f.root.querySelector('#moose-fb__container, #moose-fb__container-default'));
    }
    function bootText(key) {
        var all = boot().translations || {};
        var t = all[Object.keys(all)[0]] || {};
        return (typeof t[key] === 'string' && t[key] !== '') ? t[key] : key;
    }
    function featuredNote(form) {
        var root = typeof window.HB_featuredRoot === 'function' ? window.HB_featuredRoot(form) : form.parentElement;
        var path = typeof window.HB_featuredPath === 'function' ? window.HB_featuredPath(root) : null;
        var note = form.querySelector('.hb-featured-note');
        if (!note) {
            note = document.createElement('p');
            note.className = 'hb-featured-note';
            note.setAttribute('role', 'alert');
            note.style.cssText = 'margin:8px 0 0;font-size:14px;line-height:1.4';
            form.appendChild(note);
        }
        note.textContent = bootText('Select a variant to add the bundle') + (path ? ' ' : '');
        if (path) {
            var a = document.createElement('a');
            a.href = path;
            a.textContent = bootText('See bundle offers');
            note.appendChild(a);
        }
        log('[happybundle] quick add: featured bundle add stopped (widget not drawn here)');
    }
    QA.featuredNote = featuredNote;
    function routeBundle(e, form, control) {
        var pid = pidOf(control || form);
        if (!isBundle(pid) || isOwnPageForm(form, pid)) { return false; }
        if (isFeaturedForm(form)) {
            if (featuredDrawn(form)) { return false; }
            e.preventDefault();
            e.stopImmediatePropagation();
            featuredNote(form);
            return true;
        }
        var url = form.closest(POPUP) ? popupPath(form, pid) : (urlOf(control || form) || urlOf(form));
        if (!productPath(url)) { return false; }
        e.preventDefault();
        e.stopImmediatePropagation();
        go(url, 'bundle product ' + pid + ' added outside its page');
        return true;
    }
    function addForm(el) {
        var form = el && (el.form || (el.closest && el.closest('form')));
        return form && /\/cart\/add/.test(form.getAttribute('action') || '') ? form : null;
    }
    function isSubmitControl(el) {
        if (!el || !el.closest) { return null; }
        var b = el.closest('button, input[type="submit"]');
        if (!b) { return null; }
        var type = (b.getAttribute('type') || 'submit').toLowerCase();
        return type === 'submit' ? b : null;
    }
    window.addEventListener('click', function (e) {
        rememberTrigger(e.target);
        var btn = isSubmitControl(e.target);
        var form = btn && addForm(btn);
        if (form) { routeBundle(e, form, btn); return; }
        var bulk = e.target && e.target.closest && e.target.closest('quick-add-bulk');
        if (bulk && e.target.closest('button, input')) {
            var pid = pidOf(bulk);
            if (isBundle(pid) && urlOf(bulk)) { e.preventDefault(); e.stopImmediatePropagation(); go(urlOf(bulk), 'bundle product ' + pid + ' from a bulk card'); }
        }
    }, true);
    window.addEventListener('submit', function (e) {
        var form = e.target;
        if (!form || form.tagName !== 'FORM' || !/\/cart\/add/.test(form.getAttribute('action') || '')) { return; }
        routeBundle(e, form, e.submitter || null);
    }, true);
    window.addEventListener('change', function (e) {
        var bulk = e.target && e.target.closest && e.target.closest('quick-add-bulk');
        if (!bulk) { return; }
        var pid = pidOf(bulk);
        if (isBundle(pid) && urlOf(bulk)) { e.stopImmediatePropagation(); go(urlOf(bulk), 'bundle product ' + pid + ' from a bulk card'); }
    }, true);
    function rememberTrigger(target) {
        if (!target || !target.closest || target.closest('.' + STRIP)) { return; }
        start();
        var url = urlOf(target), path = productPath(url);
        if (!path || target.closest(POPUP)) { return; }
        lastTrigger = { path: path, pid: pidOf(target), at: Date.now() };
        if (target.closest('quick-add-component, modal-opener, quick-add-bulk, [data-quick-add], .quick-add, [class*="quick-add"], [class*="quick-view"], [class*="quickview"]')) { load(path); }
    }
    ['pointerdown', 'touchstart', 'focusin'].forEach(function (type) {
        window.addEventListener(type, function (e) { rememberTrigger(e.target); }, { capture: true, passive: true });
    });
    function submitOf(form) {
        var own = form.querySelector('button[type="submit"], button[name="add"], input[type="submit"], button:not([type])');
        if (own) { return own; }
        var fid = String(form.getAttribute('id') || '').replace(/["\\]/g, '');
        return fid ? document.querySelector('[form="' + fid + '"][type="submit"], button[form="' + fid + '"]:not([type="button"])') : null;
    }
    function isOpen(box) {
        if (box.closest('[open]')) { return true; }
        if (box.closest('[hidden], [aria-hidden="true"]')) { return false; }
        return !!(box.getClientRects && box.getClientRects().length && box.offsetWidth > 0);
    }
    function isPopupForm(form) {
        var box = form.parentElement && form.parentElement.closest(POPUP);
        if (box && box.closest(CARD_ONLY) && !box.matches('dialog, [role="dialog"], [aria-modal="true"], quick-add-modal, quick-add-dialog')) { return false; }
        if (!box || !submitOf(form)) { return false; }
        if (form.closest('cart-drawer, cart-drawer-component, cart-notification, [id^="CartDrawer"], [class*="cart-drawer"]')) { return false; }
        return isOpen(box);
    }
    QA.popupForms = function (root) {
        var out = [];
        (root || document).querySelectorAll('form[action*="/cart/add"]').forEach(function (f) { if (isPopupForm(f)) { out.push(f); } });
        return out;
    };
    function quantityOf(form) {
        var q = form.querySelector('input[name="quantity"]:not([type="hidden"])');
        if (q) { return q; }
        var fid = String(form.getAttribute('id') || '').replace(/["\\]/g, '');
        if (fid) {
            q = document.querySelector('input[name="quantity"][form="' + fid + '"]:not([type="hidden"])');
            if (q) { return q; }
        }
        var box = form.closest(POPUP);
        var qs = box ? box.querySelectorAll('input[name="quantity"]:not([type="hidden"])') : [];
        return qs.length === 1 ? qs[0] : null;
    }
    function variantOf(form) {
        var v = form.querySelector('input[name="id"], select[name="id"]');
        return v ? String(v.value) : null;
    }
    function extract(html) {
        var m = /<script[^>]*\bid="hb-data"[^>]*>([\s\S]*?)<\/script>/.exec(html || '');
        if (!m) { return null; }
        try {
            var data = (function (d) { return typeof d === 'string' ? JSON.parse(d.replace(/<!--[\s\S]*?-->/g, '')) : d; })(JSON.parse(m[1].replace(/<!--[\s\S]*?-->/g, '')));
            if (!data || data.v !== 2) { return null; }
            var w = /<script[^>]*\bid="hb-plain-own"[^>]*>([\s\S]*?)<\/script>/.exec(html);
            if (w && data.product) { try { data.owns = JSON.parse('{' + JSON.parse(w[1]) + '}'); data.own = data.owns['p' + data.product.id]; } catch (e) { } }
            return data;
        } catch (e) { return null; }
    }
    function ownsPlain(data, offer, variantId) {
        if (!Array.isArray(data.own) || (offer.tg && offer.tg.cd)) { return true; }
        var first = data.own.filter(function (e) { return Array.isArray(e) && (!variantId || !(e[1] || []).length || e[1].map(String).indexOf(String(variantId)) !== -1); })[0];
        return !!first && String(first[0]) === String(offer.id);
    }
    QA.extract = extract;
    function prepare(data) {
        if (!data || !data.offers) { return data; }
        ['fb', 'vd', 'addon'].forEach(function (k) {
            var list = data.offers[k];
            if (!Array.isArray(list)) { data.offers[k] = []; return; }
            var seen = {};
            data.offers[k] = list.filter(function (o) {
                if (!o || !o.x) { return true; }
                var arms = list.filter(function (p) { return p && p.x === o.x; });
                var keep = arms.filter(function (p) { return String(p.xv).toUpperCase() === 'A'; })[0] || arms[0];
                if (keep !== o || seen[o.x]) { return false; }
                seen[o.x] = true;
                return true;
            });
        });
        var viewer = boot().viewer;
        ['fb', 'vd', 'addon'].forEach(function (k) {
            if (k === 'addon') { data.offers[k] = data.offers[k].map(function (o) { return inCartFilter(o, viewer); }).filter(function (o) { return !!o; }); }
            data.offers[k] = data.offers[k].filter(function (o) { return allows(o && o.tg, viewer, k === 'addon' && o && o.product && !(Array.isArray(o.products) && o.products.length > 1) ? o.product.pid : null); });
        });
        return data;
    }
    function HB_codeTag(code) {
        var t = String((window.Shopify && window.Shopify.shop) || '').toLowerCase() + ':' + String(code || '').trim().toUpperCase();
        var h = function (x) {
            for (var i = 0; i < t.length; i++) { x = Math.imul((x ^ (t.charCodeAt(i) & 255)) >>> 0, 16777619) >>> 0; }
            return ('0000000' + x.toString(16)).slice(-8);
        };
        return h(2166136261) + h((2166136261 ^ 0x5bd1e995) >>> 0);
    }
    function HB_viewerHasCode(viewer, tag) {
        var codes = [];
        var push = function (c) { String(c || '').split(',').forEach(function (x) { x = x.trim(); if (x) { codes.push(x); } }); };
        ((viewer && Array.isArray(viewer.codes)) ? viewer.codes : []).forEach(push);
        ((viewer && Array.isArray(viewer.live)) ? viewer.live : []).forEach(push);
        try {
            var m = /(?:^|;\s*)discount_code=([^;]*)/.exec(document.cookie || '');
            if (m) { push(decodeURIComponent(m[1])); }
        } catch (e) { }
        return codes.some(function (c) { return HB_codeTag(c) === tag; });
    }
    function allows(tg, viewer, addonPid) {
        if (!tg) { return true; }
        if (tg.cd && !HB_viewerHasCode(viewer, tg.cd)) { return false; }
        var c = viewer && viewer.customer;
        var tags = (c && Array.isArray(c.tags) ? c.tags : []).map(function (t) { return String(t).toLowerCase(); });
        var has = function (t) { return tags.indexOf(String(t).toLowerCase()) !== -1; };
        if (tg.fo && c && Number(c.orders) > 0) { return false; }
        if (tg.ta && tg.ta.length && !tg.ta.some(has)) { return false; }
        if (tg.tn && tg.tn.some(has)) { return false; }
        var cc = viewer && viewer.country ? String(viewer.country) : '';
        if (tg.nb && viewer && viewer.b2b) { return false; }
        if (tg.ob && !(viewer && viewer.b2b === true)) { return false; }
        if (tg.ci && tg.ci.length && tg.ci.indexOf(cc) === -1) { return false; }
        if (tg.co && tg.co.indexOf(cc) !== -1) { return false; }
        if (tg.hic && addonPid && viewer && Array.isArray(viewer.cart) && viewer.cart.map(String).indexOf(String(addonPid)) !== -1) { return false; }
        return true;
    }
    QA.allows = allows;
    QA.codeTag = HB_codeTag;
    function inCartFilter(o, viewer) {
        var refs = o && Array.isArray(o.products) && o.products.length > 1 ? o.products : null;
        if (!refs || !o.tg || !o.tg.hic) { return o; }
        var cart = viewer && Array.isArray(viewer.cart) ? viewer.cart.map(String) : [];
        var keep = refs.filter(function (r) { return r && cart.indexOf(String(r.pid)) === -1; });
        if (keep.length === refs.length) { return o; }
        if (!keep.length) { return null; }
        var c = {};
        for (var key in o) { if (Object.prototype.hasOwnProperty.call(o, key)) { c[key] = o[key]; } }
        c.product = keep[0];
        if (keep.length > 1) { c.products = keep; } else { delete c.products; }
        return c;
    }
    QA.inCartFilter = inCartFilter;
    function liveCodes() {
        if (typeof window.HB_liveCodes === 'function') { return window.HB_liveCodes(); }
        if (!window.HB_liveCodesP) {
            var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
            window.HB_liveCodesP = fetch(root + 'cart.js', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
                .then(function (r) { if (!r || !r.ok) { throw 0; } return r.json(); })
                .then(function (cart) { return (cart && Array.isArray(cart.discount_codes) ? cart.discount_codes : []).map(function (c) { return String((c && c.code) || ''); }).filter(Boolean); }, function () { return []; });
        }
        return window.HB_liveCodesP;
    }
    function withCodes(data) {
        var viewer = boot().viewer;
        var unseen = !!(data && data.offers && viewer && !Array.isArray(viewer.live) && Array.isArray(viewer.cart) && viewer.cart.length) && ['fb', 'vd', 'addon'].some(function (k) {
            return (Array.isArray(data.offers[k]) ? data.offers[k] : []).some(function (o) { return !!(o && o.tg && o.tg.cd && !HB_viewerHasCode(viewer, o.tg.cd)); });
        });
        if (!unseen) { return Promise.resolve(data); }
        return liveCodes().then(function (codes) { if (!Array.isArray(viewer.live)) { viewer.live = codes || []; } return data; });
    }
    QA.withCodes = withCodes;
    function load(path) {
        if (!path) { return Promise.resolve(null); }
        if (!cache[path]) {
            cache[path] = fetch(path, { credentials: 'same-origin', headers: { accept: 'text/html' } })
                .then(function (r) { return r.ok ? r.text() : ''; })
                .then(function (html) { return withCodes(extract(html)); })
                .then(function (data) { return prepare(data); })
                .catch(function () { return null; });
        }
        return cache[path];
    }
    QA.load = load;
    function tr(data, key) {
        var t = (data && data.cfg && data.cfg.t) || {};
        return (typeof t[key] === 'string' && t[key] !== '') ? t[key] : key;
    }
    function esc(s) {
        return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }
    function money(cents, data) {
        var amount = Math.round(cents) / 100;
        try {
            if (typeof shopFormatCurrency === 'function') { return shopFormatCurrency(amount, (data && data.market && data.market.money_format) || '${{amount}}'); }
        } catch (e) { }
        return amount.toFixed(2);
    }
    function localCents(value, data) {
        var n = Number(value);
        if (!isFinite(n)) { return 0; }
        var shop = data && data.cfg && data.cfg.shop_currency, active = data && data.market && data.market.currency;
        var rate = window.Shopify && window.Shopify.currency ? Number(window.Shopify.currency.rate) : NaN;
        if (shop && active && shop !== active && isFinite(rate) && rate > 0) { n = n * rate; }
        return Math.round(n * 100);
    }
    function pctMode(data) {
        if (typeof window.HB_pctMode === 'function') { return window.HB_pctMode(data); }
        var o = data && data.offers && data.offers.vd && data.offers.vd[0];
        if (o && o.rounding === 'total') { return 'total'; }
        var cur = String((data && data.market && data.market.currency) || '').toUpperCase();
        var noCents = ['BIF', 'CLP', 'DJF', 'GNF', 'HUF', 'IDR', 'ISK', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'TWD', 'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF', 'KWD', 'BHD', 'OMR', 'JOD', 'TND'];
        return o && o.rounding === 'floor' && noCents.indexOf(cur) < 0 ? 'floor' : false;
    }
    function tierCents(unit, tier, data) {
        var n = Math.max(1, parseInt(tier.requiredItems, 10) || 1);
        var without = unit * n, withD = without, v = Number(tier.discountValue) || 0;
        switch (tier.discountType) {
            case 'percentage_discount': withD = pctMode(data) === 'total'
                ? without - Math.floor((without * Math.round(v * 10000) + 500000) / 1000000)
                : (pctMode(data) === 'floor' ? n * (unit - Math.floor(unit * Math.round(v * 10000) / 1000000))
                : n * Math.floor((unit * Math.round((100 - v) * 10000) + 500000) / 1000000)); break;
            case 'fixed_discount': withD = without - localCents(v, data); break;
            case 'set_price': withD = Math.min(without, localCents(v, data)); break;
            case 'free_units': withD = without - unit * Math.max(0, Math.min(n, parseInt(v, 10) || 0)); break;
            case 'percent_after_first': withD = unit + (n - 1) * (pctMode(data) === 'floor' ? unit - Math.floor(unit * Math.round(v * 10000) / 1000000)
                : Math.floor((unit * Math.round((100 - v) * 10000) + 500000) / 1000000)); break;
        }
        return [without, Math.max(0, withD)];
    }
    QA.tierCents = tierCents;
    function hbLatn(l) {
        try { return new Intl.NumberFormat(l).resolvedOptions().numberingSystem === 'latn' ? l : String(l) + '-u-nu-latn'; } catch (e) { return l; }
    }
    function hbPct(v, data) {
        var l = (data && data.market && data.market.locale) || (window.Shopify && window.Shopify.locale) || document.documentElement.lang || 'en';
        try { return new Intl.NumberFormat(hbLatn(l), { style: 'percent', maximumFractionDigits: 2 }).format((Number(v) || 0) / 100); } catch (e) { return String(Number(v) || 0) + '%'; }
    }
    function moneyHtml(s) { return typeof HB_moneyHtml === 'function' ? HB_moneyHtml(s) : esc(s); }
    function mcls(c) { return typeof HB_moneyCls === 'function' ? HB_moneyCls(c) : c; }
    function savingHtml(tier, data, unit, p, vid) {
        var s = savingText(tier, data, unit, true), n = Math.max(1, parseInt(tier.requiredItems, 10) || 1), pay = s && cart ? payOf(data, p.all || p.tiers, unit, n, p.packs, vid) : null;
        if (pay && pay.withD > pay.alone && pay.without > pay.alone) {
            var isMoney = typeof s === 'object', saves = HB_trueSaving(pay.without - pay.alone, pay.without - pay.withD, isMoney, n, data);
            if (!saves) { return ''; }
            if (isMoney) { s.money = money(saves, data); }
        }
        return typeof s === 'object' ? esc(s.tpl).split('{discount}').join(moneyHtml(s.money)) : esc(s);
    }
    function savingText(tier, data, unit, html) {
        var v = Number(tier.discountValue) || 0;
        if (tier.discountType === 'free_units' && v > 0) { return tr(data, '{free} free').replace('{free}', String(parseInt(v, 10))); }
        var st = (data && data.cfg && data.cfg.style) || {};
        if (st.vdSaving === 'hidden') { return ''; }
        if (tier.discountType === 'percentage_discount' && v > 0) {
            var qe = typeof HB_roundEnding === 'function' && typeof HB_roundPay === 'function' ? HB_roundEnding(data && data.offers && data.offers.vd && data.offers.vd[0], data) : null;
            if (qe !== null && unit > 0) {
                var pc = tierCents(unit, tier, data), paid = HB_roundPay(pc[1], pc[0], qe);
                if (!(pc[0] > paid)) { return ''; }
                var real = Math.floor(100 * (pc[0] - paid) / pc[0]);
                return tr(data, 'Save {discount}').replace('{discount}', real >= 1 ? hbPct(real, data) : '<' + hbPct(1, data));
            }
            return tr(data, 'Save {discount}').replace('{discount}', hbPct(v, data));
        }
        if (tier.discountType === 'fixed_discount' || tier.discountType === 'set_price' || tier.discountType === 'percent_after_first') {
            var p = tierCents(unit, tier, data), off = p[0] - p[1];
            if (typeof HB_wholeSaving === 'function') { off = Math.round(Number(HB_wholeSaving(off / 100, data)) * 100); }
            if (!(off > 0)) { return ''; }
            return html ? { tpl: tr(data, 'Save {discount}'), money: money(off, data) } : tr(data, 'Save {discount}').replace('{discount}', money(off, data));
        }
        return '';
    }
    QA.savingText = savingText;
    QA.tierName = tierName;
    function tierName(tier, data) {
        var n = Math.max(1, parseInt(tier.requiredItems, 10) || 1), own = tier.translation || {};
        if (tier.discountType === 'free_units') {
            var name = [data && data.market && data.market.locale, (data && data.cfg && data.cfg.primary_locale) || 'en', 'en'].map(function (l) { return String((own[l] && own[l].name) || '').trim(); }).filter(Boolean)[0];
            if (!name || name.indexOf('{free}') !== -1 || name.indexOf('{item}') !== -1) { n = Math.max(1, n - (parseInt(tier.discountValue, 10) || 0)); }
        }
        return tr(data, 'Buy {count}').replace('{count}', String(n));
    }
    function plan(data, variantId) {
        if (!data || !data.offers || !data.product) { return null; }
        var vd = data.offers.vd[0] || null, fb = data.offers.fb, addons = data.offers.addon;
        if (vd && vd.perItem) { vd = null; }
        var only = vd && vd.scope && vd.scope.variants && vd.scope.variants[String(data.product.id)];
        if (Array.isArray(only) && variantId && only.map(String).indexOf(String(variantId)) === -1) { vd = null; }
        var tiers = null, all = null, dropped = false;
        if (vd && Array.isArray(vd.tiers) && !vd.builder && boot().vdAuto !== false && !(vd.perso && vd.perso.required) && ownsPlain(data, vd, variantId)) {
            var given = typeof HB_tiersFor === 'function' ? HB_tiersFor(vd.tiers, []) : vd.tiers;
            var usable = vd.tiers.filter(function (t) { return t && !t.gift && (!t.giftChoice || given.indexOf(t) !== -1); });
            dropped = usable.length !== vd.tiers.length;
            if (usable.length > 1) {
                var byCount = function (a, b) { return (parseInt(a.requiredItems, 10) || 1) - (parseInt(b.requiredItems, 10) || 1); };
                tiers = usable.sort(byCount);
                all = given === vd.tiers ? tiers : given.sort(byCount);
            }
        }
        var more = fb.length > 0 || addons.length > 0 || (vd && (!tiers || dropped || !!vd.perso));
        if (!tiers && !more) { return null; }
        return { tiers: tiers, all: all, link: !!more, packs: tiers && vd.repeat === true ? { on: true, tiers: vd.tiers } : null };
    }
    QA.plan = plan;
    function unitCents(data, variantId) {
        var vs = (data.product && data.product.variants) || [];
        var v = vs.filter(function (x) { return String(x.id) === String(variantId); })[0] || vs.filter(function (x) { return x.available; })[0] || vs[0];
        return v ? Number(v.price) || 0 : 0;
    }
    function render(data, p, form, path) {
        var variantId = variantOf(form);
        var unit = unitCents(data, variantId);
        var qty = quantityOf(form);
        var current = qty ? (parseInt(qty.value, 10) || 1) : 1;
        var html = '<div class="' + STRIP + '" data-hb-qa="' + esc(String(data.product.id)) + '" data-hb-variant="' + esc(variantId || '') + '">';
        if (p.tiers && qty) {
            html += '<div class="hb-qa__tiers" role="group" aria-label="' + esc(tr(data, 'Bundle & Save')) + '">';
            p.tiers.forEach(function (t) {
                var n = Math.max(1, parseInt(t.requiredItems, 10) || 1);
                var save = savingHtml(t, data, unit, p, variantId);
                var max = parseInt(qty.getAttribute('max'), 10);
                var off = isFinite(max) && max > 0 && n > max;
                html += '<button type="button" class="hb-qa__tier" data-hb-qty="' + n + '" aria-pressed="' + (n === current ? 'true' : 'false') + '"' + (off ? ' disabled' : '') + '>'
                    + '<span class="hb-qa__buy">' + esc(tierName(t, data)) + '</span>'
                    + (save ? '<span class="hb-qa__save">' + save + '</span>' : '')
                    + '</button>';
            });
            html += '</div>';
            html += '<div class="hb-qa__total" aria-live="polite">' + totalHtml(data, p.all || p.tiers, unit, current, p.packs, variantId) + '</div>';
        }
        if (p.link) {
            html += '<a class="hb-qa__link" href="' + esc(path) + '">' + esc(tr(data, 'See bundle offers')) + ' <span aria-hidden="true">&rarr;</span></a>';
        }
        return html + '</div>';
    }
    var cart = null, reads = 0;
    function readCart() {
        var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/', my = ++reads;
        var hide = function (on) { if (my === reads) { document.querySelectorAll('.' + STRIP).forEach(function (s) { s.classList.toggle('hb-qa--wait', on); }); } };
        hide(true);
        setTimeout(hide, 2000, false);
        fetch(root + 'cart.js', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } }).then(function (r) { return r.json(); }).then(function (c) {
            if (my !== reads) { return; }
            cart = c;
            document.querySelectorAll('.' + STRIP).forEach(function (s) { if (s.__hbSync) { s.__hbSync(); } });
        }).catch(function () { }).then(function () { hide(false); });
    }
    function watchCart() {
        readCart();
        if (watchCart.on) { return; }
        watchCart.on = true;
        document.addEventListener('visibilitychange', function () { if (!document.hidden && document.querySelector('.hb-qa__total')) { readCart(); } });
        try {
            new window.PerformanceObserver(function (l) {
                if (document.querySelector('.hb-qa__total') && l.getEntries().some(function (e) { return /\/cart\/(add|change|update|clear)(\.js)?$/.test(String(e.name || '').split(/[?#]/)[0]); })) { readCart(); }
            }).observe({ type: 'resource', buffered: false });
        } catch (e) { }
    }
    function withCart(data, unit, qty, alone, vid) {
        var offer = data && data.offers && data.offers.vd && data.offers.vd[0];
        if (!cart || !vid || !offer || typeof HB_addPay !== 'function') { return alone; }
        var pid = String(data.product.id), own = {}, af = HB_vdAf(offer, pid, data, function (v) { return localCents(v, data) / 100; });
        Object.keys(data.owns || {}).forEach(function (k) { own[k] = data.owns[k]; });
        if (offer.tg && offer.tg.cd) { own['p' + pid] = [[offer.id, []]]; }
        var xe = HB_extraEach(offer, data);
        if (xe) { af.xe = [xe[0], Math.max(1, localCents(offer.extraEach, data)) / 100]; }
        var units = [];
        for (var i = 0; i < qty; i++) { units.push({ id: vid, price: unit / 100, pid: pid }); }
        return HB_addPay(af, units, HB_vdCartUnits(cart, af, own), alone, { pastTop: HB_pastTopQty(offer), roundEnd: HB_roundEnding(offer, data), mode: pctMode(data), plain: true });
    }
    function payOf(data, tiers, unit, qty, packs, vid) {
        var reached = null;
        tiers.forEach(function (t) { if ((parseInt(t.requiredItems, 10) || 1) <= qty) { reached = t; } });
        if (!reached || !unit) { return null; }
        var n = Math.max(1, parseInt(reached.requiredItems, 10) || 1);
        var without = unit * qty, withD, top;
        var pool = packs && typeof HB_packTiersOf === 'function' ? HB_packTiersOf(packs.tiers, reached) : (packs && packs.tiers);
        var plan = packs && typeof HB_packPlan === 'function' && HB_packsApply(packs.on, pool, qty)
            ? HB_packPlan([{ unit: unit / 100, qty: qty }], HB_packTiers(pool, function (v) { return localCents(Number(v) || 0, data) / 100; }, qty))
            : null;
        var xeQ = !plan && typeof HB_extraEach === 'function' ? HB_extraEach(data && data.offers && data.offers.vd && data.offers.vd[0], data) : null;
        if (xeQ && qty > xeQ[0] && n === xeQ[0] && ['set_price', 'fixed_discount', 'percentage_discount'].indexOf(reached.discountType) !== -1) {
            var tierPart = tierCents(unit, reached, data);
            var xeCents = Math.max(1, localCents(data.offers.vd[0].extraEach, data));
            withD = Math.max(0, tierPart[1]) + Math.min(unit, xeCents) * (qty - n);
        } else if (plan) {
            withD = without - plan.saving;
        } else if (reached.discountType === 'set_price') {
            withD = tierCents(unit, reached, data)[1] + unit * Math.max(0, qty - n);
        } else if (reached.discountType === 'percentage_discount' && (top = typeof HB_pastTopQty === 'function' ? HB_pastTopQty(data && data.offers && data.offers.vd && data.offers.vd[0]) : 0) && qty > top) {
            withD = tierCents(unit, { requiredItems: top, discountType: reached.discountType, discountValue: reached.discountValue }, data)[1] + unit * (qty - top);
        } else {
            withD = tierCents(unit, { requiredItems: qty, discountType: reached.discountType, discountValue: reached.discountValue }, data)[1];
        }
        var qaEnd = !plan && typeof HB_roundEnding === 'function' ? HB_roundEnding(data && data.offers && data.offers.vd && data.offers.vd[0], data) : null;
        if (qaEnd !== null) { withD = HB_roundPay(withD, without, qaEnd); }
        if (typeof HB_wholeSaving === 'function') { withD = without - Math.round(Number(HB_wholeSaving((without - withD) / 100, data)) * 100); }
        withD = Math.min(withD, without);
        return { without: without, alone: withD, withD: withCart(data, unit, qty, withD, vid) };
    }
    function totalHtml(data, tiers, unit, qty, packs, vid) {
        var pay = payOf(data, tiers, unit, qty, packs, vid);
        if (!pay) { return ''; }
        var without = pay.without, withD = pay.withD;
        if (withD >= without) { return '<span class="' + mcls('hb-qa__now') + '">' + esc(money(withD, data)) + '</span>'; }
        return '<s class="' + mcls('hb-qa__was') + '">' + esc(money(without, data)) + '</s> <span class="' + mcls('hb-qa__now') + '">' + esc(money(withD, data)) + '</span>';
    }
    QA.totalHtml = totalHtml;
    var CSS = ''
        + '.hb-qa{display:flex;flex-direction:column;gap:8px;margin:0 0 12px;width:100%;flex:1 0 100%;font:inherit;color:inherit;box-sizing:border-box}'
        + '.hb-qa *{box-sizing:border-box}'
        + '.hb-qa__tiers{display:flex;flex-wrap:wrap;gap:6px}'
        + '.hb-qa__tier{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:1px;min-height:44px;padding:6px 12px;'
        + 'border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:var(--happybundle-vd-radius,8px);font:inherit;font-size:13px;line-height:1.25;color:inherit;background:transparent;flex:1 1 0;min-width:72px}'
        + '.hb-qa__tier:hover{border-color:color-mix(in srgb,currentColor 55%,transparent)}'
        + '.hb-qa__tier:focus-visible{outline:2px solid var(--happybundle-vd-accent,currentColor);outline-offset:2px}'
        + '.hb-qa__tier[aria-pressed="true"]{border:2px solid var(--happybundle-vd-accent,currentColor);padding:5px 11px;background:color-mix(in srgb,var(--happybundle-vd-accent,currentColor) 8%,transparent)}'
        + '.hb-qa__tier[disabled]{opacity:.45;cursor:not-allowed}'
        + '.hb-qa__buy{font-weight:600}'
        + '.hb-qa__save{font-size:12px;color:var(--happybundle-vd-price-with-discount-color,#1a7f37)}'
        + '.hb-qa__total{font-size:13px;min-height:1.3em}'
        + '.hb-qa--wait .hb-qa__total,.hb-qa--wait .hb-qa__save{visibility:hidden}'
        + '.hb-qa__was{opacity:.6;margin-inline-end:4px}'
        + '.hb-qa__now{font-weight:600}'
        + '.hb-qa__link{font-size:13px;color:inherit;text-decoration:underline;text-underline-offset:2px;align-self:flex-start}'
        + ':is([dir="rtl"],[data-hb-rtl]) .hb-qa__link span{display:inline-block;transform:scaleX(-1)}';
    function styles() {
        if (document.getElementById('hb-qa-css')) { return; }
        var s = document.createElement('style');
        s.id = 'hb-qa-css';
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
    }
    function anchorOf(form) {
        var btn = submitOf(form);
        if (!btn || !form.contains(btn)) { return null; }
        var a = btn;
        while (a.parentElement && a.parentElement !== form) { a = a.parentElement; }
        return a.parentElement === form ? a : null;
    }
    function setQuantity(input, n) {
        var proto = Object.getPrototypeOf(input);
        var desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc && desc.set) { desc.set.call(input, String(n)); } else { input.value = String(n); }
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function bind(strip, form, data, p) {
        var qty = quantityOf(form);
        if (!qty || !p.tiers) { return; }
        var sync = function () {
            var n = parseInt(qty.value, 10) || 1;
            strip.querySelectorAll('.hb-qa__tier').forEach(function (b, i) {
                b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-hb-qty'), 10) === n));
                var save = savingHtml(p.tiers[i], data, unitCents(data, variantOf(form)), p, variantOf(form)), el = b.querySelector('.hb-qa__save');
                if (b.__hbSave === save) { return; }
                b.__hbSave = save;
                if (el) { el.remove(); }
                if (save) { b.insertAdjacentHTML('beforeend', '<span class="hb-qa__save">' + save + '</span>'); }
            });
            var total = strip.querySelector('.hb-qa__total');
            if (total) { total.innerHTML = totalHtml(data, p.all || p.tiers, unitCents(data, variantOf(form)), n, p.packs, variantOf(form)); }
        };
        strip.querySelectorAll('.hb-qa__tier').forEach(function (b, i) { b.__hbSave = savingHtml(p.tiers[i], data, unitCents(data, variantOf(form)), p, variantOf(form)); });
        strip.addEventListener('click', function (e) {
            var b = e.target && e.target.closest && e.target.closest('.hb-qa__tier');
            if (!b || b.disabled) { return; }
            e.preventDefault();
            setQuantity(qty, parseInt(b.getAttribute('data-hb-qty'), 10) || 1);
            sync();
        });
        if (!qty.__hbQa) {
            qty.__hbQa = true;
            ['input', 'change'].forEach(function (t) { qty.addEventListener(t, function () { var s = form.querySelector('.' + STRIP); if (s && s.__hbSync) { s.__hbSync(); } }); });
        }
        strip.__hbSync = sync;
    }
    function decorate(form) {
        var pid = pidOf(form);
        if (!pid) { return Promise.resolve(false); }
        var path = popupPath(form, pid);
        if (!path) { return Promise.resolve(false); }
        return load(path).then(function (data) {
            if (!data || String(data.product && data.product.id) !== pid || !form.isConnected) { return false; }
            var variantId = variantOf(form);
            var existing = form.querySelector('.' + STRIP);
            if (existing && existing.getAttribute('data-hb-variant') === (variantId || '')) { return true; }
            var p = plan(data, variantId);
            if (existing) { existing.remove(); }
            if (!p) { return false; }
            if (p.tiers && !quantityOf(form)) { p = { tiers: null, link: true }; }
            var anchor = anchorOf(form);
            if (!anchor) { return false; }
            styles();
            var holder = document.createElement('div');
            holder.innerHTML = render(data, p, form, path);
            var strip = holder.firstChild;
            form.insertBefore(strip, anchor);
            bind(strip, form, data, p);
            if (p.tiers) {
                var row = strip.querySelector('.hb-qa__tiers');
                row.style.minHeight = window.getComputedStyle(row).height;
                watchCart();
            }
            return true;
        });
    }
    QA.decorate = decorate;
    var pending = false;
    function scan() {
        pending = false;
        return Promise.all(QA.popupForms().map(decorate));
    }
    QA.scan = scan;
    function schedule() {
        if (pending) { return; }
        pending = true;
        (window.requestAnimationFrame || setTimeout)(function () { scan(); });
    }
    var observer = null;
    function start() {
        if (observer || typeof MutationObserver !== 'function' || !document.body) { return; }
        observer = new MutationObserver(function (list) {
            for (var i = 0; i < list.length; i++) {
                var t = list[i].target;
                if (t && t.closest && t.closest('.' + STRIP)) { continue; }
                schedule();
                return;
            }
        });
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'aria-hidden', 'class', 'value'] });
        document.addEventListener('change', function (e) { if (e.target && e.target.closest && e.target.closest(POPUP)) { setTimeout(schedule, 50); } }, true);
    }
    QA.start = start;
})();
