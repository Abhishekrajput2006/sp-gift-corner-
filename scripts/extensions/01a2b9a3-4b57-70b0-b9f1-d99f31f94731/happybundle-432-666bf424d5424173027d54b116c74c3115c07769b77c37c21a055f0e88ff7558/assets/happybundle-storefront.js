(function() {
        const originalConsoleLog = console.log;
        Object.defineProperty(console, 'log', {
            set(value) {
                console.error('[happybundle] console.log was overwritten with:', value);
            },
            get() {
                return originalConsoleLog;
            },
            configurable: true
        });
    })();
    if (typeof window.consoleLog !== 'function') {
        window.consoleLog = function () { if (typeof shouldConsoleLog !== 'undefined' && shouldConsoleLog == true) { console.log.apply(console, arguments); } };
    }
    window.HB_consent = window.HB_consent || (function () {
        var listeners = [];
        var loading = false;
        var failed = false;
        function api() {
            var cp = window.Shopify && window.Shopify.customerPrivacy;
            return cp && typeof cp.analyticsProcessingAllowed === 'function' ? cp : null;
        }
        function notify() {
            listeners.slice().forEach(function (fn) { try { fn(); } catch (e) { } });
        }
        function load() {
            if (loading || api()) { return; }
            loading = true;
            try {
                if (window.Shopify && typeof window.Shopify.loadFeatures === 'function') {
                    window.Shopify.loadFeatures([{ name: 'consent-tracking-api', version: '0.1' }], function (err) {
                        if (err || !api()) { failed = true; }
                        notify();
                    });
                    setTimeout(function () { if (!api() && !failed) { failed = true; notify(); } }, 10000);
                    return;
                }
            } catch (e) { }
            failed = true;
            setTimeout(notify, 0);
        }
        function state(kind) {
            var cp = api();
            if (!cp) {
                if (failed) { return 'denied'; }
                load();
                return failed ? 'denied' : 'pending';
            }
            try {
                var ok = kind === 'marketing' ? cp.marketingAllowed() : cp.analyticsProcessingAllowed();
                if (ok) { return 'allowed'; }
                return unanswered(cp, kind) ? 'pending' : 'denied';
            } catch (e) { return 'denied'; }
        }
        function unanswered(cp, kind) {
            try {
                if (typeof cp.shouldShowBanner === 'function' && !cp.shouldShowBanner()) { return false; }
                if (typeof cp.currentVisitorConsent === 'function') {
                    var c = cp.currentVisitorConsent() || {};
                    return c[kind === 'marketing' ? 'marketing' : 'analytics'] === '';
                }
                if (typeof cp.getTrackingConsent === 'function') { return cp.getTrackingConsent() === 'no_interaction'; }
            } catch (e) { }
            return false;
        }
        function onChange(fn) { listeners.push(fn); }
        function when(kind, ms) {
            return new Promise(function (resolve) {
                var s = state(kind);
                if (s !== 'pending') { resolve(s === 'allowed'); return; }
                var done = false;
                var finish = function (v) { if (!done) { done = true; resolve(v); } };
                onChange(function () { var t = state(kind); if (t !== 'pending') { finish(t === 'allowed'); } });
                setTimeout(function () { finish(state(kind) === 'allowed'); }, ms || 10000);
            });
        }
        try { document.addEventListener('visitorConsentCollected', notify); } catch (e) { }
        return { state: state, allowed: function (kind) { return state(kind) === 'allowed'; }, when: when, onChange: onChange };
    })();
    window.happybundlePageType = window.HB_BOOT.pageType;
    window.appUrl = "https://app.happybundle.app";
    window.happybundleVersion = (window.HB_BOOT.assets.happybundleJs.match(/happybundle-\d+/) || ["unknown"])[0];
    consoleLog("[happybundle] " + window.happybundleVersion + " | appUrl: " + window.appUrl + " | pageType: " + window.happybundlePageType);
    try {
        var hbMeta = document.createElement("meta");
        hbMeta.name = "happybundle-version";
        hbMeta.content = window.happybundleVersion + " " + window.appUrl;
        document.head.appendChild(hbMeta);
    } catch (e) {}
    window.happybundleStoreLocales = window.HB_BOOT.locales;
    function HB_storePath(p) {
        p = p || "/";
        var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || "/";
        if (root !== "/") {
            if (p.indexOf(root) === 0) { return "/" + p.slice(root.length); }
            if (p + "/" === root) { return "/"; }
        }
        var m = p.match(/^\/[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,4})?(\/.*)?$/);
        if (m && (!m[1] || m[1] === "/" || /^\/(products|collections|cart|pages|blogs|search)(\/|$)/.test(m[1]))) { return m[1] || "/"; }
        return p;
    }
    window.HB_storePath = HB_storePath;
    if (!window.happybundlePageType || window.happybundlePageType === "null") {
        var path = HB_storePath(window.location.pathname);
        if (/^\/cart\/?$/.test(path)) {
            window.happybundlePageType = "cart";
        } else if (path.indexOf("/products/") === 0) {
            window.happybundlePageType = "product";
        } else if (path === "/" || path === "") {
            window.happybundlePageType = "index";
        } else if (path.indexOf("/collections/") === 0) {
            window.happybundlePageType = "collection";
        } else {
            window.happybundlePageType = "unknown";
        }
    }
    consoleLog("[happybundle] Detected page type:", window.happybundlePageType);
    if (window.happybundlePageType === "cart") {
        consoleLog("[happybundle] Cart page detected");
        function getTranslations() {
            if (window.HB_BOOT && window.HB_BOOT.translations && typeof window.HB_BOOT.translations === 'object') {
                window.happybundleTranslations = { translations: window.HB_BOOT.translations };
                return Promise.resolve(window.happybundleTranslations);
            }
            const CACHE_DURATION = 5000;
            let storedData = null;
            try { storedData = localStorage.getItem('happybundleTranslations'); } catch (e) { storedData = null; }
            if (storedData) {
                let cached = null;
                try { cached = JSON.parse(storedData); } catch (e) { cached = null; }
                const age = cached ? Date.now() - cached.timestamp : Infinity;
                if (age < CACHE_DURATION) {
                    consoleLog("[happybundle] Using cached translations");
                    window.happybundleTranslations = cached.data;
                    return Promise.resolve(cached.data);
                }
            }
            consoleLog("[happybundle] Fetching fresh translations");
            return fetch(window.appUrl + '/api/store_get_translations', {
                method: 'POST',
                body: JSON.stringify({
                    shop_id: window.HB_BOOT.shopId,
                    shop_permanent_domain: window.HB_BOOT.shopDomain,
                    locales: window.happybundleStoreLocales
                })
            })
            .then(response => response.json())
            .then(translations => {
                try {
                    localStorage.setItem('happybundleTranslations', JSON.stringify({
                        data: translations,
                        timestamp: Date.now()
                    }));
                } catch (e) { }
                window.happybundleTranslations = translations;
                return translations;
            });
        }
        getTranslations().then(translations => {
            consoleLog("[happybundle] Translations loaded:", translations);
        });
        HB_loadCartBundleDisplay();
    } else {
        var hbCbdMaybe = function () {
            var boot = window.HB_BOOT || {};
            if (!(boot.cartBundles > 0 || boot.fbHere)) { return; }
            var app = typeof window.HB_cartDrawerApp === 'function' ? window.HB_cartDrawerApp() : null;
            if (!document.querySelector('cart-drawer, cart-drawer-component, #CartDrawer') && !(app && app.name === 'Monster')) { return; }
            if (!window.happybundleTranslations && boot.translations && typeof boot.translations === 'object') {
                window.happybundleTranslations = { translations: boot.translations };
            }
            HB_loadCartBundleDisplay();
        };
        if (document.readyState === 'complete') { hbCbdMaybe(); } else { window.addEventListener('load', hbCbdMaybe); }
    }
    function HB_loadCartBundleDisplay() {
        if (window.HB_cartBundleDisplayLoaded) { return; }
        window.HB_cartBundleDisplayLoaded = true;
        var cssCartBundleDisplay = window.HB_BOOT.assets.cartBundleDisplayCss;
        var jsCartBundleDisplay = window.HB_BOOT.assets.cartBundleDisplayJs;
        if (cssCartBundleDisplay !== '') {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = cssCartBundleDisplay;
            document.head.appendChild(link);
        } else {
            console.error('[happybundle] cssCartBundleDisplay not found');
        }
        if (jsCartBundleDisplay !== '') {
            const script = document.createElement('script');
            script.src = jsCartBundleDisplay;
            document.head.appendChild(script);
        } else {
            console.error('[happybundle] jsCartBundleDisplay not found');
        }
    }
    var HB_FEATURED_SKIP = 'dialog, [role="dialog"], [aria-modal="true"], quick-add-modal, quick-add-dialog, product-card, .product-card, .card-wrapper, .product-card-wrapper, cart-drawer, cart-drawer-component';
    function HB_featuredForms(doc) {
        var boot = window.HB_BOOT || {};
        var ids = Array.isArray(boot.bundleProducts) ? boot.bundleProducts.map(String) : [];
        var own = boot.product && boot.product.id ? String(boot.product.id) : '';
        if (!ids.length) { return []; }
        return Array.prototype.slice.call((doc || document).querySelectorAll('form[action*="/cart/add"]')).filter(function (f) {
            var inp = f.querySelector('input[name="product-id"]');
            var pid = inp && inp.value ? String(inp.value) : '';
            return pid && ids.indexOf(pid) !== -1 && pid !== own && !(f.parentElement && f.parentElement.closest(HB_FEATURED_SKIP)) && HB_oneProductSection(f, pid);
        });
    }
    function HB_oneProductSection(form, pid) {
        var root = HB_featuredRoot(form);
        if (!root) { return false; }
        var others = Array.prototype.slice.call(root.querySelectorAll('form[action*="/cart/add"] input[name="product-id"]')).some(function (i) { return String(i.value) !== pid; });
        if (others) { return false; }
        var paths = {};
        root.querySelectorAll('a[href*="/products/"]:not(.hb-il)').forEach(function (a) {
            try { paths[new URL(a.getAttribute('href'), window.location.href).pathname.replace(/\/+$/, '')] = true; } catch (e) { }
        });
        return Object.keys(paths).length <= 1;
    }
    window.HB_featuredForms = HB_featuredForms;
    function HB_featuredRoot(form) {
        return form.closest('.shopify-section, [id^="shopify-section-"]') || form.closest('section') || form.parentElement;
    }
    window.HB_featuredRoot = HB_featuredRoot;
    function HB_featuredPath(root) {
        var el = root && root.querySelector('product-info[data-url], [data-product-url], a[href*="/products/"]:not(.hb-il)');
        var url = el && (el.getAttribute('data-url') || el.getAttribute('data-product-url') || el.getAttribute('href'));
        if (!url) { return null; }
        try {
            var u = new URL(url, window.location.href);
            if (u.origin !== window.location.origin || !/\/products\/[^/]+/.test(u.pathname)) { return null; }
            return u.pathname.replace(/\/+$/, '');
        } catch (e) { return null; }
    }
    window.HB_featuredPath = HB_featuredPath;
    var HB_featuredWanted = (function () {
        if (window.happybundlePageType === "product" || window.happybundlePageType === "cart") { return false; }
        var pids = {};
        HB_featuredForms(document).forEach(function (f) { pids[String(f.querySelector('input[name="product-id"]').value)] = true; });
        return Object.keys(pids).length === 1;
    })();
    if (window.happybundlePageType === "product" || HB_featuredWanted) {
        consoleLog("[happybundle] Product page detected.");
        window.cssUrls = {
            fixedbundle: {
                happybundle: {
                    default: window.HB_BOOT.assets.themes.fixedBundle.happybundle.default,
                    customization: window.HB_BOOT.assets.themes.fixedBundle.happybundle.customization
                },
            },
            volumediscount: {
                happybundle: {
                    default: window.HB_BOOT.assets.themes.volumeDiscount.happybundle.default,
                    customization: window.HB_BOOT.assets.themes.volumeDiscount.happybundle.customization
                },
            },
            addon: {
                happybundle: {
                    default: window.HB_BOOT.assets.themes.addon.happybundle.default,
                    customization: window.HB_BOOT.assets.themes.addon.happybundle.customization
                },
            }
        };
        (function() {
            let _happyBundleOffers;
            Object.defineProperty(window, 'HappyBundleOffers', {
                configurable: true,
                enumerable: true,
                get() {
                    return _happyBundleOffers;
                },
                set(newValue) {
                    _happyBundleOffers = newValue;
                    consoleLog('[happybundle] window.HappyBundleOffers has been set:', newValue);
                    window.dispatchEvent(new CustomEvent('happyBundleOffersSet', { detail: newValue }));
                }
            });
        })();
        window.addEventListener('happyBundleOffersSet', function(event) {
            consoleLog('[happybundle] Detected window.HappyBundleOffers change:', event.detail);
            consoleLog('[happybundle] Executing getOffers()');
            getOffers(event.detail);
        });
        function getOffersData() {
            HB_settle();
        }
        function HB_pageData() {
            var el = document.getElementById('hb-data');
            if (!el) { return null; }
            var data = null, early = window.HB_DATA_DOC;
            if (early && early.e === el && early.d && typeof early.d === 'object') { window.HB_DATA_DOC = null; data = early.d; }
            else { try { data = (function (d) { return typeof d === 'string' ? JSON.parse(d.replace(/<!--[\s\S]*?-->/g, '')) : d; })(JSON.parse((el.textContent || '').replace(/<!--[\s\S]*?-->/g, ''))); } catch (e) { data = null; } }
            if (data && data.offers && Array.isArray(data.offers.vd)) { data.offers.vd = data.offers.vd.filter(function (o) { return !(o && o.pw === false); }); }
            return data && data.v === 2 ? data : null;
        }
        function HB_noFormReportable(pageType, shopify) {
            var S = arguments.length > 1 ? (shopify || {}) : (window.Shopify || {});
            if (S.designMode) { return false; }
            return /^product(\.|$)/.test(String(pageType || ''));
        }
        window.HB_noFormReportable = HB_noFormReportable;
        function HB_noFormContext(pageType) {
            var S = window.Shopify || {}, th = S.theme || {}, B = window.HB_BOOT || {}, ctx = {};
            try { ctx.path = String(window.location.pathname || '').slice(0, 200); } catch (e) { }
            ctx.theme_id = th.id != null ? String(th.id).slice(0, 20) : '';
            ctx.theme_role = th.role ? String(th.role).slice(0, 20) : '';
            ctx.template = String(pageType || '') + (B.templateSuffix ? '.' + String(B.templateSuffix) : '');
            ctx.design_mode = !!S.designMode;
            try { ctx.in_iframe = window.top !== window.self; } catch (e) { ctx.in_iframe = true; }
            try {
                var el = document.getElementById('hb-data');
                ctx.in_dialog = !!(el && el.closest && el.closest(HB_FEATURED_SKIP));
            } catch (e) { ctx.in_dialog = false; }
            return ctx;
        }
        window.HB_noFormContext = HB_noFormContext;
        function HB_noForm(data, wanted) {
            if (typeof HB_pageHasProductForm !== 'function' || HB_pageHasProductForm(document)) { return false; }
            try { if (typeof HB_ownProductForm === 'function' && HB_ownProductForm(data)) { return false; } } catch (e) { consoleLog('[happybundle] own product form failed', e); }
            consoleLog('[happybundle] no product form on this page: offers not drawn', wanted);
            data.__noForm = true;
            try {
                var ids = [];
                ['fb', 'vd', 'addon'].forEach(function (k) {
                    if (!wanted[k]) { return; }
                    (data.offers[k] || []).slice(0, k === 'vd' ? 1 : 10).forEach(function (o) {
                        var id = o && o.id ? String(o.id) : '';
                        if (id && ids.indexOf(id) === -1 && ids.length < 10) { ids.push(id); }
                    });
                });
                var p = data.product || {};
                var pageType = String((window.HB_BOOT && window.HB_BOOT.pageType) || '');
                if (ids.length && HB_noFormReportable(pageType) && navigator.sendBeacon && window.HB_BOOT && window.appUrl) {
                    navigator.sendBeacon(window.appUrl + '/api/cart_signal', JSON.stringify({
                        shop_permanent_domain: window.HB_BOOT.shopDomain, ev: 'no_form', offers: ids, page_type: pageType,
                        product_id: String(p.id || ''), product_title: String(p.title || '').slice(0, 120), ctx: HB_noFormContext(pageType)
                    }));
                }
            } catch (e) { }
            HB_settle();
            return true;
        }
        window.HB_noForm = HB_noForm;
        function HB_fbSettled(data) {
            var own = data.product, matches = function (d) { return typeof HB_fbPublished !== 'function' || HB_fbPublished(d, d.offers.fb[0]) !== null; };
            if (matches(data) || !own || !own.id || data.__featuredRoot) { return Promise.resolve(); }
            var key = 'hb_fb_unfit:' + String(data.offers.fb[0].id);
            var held = JSON.stringify([data.fbd, data.offers.fb[0]]);
            try { if (sessionStorage.getItem(key) === held) { return Promise.resolve(); } } catch (e) { }
            return new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () {
                return HB_fetchPageData(HB_freshPath(), String(own.id));
            }).then(function (fresh) {
                return fresh && window.HB_memberPrep(data, fresh, String(own.id));
            }).then(function (m) {
                if (m && matches(m)) {
                    data.offers.fb = m.offers.fb; data.products = m.products; data.fbd = m.fbd;
                    data.__unresolved = m.__unresolved; data.__absent = m.__absent;
                } else if (m) {
                    try { sessionStorage.setItem(key, held); } catch (e) { }
                }
            }).catch(function () { });
        }
        function HB_freshPath() { return window.location.pathname + '?hb_t=' + Date.now(); }
        function HB_v2Boot(preset) {
            var data = preset || HB_pageData();
            if (!data) { return false; }
            if (!preset && HB_codeWait(data, function () { HB_v2Boot(); })) { return true; }
            HB_abFilter(data);
            HB_targetFilter(data, window.HB_BOOT && window.HB_BOOT.viewer);
            window.HB_DATA = data;
            if (window.HB_themePlanBind) { try { window.HB_themePlanBind(); } catch (e) { } }
            data.v1 = data.v1 || { fb: true, vd: true, addon: true };
            if (data.cp && !(data.offers && data.offers.fb && data.offers.fb.length) && !data.__featuredRoot && typeof HB_choiceBoot === 'function' && HB_choiceBoot(data)) { return true; }
            var fbWanted = data.v1.fb === false && data.offers && Array.isArray(data.offers.fb) && data.offers.fb.length > 0;
            var addonWanted = data.v1.addon === false && data.offers && Array.isArray(data.offers.addon) && data.offers.addon.length > 0;
            if (data.v1.vd === false && typeof HB_vdVariantSet === 'function') {
                try { HB_vdVariantSet(data, (typeof HB_themeFormVariantId === 'function' && HB_themeFormVariantId(document)) || (function () { try { return new URLSearchParams(window.location.search).get('variant') || ''; } catch (e) { return ''; } })()); } catch (e) { }
            }
            var vd0 = data.v1.vd === false && data.offers && Array.isArray(data.offers.vd) ? data.offers.vd[0] : null;
            var hasGift = function (o) { return !!o && (o.tiers || []).some(function (t) { return t && (t.gift || t.giftChoice); }); };
            var mmWanted = !!(vd0 && (vd0.builder === true || hasGift(vd0) || (data.__vdSet || []).some(hasGift)));
            (data.__vdSet || []).forEach(function (o) {
                (o.tiers || []).forEach(function (t) {
                    (Array.isArray(t && t.gifts) ? t.gifts : (t && t.gift ? [t.gift] : [])).concat((t && t.giftChoice && t.giftChoice.items) || []).forEach(function (g) {
                        if (!g || !g.gid || (data.products && data.products[String(g.pid)])) { return; }
                        data.missing = Array.isArray(data.missing) ? data.missing : [];
                        if (data.missing.indexOf(g.gid) === -1) { data.missing.push(g.gid); }
                    });
                });
            });
            if ((fbWanted || addonWanted || vd0) && HB_noForm(data, { fb: fbWanted, vd: !!vd0, addon: addonWanted })) { return true; }
            var resolved =(fbWanted || addonWanted || mmWanted) ? HB_resolveComponents(data) : Promise.resolve({ products: data.products || {}, unresolved: [] });
            var unresolvedGid = function (gid) { return data.__unresolved && data.__unresolved.indexOf(gid) !== -1; };
            var fbPromise = resolved.then(function (r) {
                data.products = r.products;
                data.__unresolved = r.unresolved;
                data.__absent = r.absent || [];
                return fbWanted ? HB_fbSettled(data) : null;
            }).then(function () {
                if (!fbWanted || typeof HB_renderFixedBundle !== 'function') { return null; }
                var fbOffer = data.offers.fb[0];
                var needs = [];
                [].concat(fbOffer.buy || [], fbOffer.buyXGetY ? (fbOffer.get || []) : []).forEach(function (c) {
                    needs.push(c.gid);
                    (c.choices || []).forEach(function (ch) { needs.push(ch.gid); });
                });
                if (needs.some(unresolvedGid)) {
                    consoleLog('[happybundle] v2: bundle components unresolved, bundle left off', data.__unresolved);
                    return null;
                }
                var rendered = HB_renderFixedBundle(data);
                var inv = (data.cfg && data.cfg.addon_settings) || {};
                if (rendered && rendered.offerIsAvailable === false && inv.track_inventory && inv.track_inventory_type === 'do_not_display_out_of_stock_offers') {
                    consoleLog('[happybundle] v2: bundle unavailable and the setting says hide it');
                    data.__fbHidden = true;
                    return null;
                }
                return rendered;
            });
            fbPromise.then(function (fb) {
                if (fbWanted && !fb && !data.__fbHidden) { data.v1.fb = true; }
                var vd = null;
                if (data.v1.vd === false && !fb && data.offers && data.offers.vd && data.offers.vd.length && typeof HB_renderVolumeDiscount === 'function') {
                    vd = HB_renderVolumeDiscount(data);
                    if (!vd) { data.v1.vd = true; }
                }
                var addons = null;
                var absentGid = function (gid) { return data.__absent.indexOf(gid) !== -1; };
                var addonRefs = function (o) { return (Array.isArray(o.products) && o.products.length ? o.products : (o.product ? [o.product] : [])); };
                if (addonWanted && typeof HB_renderAddons === 'function') {
                    if (data.offers.addon.some(function (o) { return addonRefs(o).some(function (ref) { return ref && unresolvedGid(ref.gid) && !absentGid(ref.gid); }); })) {
                        consoleLog('[happybundle] v2: add-on product unresolved, add-ons left off');
                        data.v1.addon = true;
                    } else {
                        addons = HB_renderAddons(data);
                    }
                }
                var offers = HB_v2Offers(data, fb, null, vd, addons);
                if (!fb && !vd && !addons) { HB_settle(); }
                window.HappyBundleOffers = offers;
                HB_impressions(offers.fixed_bundles, offers.volume_discounts, offers.addons);
            }).catch(function (e) {
                console.error('[happybundle] v2 boot failed:', e);
                HB_settle();
            });
            return true;
        }
        function HB_abPick(x, sides) {
            var key = 'hb:ab:' + x, stored = null;
            try {
                var forced = new URLSearchParams(window.location.search).get('hb_ab');
                if (forced) {
                    var f = sides.filter(function (o) { return String(o.xv).toUpperCase() === String(forced).toUpperCase(); })[0];
                    if (f) { return f; }
                }
            } catch (e) { }
            var control = sides.filter(function (o) { return o.xv === 'A'; })[0] || sides[0];
            var raw = null;
            try { raw = localStorage.getItem(key); } catch (e) { raw = null; }
            try { stored = JSON.parse(raw || 'null'); } catch (e) { stored = null; }
            var chosen = null;
            if (stored && typeof stored === 'object' && stored.exp === String(x)) {
                chosen = sides.filter(function (o) { return String(o.xv) === String(stored.arm); })[0] || null;
            }
            var legacy = !chosen && raw ? sides.filter(function (o) { return String(o.id) === raw; })[0] : null;
            if (!chosen) {
                chosen = legacy || (navigator.webdriver ? control : HB_abDraw(sides, Math.random()));
                try { localStorage.setItem(key, JSON.stringify({ exp: String(x), arm: String(chosen.xv) })); } catch (e) { }
            }
            return chosen;
        }
        function HB_abForget(running) {
            if (!Array.isArray(running)) { return; }
            try {
                var gone = [];
                for (var i = 0; i < localStorage.length; i++) {
                    var k = localStorage.key(i);
                    if (k && k.indexOf('hb:ab:') === 0 && running.indexOf(k.slice(6)) === -1) { gone.push(k); }
                }
                gone.forEach(function (k) { localStorage.removeItem(k); });
            } catch (e) { }
        }
        function HB_abDraw(sides, r) {
            var total = 0, missing = 0;
            sides.forEach(function (o) { var w = Number(o.xw); if (w > 0) { total += w; } else { missing++; } });
            var rest = missing ? Math.max(0, 100 - total) / missing : 0;
            var weights = sides.map(function (o) { var w = Number(o.xw); return w > 0 ? w : rest; });
            var sum = weights.reduce(function (a, b) { return a + b; }, 0) || sides.length;
            var at = r * sum;
            for (var i = 0; i < sides.length; i++) {
                at -= weights[i] > 0 ? weights[i] : (sum / sides.length);
                if (at < 0) { return sides[i]; }
            }
            return sides[sides.length - 1];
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
        function HB_liveCodes() {
            if (!window.HB_liveCodesP) {
                var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
                var S = window.HB_cartShare;
                var read = (S && typeof S.read === 'function')
                    ? S.read(function (u, o) { return fetch(u, o); }, root + 'cart.js')
                    : fetch(root + 'cart.js', { credentials: 'same-origin', headers: { Accept: 'application/json' } }).then(function (r) { if (!r || !r.ok) { throw 0; } return r.json(); });
                window.HB_liveCodesP = Promise.resolve(read).then(function (cart) {
                    return (cart && Array.isArray(cart.discount_codes) ? cart.discount_codes : []).map(function (c) { return String((c && c.code) || ''); }).filter(Boolean);
                }, function () { return []; });
            }
            return window.HB_liveCodesP;
        }
        function HB_codeUnseen(data, viewer) {
            if (!data || !data.offers || !viewer || Array.isArray(viewer.live) || !(Array.isArray(viewer.cart) && viewer.cart.length)) { return false; }
            return ['fb', 'vd', 'vdv', 'addon'].some(function (k) {
                return (Array.isArray(data.offers[k]) ? data.offers[k] : []).some(function (o) { return !!(o && !o.pv && o.tg && o.tg.cd && !HB_viewerHasCode(viewer, o.tg.cd)); });
            });
        }
        function HB_codeWait(data, again) {
            var viewer = window.HB_BOOT && window.HB_BOOT.viewer;
            if (!HB_codeUnseen(data, viewer)) { return false; }
            var done = false;
            var go = function (codes) { if (done) { return; } done = true; viewer.live = codes || []; again(); };
            HB_liveCodes().then(go);
            setTimeout(function () { go([]); }, 2000);
            return true;
        }
        function HB_targetAllows(tg, viewer, addonPid) {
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
        function HB_offerEnded(o, now) {
            if (!o || !o.ends) { return false; }
            var at = Date.parse(o.ends);
            return !isNaN(at) && at <= (now || Date.now());
        }
        function HB_addonInCartFilter(o, viewer) {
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
        function HB_targetFilter(data, viewer) {
            if (!data || !data.offers) { return data; }
            ['fb', 'vd', 'vdv', 'addon'].forEach(function (k) {
                if (!Array.isArray(data.offers[k])) { return; }
                if (k === 'addon') {
                    data.offers[k] = data.offers[k].map(function (o) { return (o && o.pv) ? o : HB_addonInCartFilter(o, viewer); }).filter(function (o) { return !!o; });
                }
                data.offers[k] = data.offers[k].filter(function (o) {
                    if (o && o.pv) { return true; }
                    var pid = k === 'addon' && o && o.product && !(Array.isArray(o.products) && o.products.length > 1) ? o.product.pid : null;
                    return !HB_offerEnded(o) && HB_targetAllows(o && o.tg, viewer, pid);
                });
            });
            if (Array.isArray(data.offers.vd) && !data.offers.vd.length && Array.isArray(data.offers.vdv) && data.offers.vdv.length) { data.offers.vd = [data.offers.vdv.shift()]; }
            return data;
        }
        function HB_abPlain(pick, sides, data) {
            var autoOff = (data.cfg && data.cfg.vdAutoApply === false) || (typeof window !== 'undefined' && window.HB_BOOT && window.HB_BOOT.vdAuto === false);
            var owner = null;
            for (var i = 0; i < sides.length; i++) {
                var o = sides[i];
                if (typeof o.xo !== 'number') { return; }
                if ((!autoOff || o.perItem) && (!owner || o.xo < owner.xo)) { owner = o; }
            }
            if (owner !== pick) { pick.abPlain = false; }
        }
        function HB_abFilter(data) {
            if (!data || !data.offers) { return; }
            HB_abForget(data.cfg && data.cfg.xs);
            var picked = {};
            ['fb', 'vd', 'addon'].forEach(function (type) {
                var list = data.offers[type];
                if (!Array.isArray(list) || list.length < 2) { return; }
                var groups = {};
                list.forEach(function (o) { if (o && o.x) { (groups[o.x] = groups[o.x] || []).push(o); } });
                Object.keys(groups).forEach(function (x) {
                    if (groups[x].length > 1) {
                        picked[x] = HB_abPick(x, groups[x]);
                        if (type === 'vd') { HB_abPlain(picked[x], groups[x], data); }
                    }
                });
                data.offers[type] = list.filter(function (o) { return !(o && o.x && picked[o.x] && picked[o.x] !== o); });
            });
            data.ab = picked;
        }
        var HB_seen = {};
        var HB_carted = {};
        var HB_queued = [];
        var HB_flushTimer = null;
        function HB_send(views, atc) {
            try {
                if (!navigator.sendBeacon || (!views.length && !atc.length) || window.HB_PREVIEW) { return; }
                var body = { shop_permanent_domain: window.HB_BOOT.shopDomain, v: 2, views: views, atc: atc };
                var checkoutApp = typeof window.HB_checkoutAppReport === 'function' ? window.HB_checkoutAppReport() : null;
                if (checkoutApp) { body.checkout_app = checkoutApp; }
                var cartApp = typeof window.HB_cartAppReport === 'function' ? window.HB_cartAppReport() : null;
                if (cartApp) { body.cart_app = cartApp; }
                navigator.sendBeacon(window.appUrl + '/api/impression', JSON.stringify(body));
            } catch (e) { }
        }
        function HB_flush() {
            HB_flushTimer = null;
            if (!HB_queued.length) { return; }
            var ids = HB_queued.splice(0, HB_queued.length);
            HB_send(ids, []);
        }
        function HB_viewed(id) {
            if (!id || HB_seen[id]) { return; }
            HB_seen[id] = 1;
            HB_queued.push(id);
            if (!HB_flushTimer) { HB_flushTimer = setTimeout(HB_flush, 250); }
        }
        var HB_BOXES = { fb: '#moose-fb__container, #moose-fb__container-default', vd: '#moose-vd__container, #moose-vd__container-default', addon: '#moose-addons__container, #moose-addons__container-default' };
        function HB_box(kind) {
            var all = document.querySelectorAll(HB_BOXES[kind]);
            for (var i = 0; i < all.length; i++) { if (all[i].children.length) { return all[i]; } }
            return all[0] || null;
        }
        function HB_blockFinder(id) {
            var sel = '.moose-addons__product-block[data-hb-offer-id="' + String(id).replace(/["\\]/g, '') + '"]';
            return function () { return document.querySelector(sel) || HB_box('addon'); };
        }
        function HB_viewTargets(fb, vd, addons) {
            var targets = [], have = {};
            var add = function (id, find) {
                id = id ? String(id).replace(/#(gift|inc)$/, '') : '';
                if (!id || have[id]) { return; }
                have[id] = 1;
                targets.push({ id: id, find: find });
            };
            var boxOf = function (kind) { return function () { return HB_box(kind); }; };
            var inBox = function (kind) {
                var box = HB_box(kind);
                if (!box) { return; }
                box.querySelectorAll('[data-hb-offer-id], [data-happybundle-id]').forEach(function (n) {
                    var id = n.getAttribute('data-hb-offer-id') || n.getAttribute('data-happybundle-id');
                    add(id, kind === 'addon' && n.classList.contains('moose-addons__product-block') ? HB_blockFinder(id) : boxOf(kind));
                });
            };
            if (fb && fb.offerId) { add(fb.offerId, boxOf('fb')); }
            if (vd && vd.offerId) { add(vd.offerId, boxOf('vd')); }
            var list = Array.isArray(addons) ? addons : (addons && Array.isArray(addons.offers) ? addons.offers : []);
            list.forEach(function (a) {
                var id = a && (a.offerId || a.id);
                if (id) { add(id, HB_blockFinder(id)); }
            });
            if (fb) { inBox('fb'); }
            if (vd) { inBox('vd'); }
            if (addons) { inBox('addon'); }
            return targets;
        }
        var HB_leaveHooked = false;
        function HB_impressions(fb, vd, addons) {
            try {
                if (navigator.webdriver) { return; }
                var targets = HB_viewTargets(fb, vd, addons).filter(function (t) { return !HB_seen[t.id]; });
                if (!targets.length) { return; }
                if (!HB_leaveHooked) {
                    HB_leaveHooked = true;
                    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { HB_flush(); } });
                    window.addEventListener('pagehide', HB_flush);
                }
                if (!('IntersectionObserver' in window)) { targets.forEach(function (t) { HB_viewed(t.id); }); return; }
                var pending = [];
                var io = new IntersectionObserver(function (entries) {
                    entries.forEach(function (e) {
                        if (!e.isIntersecting) { return; }
                        var r = e.intersectionRatio, h = e.intersectionRect && e.intersectionRect.height;
                        if (typeof r === 'number' && r < 0.5 && !(h >= 120)) { return; }
                        pending = pending.filter(function (t) {
                            if (t.el !== e.target) { return true; }
                            HB_viewed(t.id);
                            return false;
                        });
                        io.unobserve(e.target);
                    });
                }, { threshold: [0, 0.25, 0.5] });
                targets.forEach(function (t) {
                    t.el = t.find();
                    if (!t.el) { HB_viewed(t.id); return; }
                    pending.push(t);
                    io.observe(t.el);
                });
                var ticks = 0;
                var follow = setInterval(function () {
                    if (!pending.length || ++ticks > 300) { clearInterval(follow); return; }
                    pending.forEach(function (t) {
                        if (t.el && t.el.isConnected) { return; }
                        var el = t.find();
                        if (el && el !== t.el) { t.el = el; io.observe(el); }
                    });
                }, 1000);
            } catch (e) { }
        }
        window.HB_impressions = HB_impressions;
        window.HB_abFilter = HB_abFilter;
        window.HB_previewMerge = HB_previewMerge;
        window.HB_previewRibbon = HB_previewRibbon;
        window.HB_targetFilter = HB_targetFilter;
        window.HB_targetAllows = HB_targetAllows;
        window.HB_liveCodes = HB_liveCodes;
        window.HB_codeUnseen = HB_codeUnseen;
        window.HB_abDraw = HB_abDraw;
        function HB_tierFor(offer, qty, gifts) {
            var best = null;
            (typeof HB_tiersFor === 'function' ? HB_tiersFor(offer.tiers, gifts) : (offer.tiers || [])).forEach(function (t) {
                var need = Number(t.requiredItems) || 1;
                if (need <= qty && (!best || need > (Number(best.requiredItems) || 1))) { best = t; }
            });
            return best;
        }
        function HB_labelMoney(n, data) {
            try {
                if (typeof shopFormatCurrency !== 'function' || !Number.isFinite(n)) { return ''; }
                var format = data && data.market && data.market.money_format;
                var shopCur = data && data.cfg && data.cfg.shop_currency, mktCur = data && data.market && data.market.currency;
                var pattern = typeof hbMarketPattern === 'function' ? hbMarketPattern() : null;
                if (!format || (!pattern && shopCur && mktCur && shopCur !== mktCur)) { return ''; }
                return String(shopFormatCurrency(n, format, false, '')).replace(/<[^>]*>/g, '').replace(/[\u200e\u200f\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
            } catch (e) { return ''; }
        }
        window.HB_labelMoney = HB_labelMoney;
        function HB_discountText(type, value, qty, data) {
            var canLocal = typeof HB_localAmount === 'function';
            var cur = (canLocal && data && data.market && data.market.currency) || (data && data.cfg && data.cfg.shop_currency) || '';
            var amt = function (v) { var n = canLocal ? HB_localAmount(v, data) : Number(v); return HB_labelMoney(n, data) || (n.toFixed(2) + (cur ? ' ' + cur : '')); };
            var n = Number(value) || 0;
            if (type === 'percentage_discount') { return n ? 'save ' + (Math.round(n * 100) / 100) + '%' : ''; }
            if (type === 'fixed_discount') { return n ? 'save ' + amt(n) : ''; }
            if (type === 'set_price') { return (qty ? qty + ' for ' : '') + amt(n); }
            if (type === 'free_units') { return n ? n + ' free' : ''; }
            if (type === 'percent_after_first') { return n ? 'save ' + (Math.round(n * 100) / 100) + '% on each item after the first' : ''; }
            if (type === 'price_each') { return n ? amt(n) + ' each' : ''; }
            if (type === 'free_shipping') { return 'free shipping'; }
            if (type === 'free') { return 'free'; }
            return '';
        }
        function HB_offerLabel(id, items) {
            if (!id) { return ''; }
            var gift = /#gift$/.test(String(id));
            id = String(id).replace(/#(gift|inc)$/, '');
            var d = window.HB_DATA, c = window.HB_CART_DATA;
            var lists = [];
            if (d && d.offers) { lists.push(['Bundle', d.offers.fb], ['Quantity break', d.offers.vd], ['Add-on', d.offers.addon]); }
            if (c) {
                Object.keys(c.lines || {}).forEach(function (pid) { lists.push(['Quantity break', c.lines[pid]]); });
                Object.keys(c.addons || {}).forEach(function (pid) { lists.push(['Add-on', c.addons[pid]]); });
            }
            var found = null, kind = '';
            lists.forEach(function (t) {
                (t[1] || []).forEach(function (o) { if (!found && o && String(o.id) === id) { found = o; kind = t[0]; } });
            });
            if (!found) { return ''; }
            if (!d && c) { d = { cfg: { shop_currency: c.shop_currency }, market: c.market }; }
            if (found.t && !found.tiers) {
                found = { name: '', tiers: found.t.map(function (r) { return { requiredItems: r[0], discountType: r[1], discountValue: r[2] }; }) };
            }
            if (found.builder) { kind = 'Mix & match'; }
            var name = String(found.name || found.title || '').trim();
            var head = name ? kind + ' "' + name + '"' : kind;
            var detail = '', saving = '', short = '';
            if (found.tiers) {
                var qty = 0, gifts = [];
                (items || []).forEach(function (it) {
                    var p = it && it.properties;
                    if (p && String(p.__happybundle_id || '') === id) { qty += Number(it.quantity) || 0; }
                    if (p && String(p.__happybundle_id || '') === id + '#gift') { gifts.push(String(it._hbGiftPid || it.product_id || '')); }
                });
                var tier = HB_tierFor(found, qty, gifts);
                if (tier) {
                    var need = Number(tier.requiredItems) || qty;
                    saving = HB_discountText(tier.discountType, tier.discountValue, need, d);
                    detail = 'buy ' + need + (saving ? ', ' + saving : '');
                    short = saving && saving.indexOf(need + ' for ') === 0 ? 'buy ' + saving : detail;
                    if (tier.discountType === 'price_each' && saving) { detail = short = need + '+ at ' + saving; }
                }
            } else if (found.discount) {
                saving = detail = HB_discountText(found.discount.type, found.discount.value, 0, d);
                if (found.buyXGetY) { detail = 'buy X get Y' + (detail ? ', ' + detail : ''); }
                short = detail;
            }
            var tail = gift ? ' (free gift)' : '';
            if (!name && saving && short) { return short.charAt(0).toUpperCase() + short.slice(1) + tail; }
            return head + (detail ? ': ' + detail : '') + tail;
        }
        document.addEventListener('change', function (e) {
            var t = e.target;
            if (!t || !t.closest) { return; }
            var box = t.closest('.moose-vd__plans');
            if (!box || typeof HB_vdApplyPlan !== 'function') { return; }
            if (box.hasAttribute('data-hb-deferred')) { return; }
            var container = box.closest('#moose-vd__container, #moose-vd__container-default') || box.parentNode;
            var radio = box.querySelector('.moose-vd__plan-radio:checked');
            var pick = box.querySelector('.moose-vd__plan-pick:checked');
            var wantsPlan = radio && radio.value !== '';
            var details = box.querySelector('.moose-vd__plan-details');
            if (details) { details.hidden = !wantsPlan; }
            var planId = wantsPlan ? (pick ? pick.value : radio.value) : '';
            var vdOffer = window.HB_DATA && window.HB_DATA.offers && window.HB_DATA.offers.vd && window.HB_DATA.offers.vd[0];
            if (vdOffer) { window.HB_vdPlanPicks = window.HB_vdPlanPicks || {}; window.HB_vdPlanPicks[String(vdOffer.id)] = { p: planId, s: box.getAttribute('data-hb-plan-start') || 'one' }; }
            try { HB_vdApplyPlan(container, planId); } catch (err) { }
            if (typeof VD_recalculateAllPrices === 'function') { try { VD_recalculateAllPrices(); } catch (err) { } }
        });
        function HB_emit(name, detail) {
            try { document.dispatchEvent(new CustomEvent(name, { detail: detail, bubbles: true })); } catch (e) { }
        }
        window.HB_emit = HB_emit;
        document.addEventListener('change', function (e) {
            var t = e.target;
            if (!t || (t.name !== 'moose-vd__radio_button' && !(t.closest && t.closest('.moose-vd__plans')))) { return; }
            var d = window.HB_DATA, offer = d && d.offers && d.offers.vd && d.offers.vd[0];
            var container = t.closest('#moose-vd__container, #moose-vd__container-default');
            var checked = container && container.querySelector('input[name="moose-vd__radio_button"]:checked');
            var block = checked && checked.closest('.moose-vd__option-block');
            var tierIndex = block ? parseInt(block.getAttribute('data-hb-tier'), 10) : null;
            var tier = offer && tierIndex !== null ? (offer.tiers || [])[tierIndex] : null;
            if (!offer) { return; }
            HB_emit('happybundle:selected', { offer_id: String(offer.id), type: 'quantity_break', tier: tierIndex, quantity: tier ? (parseInt(tier.requiredItems, 10) || 1) : null, selling_plan: (container && container.getAttribute('data-hb-plan')) || null });
        });
        var HB_COD_APP = /cod-form|cod-order|codking|cod-king/;
        var HB_codSeen;
        function HB_codApp() {
            if (HB_codSeen !== undefined) { return HB_codSeen; }
            var app = HB_codFind();
            if (document.readyState !== 'loading') { HB_codSeen = app; }
            return app;
        }
        function HB_codFind() {
            if (window.EASYSELL_CONFIG || window.tysloEasysellConfig || document.querySelector('easysell-form, #es-script')) { return 'easysell'; }
            var tags = document.querySelectorAll('script[src*="/extensions/"], link[href*="/extensions/"]');
            var found = null;
            for (var i = 0; i < tags.length && found !== 'releasit'; i++) {
                var ext = HB_extApp(tags[i].getAttribute('src') || tags[i].getAttribute('href'));
                if (ext && HB_COD_APP.test(ext.app) && !/cod-fee/.test(ext.app)) { found = /^releasit/.test(ext.app) ? 'releasit' : (/^easysell/.test(ext.app) ? 'easysell' : 'cod'); }
                if (found === 'easysell') { return found; }
            }
            return found;
        }
        window.HB_codApp = HB_codApp;
        function HB_codProductMode() {
            if (HB_codApp() !== 'easysell') { return false; }
            var c = window.EASYSELL_CONFIG || window.tysloEasysellConfig;
            var st = (c && c.settings) || {};
            return st.form_type === 'native' || st.singleProduct === true || st.single_product === true || !!document.querySelector('.es-popup-button-product, #es-form');
        }
        window.HB_codProductMode = HB_codProductMode;
        var HB_codAsked = false;
        function HB_codLoad() {
            var d = window.HB_DATA;
            if (HB_codAsked || typeof window.HB_selectionSync === 'function' || !(d && d.cfg && d.cfg.codForms !== false) || !(d.cfg.codLoad === 'always' || HB_codApp())) { return; }
            if (!(window.HB_BOOT && window.HB_BOOT.assets && window.HB_BOOT.assets.codJs)) { return; }
            HB_codAsked = true;
            var el = document.createElement('script');
            el.src = window.HB_BOOT.assets.codJs;
            el.async = true;
            document.head.appendChild(el);
        }
        window.HB_codLoad = HB_codLoad;
        var HB_FQ = { sig: null, emitted: null, busy: false, writes: [] };
        var HB_FQ_MAX = 20;
        var HB_FQ_BOX = '#moose-vd__container, #moose-vd__container-default';
        function HB_vdUnits(block) {
            var pickers = block.getAttribute('data-show-variants') === '1';
            var step = block.querySelector('.moose-vd__quantity-selector .moose-vd__product-quantity');
            var input = block.querySelector('.moose-vd_product_input');
            var q = 1;
            if (!pickers) { q = parseInt(step ? step.textContent : (input && input.getAttribute('data-quantity')), 10) || 1; }
            var rows = block.querySelectorAll('input[type="hidden"].selected-variant-id');
            if (rows.length) { return pickers ? rows.length : q; }
            var selects = block.querySelectorAll('.moose-vd__variant-select');
            if (selects.length) { return selects.length * q; }
            return input ? q : 0;
        }
        function HB_vdUnitVariant(block) {
            var el = block.querySelector('input[type="hidden"].selected-variant-id:not([value=""])');
            var sel = block.querySelector('.moose-vd__variant-select');
            var opt = !el && sel && sel.options ? sel.options[sel.selectedIndex] : null;
            var input = !el && !opt ? block.querySelector('.moose-vd_product_input') : null;
            var v = el ? el.getAttribute('data-product-id') : opt ? opt.getAttribute('data-product-id') : input ? input.getAttribute('data-product-id') : '';
            v = String(v || '').replace(/^.*\//, '');
            return /^\d+$/.test(v) ? v : null;
        }
        function HB_formQtyInputs() {
            var forms = typeof window.HB_productForms === 'function' ? window.HB_productForms(document) : [];
            var out = [];
            forms.forEach(function (f) {
                var list = Array.prototype.slice.call(f.querySelectorAll('input[name="quantity"]'));
                var fid = f.getAttribute('id');
                if (fid) {
                    try { list = list.concat(Array.prototype.slice.call(document.querySelectorAll('input[name="quantity"][form="' + String(fid).replace(/["\\]/g, '') + '"]'))); } catch (e) { }
                }
                list.forEach(function (i) {
                    if (out.indexOf(i) === -1 && !i.closest(HB_FQ_BOX + ', .moose-vd__widget, .moose-mm, .moose-ppi, .moose-fb, .moose-addons, quick-add-modal, .quick-add-modal, dialog, [role="dialog"]')) { out.push(i); }
                });
            });
            return out;
        }
        function HB_formQtyOwn(input) {
            if (!input) { return null; }
            return input.hasAttribute('data-hb-qty-orig') ? input.getAttribute('data-hb-qty-orig') : input.value;
        }
        window.HB_formQtyOwn = HB_formQtyOwn;
        function HB_formQtyClash() {
            if (document.querySelector('.moose-ppi[data-hb-ppi], .moose-mm')) { return true; }
            var fb = window.HB_DATA && window.HB_DATA.offers && window.HB_DATA.offers.fb && window.HB_DATA.offers.fb[0];
            return !!(fb && fb.adv && fb.adv.bundleQty === true);
        }
        function HB_formQtySet(input, value) {
            if (String(input.value) === String(value)) { return false; }
            var now = Date.now();
            HB_FQ.writes = HB_FQ.writes.filter(function (t) { return now - t < 1000; });
            if (HB_FQ.writes.length >= HB_FQ_MAX) { return false; }
            HB_FQ.writes.push(now);
            input.value = String(value);
            HB_FQ.busy = true;
            try {
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
            } catch (e) { } finally { HB_FQ.busy = false; }
            return true;
        }
        function HB_formQtyState() {
            var boxes = document.querySelectorAll(HB_FQ_BOX);
            for (var i = 0; i < boxes.length; i++) {
                var checked = boxes[i].querySelector('input[name="moose-vd__radio_button"]:checked');
                var block = checked && checked.closest('.moose-vd__option-block');
                if (!block) { continue; }
                var d = window.HB_DATA, offer = d && d.offers && d.offers.vd && d.offers.vd[0];
                var units = HB_vdUnits(block);
                if (!units) { continue; }
                var tier = parseInt(block.getAttribute('data-hb-tier'), 10);
                return { box: boxes[i], offerId: offer ? String(offer.id) : null, tierIndex: isNaN(tier) ? null : tier, quantity: units, variantId: HB_vdUnitVariant(block) };
            }
            return null;
        }
        function HB_formQtySync() {
            if (HB_FQ.busy) { return; }
            HB_codLoad();
            var st = HB_formQtyState();
            var d = window.HB_DATA;
            var productId = d && d.product && d.product.id != null ? String(d.product.id) : null;
            var inputs = HB_formQtyInputs();
            var on = !!(d && d.cfg && (d.cfg.formQty === true || (d.cfg.codForms !== false && HB_codApp()))) && !HB_formQtyClash();
            if (st && on) {
                var sig = [st.offerId, st.tierIndex, st.quantity, st.variantId].join('|');
                var changed = sig !== HB_FQ.sig;
                HB_FQ.sig = sig;
                inputs.forEach(function (inp) {
                    var fresh = !inp.hasAttribute('data-hb-qty-orig');
                    if (fresh) { inp.setAttribute('data-hb-qty-orig', String(inp.value || '1')); }
                    var mine = inp.getAttribute('data-hb-qty-set');
                    var silent = mine !== null && String(inp.value) !== mine;
                    if (changed || fresh || silent) { HB_formQtySet(inp, st.quantity); }
                    if (String(inp.value) === String(st.quantity)) { inp.setAttribute('data-hb-qty-set', String(st.quantity)); } else { inp.removeAttribute('data-hb-qty-set'); }
                });
            } else {
                HB_FQ.sig = null;
                Array.prototype.forEach.call(document.querySelectorAll('input[name="quantity"][data-hb-qty-orig]'), function (inp) {
                    var orig = inp.getAttribute('data-hb-qty-orig');
                    inp.removeAttribute('data-hb-qty-orig');
                    inp.removeAttribute('data-hb-qty-set');
                    HB_formQtySet(inp, orig);
                });
            }
            if (st) {
                st.box.setAttribute('data-hb-quantity', String(st.quantity));
                st.box.setAttribute('data-hb-tier', String(st.tierIndex));
                if (st.variantId) { st.box.setAttribute('data-hb-variant-id', st.variantId); } else { st.box.removeAttribute('data-hb-variant-id'); }
            }
            var own = parseInt(HB_formQtyOwn(inputs[0]), 10);
            var detail = st ? { offerId: st.offerId, productId: productId, variantId: st.variantId, quantity: st.quantity, tierIndex: st.tierIndex }
                : { offerId: null, productId: productId, variantId: null, quantity: own > 0 ? own : 1, tierIndex: null };
            if (typeof window.HB_selectionSync === 'function') { try { window.HB_selectionSync(); } catch (e) { } }
            var key = JSON.stringify(detail);
            if (key === HB_FQ.emitted || (!st && HB_FQ.emitted === null)) { return; }
            HB_FQ.emitted = key;
            HB_emit('happybundle:quantity', detail);
        }
        window.HB_formQtySync = HB_formQtySync;
        var HB_formQtyT = [];
        var HB_formQtySoon = function () {
            if (HB_FQ.busy) { return; }
            if (window.HB_VD_ROWS) {
                HB_formQtyT.forEach(clearTimeout);
                HB_formQtyT = [setTimeout(HB_formQtySync, 0), setTimeout(HB_formQtySync, 400)];
                return;
            }
            setTimeout(HB_formQtySync, 0);
            setTimeout(HB_formQtySync, 400);
        };
        document.addEventListener('change', HB_formQtySoon);
        document.addEventListener('click', function (e) {
            if (e.target && e.target.closest && e.target.closest(HB_FQ_BOX)) { HB_formQtySoon(); }
        });
        var HB_formQtyTheirs = function (e) {
            var t = e.target;
            if (!HB_FQ.busy && t && t.name === 'quantity' && t.hasAttribute && t.hasAttribute('data-hb-qty-set')) { t.removeAttribute('data-hb-qty-set'); }
        };
        document.addEventListener('input', HB_formQtyTheirs, true);
        document.addEventListener('change', HB_formQtyTheirs, true);
        var HB_formQtyRecheck = function () {
            var d = window.HB_DATA;
            if (HB_FQ.busy || !(d && d.cfg && (d.cfg.formQty === true || (d.cfg.codForms !== false && HB_codApp())))) { return; }
            try { HB_formQtySync(); } catch (e) { }
        };
        document.addEventListener('pointerdown', HB_formQtyRecheck, true);
        document.addEventListener('keydown', HB_formQtyRecheck, true);
        document.addEventListener('DOMContentLoaded', HB_formQtyRecheck);
        window.addEventListener('load', function () { HB_formQtyRecheck(); setTimeout(HB_formQtyRecheck, 1000); });
        document.addEventListener('change', function (e) {
            var t = e.target;
            if (!t || t.name !== 'moose-vd__radio_button' || typeof HB_vdLadderUpdate !== 'function') { return; }
            var container = t.closest('#moose-vd__container, #moose-vd__container-default');
            var block = t.closest('.moose-vd__option-block');
            var d = window.HB_DATA, offer = d && d.offers && d.offers.vd && d.offers.vd[0];
            var tier = offer && block ? (offer.tiers || [])[parseInt(block.getAttribute('data-hb-tier'), 10)] : null;
            if (container && tier) { HB_vdLadderUpdate(container, parseInt(tier.requiredItems, 10) || 1); }
        });
        document.addEventListener('change', function (e) {
            var t = e.target;
            if (!t || !t.classList || !t.classList.contains('moose-addons__product-quantity')) { return; }
            var block = t.closest('.moose-addons__product-block');
            var perso = block && block.querySelector('.moose-addons__perso');
            if (!perso) { return; }
            var on = t.type === 'checkbox' ? t.checked : (parseInt(t.value, 10) || 0) > 0;
            perso.hidden = !on;
            if (on) { var inp = perso.querySelector('input'); if (inp && !inp.value) { try { inp.focus(); } catch (err) { } } }
        });
        function HB_persoMissing(inp) {
            try { inp.required = true; inp.focus(); if (typeof inp.reportValidity === 'function') { inp.reportValidity(); } } catch (e) { }
            var clear = function () { try { inp.required = false; inp.removeEventListener('input', clear); inp.removeEventListener('blur', clear); } catch (e) { } };
            try { inp.addEventListener('input', clear); inp.addEventListener('blur', clear); } catch (e) { clear(); }
        }
        window.HB_persoTexts = function () {
            var out = {};
            document.querySelectorAll('.moose-addons__product-block').forEach(function (block) {
                var sel = block.querySelector('.moose-addons__product-quantity');
                var inp = block.querySelector('.moose-addons__perso-input');
                if (!sel || !inp) { return; }
                var on = sel.type === 'checkbox' ? sel.checked : (parseInt(sel.value, 10) || 0) > 0;
                if (!on) { return; }
                var text = String(inp.value || '').trim();
                if (!text && inp.getAttribute('data-hb-perso-required') === '1') { HB_persoMissing(inp); throw new Error('personalisation required'); }
                if (text) { out[String(sel.getAttribute('data-product-id') || '')] = [inp.getAttribute('data-hb-perso-label') || 'Personalization', text]; }
            });
            document.querySelectorAll('.moose-vd__perso-input').forEach(function (inp) {
                var text = String(inp.value || '').trim();
                if (!text && inp.getAttribute('data-hb-perso-required') === '1') { HB_persoMissing(inp); throw new Error('personalisation required'); }
                var id = String(inp.id || '').replace(/^moose-vd__perso-/, '');
                if (text && id) { out['offer:' + id] = [inp.getAttribute('data-hb-perso-label') || 'Personalization', text]; }
            });
            return out;
        };
        window.HB_applyPersonalisation = function (items) {
            var texts = window.HB_persoTexts();
            (Array.isArray(items) ? items : []).forEach(function (it) {
                if (!it || !it.properties || !it.properties.__happybundle_id) { return; }
                var t = texts[String(it.id)] || texts['offer:' + String(it.properties.__happybundle_id)];
                if (t) { it.properties[t[0]] = t[1]; }
            });
            return items;
        };
        window.HB_vdSellingPlan = function () {
            var c = document.querySelector('#moose-vd__container, #moose-vd__container-default');
            return c ? String(c.getAttribute('data-hb-plan') || '') : '';
        };
        window.HB_themeSellingPlan = function () {
            try {
                var prod = window.HB_DATA && window.HB_DATA.product;
                var vids = {};
                (prod && prod.variants || []).forEach(function (v) { vids[String(v.id)] = 1; });
                var forms = document.querySelectorAll('form[action*="/cart/add"]');
                for (var i = 0; i < forms.length; i++) {
                    var f = forms[i];
                    if (f.closest && f.closest('.moose-vd__widget')) { continue; }
                    var fd = new FormData(f);
                    if (!vids[String(fd.get('id') || '').replace(/\D/g, '')]) { continue; }
                    var plan = fd.getAll('selling_plan').map(String).filter(function (x) { return /^\d+$/.test(x); })[0];
                    if (plan) { return plan; }
                }
            } catch (e) { }
            return '';
        };
        var HB_variantTakesPlan = function (variantId, plan) {
            var prod = window.HB_DATA && window.HB_DATA.product;
            var vid = String(variantId || '').replace(/\D/g, '');
            var v = (prod && prod.variants || []).filter(function (x) { return String(x.id) === vid; })[0];
            return !!(v && Array.isArray(v.plans) && v.plans.map(String).indexOf(String(plan)) !== -1);
        };
        var HB_themePlanPossible = function () {
            var d = window.HB_DATA, prod = d && d.product, offer = d && d.offers && d.offers.vd && d.offers.vd[0];
            return !!(prod && Array.isArray(prod.plans) && prod.plans.length && offer && (offer.local === true || offer.pv === 2)
                && !(offer.builder && document.querySelector('.moose-mm')) && !offer.perItem);
        };
        window.HB_themePlanPossible = HB_themePlanPossible;
        window.HB_themePlanFollowed = function () {
            if (!HB_themePlanPossible() || typeof HB_planAllocPrice !== 'function') { return ''; }
            var d = window.HB_DATA, prod = d.product, offer = d.offers.vd[0];
            if (Number(prod.variants_count) > (prod.variants || []).length) { return ''; }
            var plan = window.HB_themeSellingPlan();
            var planObj = plan && prod.plans.filter(function (p) { return String(p.id) === plan; })[0];
            if (!planObj) { return ''; }
            return HB_planFollowExact(prod, offer, planObj) ? plan : '';
        };
        var HB_planFollowExact = function (prod, offer, planObj) {
            var plan = String(planObj.id);
            var targets = typeof HB_variantTargets === 'function' ? HB_variantTargets(offer, prod) : null;
            var addable = (prod.variants || []).filter(function (v) { return !targets || targets.indexOf(Number(v.id)) !== -1; });
            var exact = function (v) {
                var a = v.pa && v.pa[plan];
                if (!a || !HB_variantTakesPlan(v.id, plan)) { return false; }
                var shown = HB_planAllocPrice(PriceCalculator.toDecimal(Math.round(Number(v.price))), planObj);
                return shown !== null && PriceCalculator.toCents(shown) === Math.round(Number(a[0]));
            };
            return !!(addable.length && addable.every(exact));
        };
        var HB_followableCache = null;
        window.HB_themePlanFollowable = function () {
            if (!HB_themePlanPossible() || typeof HB_planAllocPrice !== 'function') { return false; }
            var d = window.HB_DATA, prod = d.product, offer = d.offers.vd[0];
            var vs = prod.variants || [];
            var key = [vs.length, prod.variants_count, vs.map(function (v) { return v.id + ':' + v.price; }).join(','),
                prod.plans.map(function (pl) { return pl.id + ':' + JSON.stringify(pl.adj || null); }).join(',')].join('|');
            var c = HB_followableCache;
            if (c && c.prod === prod && c.offer === offer && c.key === key) { return c.val; }
            var val = !(Number(prod.variants_count) > vs.length) && prod.plans.every(function (pl) { return HB_planFollowExact(prod, offer, pl); });
            HB_followableCache = { prod: prod, offer: offer, key: key, val: val };
            return val;
        };
        var HB_planBox = function () { return document.querySelector('#moose-vd__container, #moose-vd__container-default'); };
        var HB_ownChooser = function (c, keep) {
            var box = c && c.querySelector('.moose-vd__plans[data-hb-plans]');
            if (!box) { return false; }
            var was = box.hasAttribute('data-hb-deferred');
            if (was && keep) { return false; }
            if (typeof window.HB_planDefer === 'function' && window.HB_planDefer(c)) { return false; }
            if (was && typeof HB_vdPlanInit === 'function') {
                HB_vdPlanInit(c);
                if (typeof VD_recalculateAllPrices === 'function') { try { VD_recalculateAllPrices(); } catch (err) { } }
            }
            return true;
        };
        window.HB_themePlanSync = function (keep) {
            try {
                var c = HB_planBox();
                if (!c || typeof HB_vdApplyPlan !== 'function' || HB_ownChooser(c, keep === true)) { return false; }
                var plan = window.HB_themePlanFollowed();
                if (!plan && !c.hasAttribute('data-hb-theme-applied')) { return false; }
                var blocks = c.querySelectorAll('.moose-vd__option-block[data-hb-tier]');
                var stale = String(c.getAttribute('data-hb-plan') || '') !== plan;
                blocks.forEach(function (b) { if ((b.getAttribute('data-hb-theme-plan') || '') !== plan) { stale = true; } });
                if (!stale) { return false; }
                if (!HB_vdApplyPlan(c, plan)) { return false; }
                blocks.forEach(function (b) { b.setAttribute('data-hb-theme-plan', plan); });
                if (plan) { c.setAttribute('data-hb-theme-applied', plan); } else { c.removeAttribute('data-hb-theme-applied'); }
                if (typeof VD_recalculateAllPrices === 'function') { try { VD_recalculateAllPrices(); } catch (err) { } }
                return true;
            } catch (e) { return false; }
        };
        window.HB_themePlanBind = function () {
            if (window.__hbThemePlanBound || typeof MutationObserver === 'undefined' || !HB_themePlanPossible()) { return false; }
            window.__hbThemePlanBound = true;
            var hbTpQueued = false, hbTpKeep = true;
            var hbTpRun = function (e) {
                hbTpKeep = hbTpKeep && !!(e && (e.type === 'pointerdown' || e.type === 'focusin'));
                if (hbTpQueued) { return; }
                hbTpQueued = true;
                Promise.resolve().then(function () { var k = hbTpKeep; hbTpQueued = false; hbTpKeep = true; window.HB_themePlanSync(k); });
            };
            ['change', 'input', 'pointerdown', 'focusin'].forEach(function (ev) { document.addEventListener(ev, hbTpRun, true); });
            new MutationObserver(function (records) {
                for (var i = 0; i < records.length; i++) {
                    var r = records[i], t = r.target;
                    if (r.type === 'attributes') { if (t && (t.name === 'selling_plan' || t.name === 'id')) { hbTpRun(); return; } continue; }
                    var nodes = [].slice.call(r.addedNodes || []).concat([].slice.call(r.removedNodes || []));
                    for (var j = 0; j < nodes.length; j++) {
                        var n = nodes[j];
                        if (n.nodeType === 1 && (n.name === 'selling_plan' || n.tagName === 'FORM' || (n.classList && n.classList.contains('moose-vd__option-block'))
                            || (n.querySelector && n.querySelector('[name="selling_plan"], .moose-vd__option-block')))) { hbTpRun(); return; }
                    }
                }
            }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['value', 'checked', 'disabled', 'selected'] });
            hbTpRun();
            return true;
        };
        window.HB_themePlanBind();
        window.HB_applySellingPlan = function (items) {
            try {
                var c = HB_planBox();
                var ours = HB_ownChooser(c, true);
                if (!ours) { window.HB_themePlanSync(true); }
                var plan = ours ? window.HB_vdSellingPlan() : window.HB_themePlanFollowed();
                if (!plan) { return items; }
                var d = window.HB_DATA;
                var vdIds = {};
                (d && d.offers && d.offers.vd || []).forEach(function (o) { vdIds[String(o.id)] = 1; });
                (Array.isArray(items) ? items : []).forEach(function (it) {
                    var id = it && it.properties && String(it.properties.__happybundle_id || '').replace(/#gift$/, '');
                    if (!id || !vdIds[id] || /#gift$/.test(String(it.properties.__happybundle_id))) { return; }
                    if (ours || HB_variantTakesPlan(it.id, plan)) { it.selling_plan = plan; }
                });
            } catch (e) { }
            return items;
        };
        window.HB_applyMainPlan = function (items, formData, variantId, ppiOffer) {
            try {
                var plan = (formData && typeof formData.getAll === 'function' ? formData.getAll('selling_plan') : []).map(String).filter(function (x) { return /^\d+$/.test(x); })[0];
                var vid = String(variantId || '').replace(/\D/g, '');
                if (!plan || !vid || !HB_variantTakesPlan(vid, plan)) { return items; }
                var prod = window.HB_DATA && window.HB_DATA.product;
                var v = (prod && prod.variants || []).filter(function (x) { return String(x.id) === vid; })[0];
                var a = v && v.pa && v.pa[plan];
                var samePrice = !!(a && Math.round(Number(a[0])) === Math.round(Number(v.price)));
                var choiceCard = !!(window.HB_CHOICE && window.HB_CHOICE.sel === 'a');
                var fbtTotal = !!document.querySelector('.moose-addons__fbt');
                (Array.isArray(items) ? items : []).forEach(function (it) {
                    if (!it || String(it.id) !== vid || it.selling_plan) { return; }
                    var p = it.properties || {};
                    if (Object.prototype.hasOwnProperty.call(p, '__happybundle_fixed_bundle')) { return; }
                    var claim = String(p.__happybundle_id || '');
                    var ppi = !!(claim && ppiOffer && claim === String(ppiOffer));
                    if (claim && !ppi) { return; }
                    if ((ppi || choiceCard || fbtTotal) && !samePrice) { return; }
                    it.selling_plan = plan;
                });
            } catch (e) { }
            return items;
        };
        window.HB_labelLines = function (items) {
            try {
                (Array.isArray(items) ? items : []).forEach(function (it) {
                    var p = it && it.properties;
                    if (!p || !p.__happybundle_id || p._hb_offer) { return; }
                    var label = HB_offerLabel(p.__happybundle_id, items);
                    if (label) { p._hb_offer = label; }
                });
            } catch (e) { }
            return items;
        };
        window.HB_offerLabel = HB_offerLabel;
        window.HB_atcBeacon = function (items) {
            try {
                if (navigator.webdriver) { return; }
                var ids = {};
                (Array.isArray(items) ? items : []).forEach(function (it) {
                    var p = it && it.properties;
                    var id = p && (p.__happybundle_id || '');
                    if (!id && p && p.__happybundle_fixed_bundle) { try { id = (JSON.parse(p.__happybundle_fixed_bundle)[0] || {}).__happybundle_id || ''; } catch (e) { id = ''; } }
                    id = id ? String(id).replace(/#(gift|inc)$|^.*#full$/, '') : '';
                    if (id) { ids[id] = 1; }
                });
                var atc = Object.keys(ids).filter(function (id) { return !HB_carted[id]; });
                if (!atc.length) { return; }
                var views = atc.filter(function (id) { return !HB_seen[id]; });
                atc.forEach(function (id) { HB_carted[id] = 1; });
                views.forEach(function (id) { HB_seen[id] = 1; });
                HB_send(views, atc);
            } catch (e) { }
        };
        function HB_previewToken() {
            try { return new URLSearchParams(window.location.search).get('hb_preview') || ''; } catch (e) { return ''; }
        }
        function HB_previewRibbon(words, failed) {
            if (!words || !document.body) { return; }
            var text = (failed ? words.expired : words.title) || '';
            var el = typeof HB_previewTag === 'function' ? HB_previewTag(document) : null;
            if (el) {
                el.querySelector('.hb-preview-ribbon__title').textContent = text;
                var more = el.querySelector('.hb-preview-ribbon__more');
                if (!failed && words.note && !more.querySelector('.hb-preview-ribbon__line')) {
                    var line = document.createElement('div');
                    line.className = 'hb-preview-ribbon__line';
                    line.textContent = words.note;
                    more.insertBefore(line, more.firstChild);
                }
                HB_previewTagOpen(el, !more.hidden);
            } else {
                el = document.querySelector('.hb-preview-ribbon') || document.createElement('div');
                el.className = 'hb-preview-ribbon';
                el.setAttribute('role', 'status');
                el.style.cssText = 'all:initial;position:fixed;left:12px;bottom:12px;z-index:2147483000;display:block;box-sizing:border-box;max-width:min(300px,calc(100vw - 24px));padding:6px 10px;border-radius:8px;background:#1a1a1a;color:#fff;font:600 13px/1.35 system-ui,-apple-system,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25);pointer-events:none';
                el.textContent = text;
                document.body.appendChild(el);
            }
            HB_previewRibbonClearBar(el, 0);
        }
        function HB_previewRibbonClearBar(el, tries) {
            var bar = document.getElementById('PBarNextFrameWrapper') || document.getElementById('preview-bar-iframe');
            var r = bar && bar.getBoundingClientRect ? bar.getBoundingClientRect() : null;
            var up = r && r.height > 0 && r.height < window.innerHeight / 2 && r.top < window.innerHeight;
            el.style.bottom = (up ? Math.max(12, Math.round(window.innerHeight - r.top + 12)) : 12) + 'px';
            if (tries < 20) { setTimeout(function () { HB_previewRibbonClearBar(el, tries + 1); }, 500); }
        }
        function HB_moreAssets(want) {
            var base = window.HB_BOOT.assets.happybundleJs;
            return want.reduce(function (p, w) {
                if (w[0]) { return p; }
                return p.then(function () {
                    return new Promise(function (resolve) {
                        var s = document.createElement('script');
                        s.src = base.replace(/happybundle\.js(?=\?|$)/, w[1]);
                        s.onload = resolve;
                        s.onerror = resolve;
                        document.head.appendChild(s);
                    });
                });
            }, Promise.resolve());
        }
        window.HB_moreAssets = HB_moreAssets;
        function HB_previewAssets(data) {
            var vd = data.offers.vd && data.offers.vd[0];
            var want = [
                [typeof HB_renderFixedBundle === 'function', 'happybundle-render.js'],
                [!data.offers.fb.length || !data.market || data.market.currency === data.cfg.shop_currency || !!window.HB_fbMarket, 'happybundle-market.js'],
                [!(vd && vd.subs === true && data.product && Array.isArray(data.product.plans) && data.product.plans.length) || typeof window.HB_vdPlansHtml === 'function', 'happybundle-subscribe.js'],
                [!(vd && Array.isArray(vd.tiers) && vd.tiers.some(function (t) { return t && t.giftChoice && t.giftChoice.items && t.giftChoice.items.length; })) || typeof window.HB_choiceRow === 'function', 'happybundle-giftchoice.js'],
                [!(vd && vd.builder === true) || typeof window.HB_renderMixMatch === 'function', 'happybundle-mixmatch.js'],
                [typeof HB_resolveComponents === 'function', 'happybundle-sf.js'],
                [typeof HB_stampCart === 'function', 'happybundle-stamp.js'],
            ];
            return HB_moreAssets(want);
        }
        function HB_lowLoad(data, live) {
            var o = (data && data.offers) || {}, boot = window.HB_BOOT;
            var on = [{ adv: data && data.cfg }].concat(o.vd || [], o.addon || []).some(function (x) { return !!(x && x.adv && x.adv.urgency && x.adv.urgency.low_stock_all); });
            if (!on) { return null; }
            var known = live || !!data.preview || !!(boot && boot.appStock);
            var go = function () { return typeof window.HB_lowDraw === 'function' ? window.HB_lowDraw(data, known) : null; };
            if (typeof window.HB_lowDraw === 'function') { return go(); }
            return boot && boot.assets && boot.assets.happybundleJs ? HB_moreAssets([[false, 'happybundle-lowstock.js']]).then(go) : null;
        }
        window.HB_lowLoad = HB_lowLoad;
        document.addEventListener('happybundle:ready', function () { HB_lowLoad(window.HB_DATA); });
        function HB_previewAddons(list, entry) {
            var pids = function (o) {
                var refs = o && Array.isArray(o.products) && o.products.length ? o.products : (o && o.product ? [o.product] : []);
                return refs.map(function (r) { return r && r.pid != null ? String(r.pid) : ''; }).filter(function (p) { return p !== ''; });
            };
            var mine = pids(entry), at = -1, out = [];
            list.forEach(function (o) {
                var competes = String(o.id) === String(entry.id) || pids(o).some(function (p) { return mine.indexOf(p) !== -1; });
                if (competes) { if (at === -1) { at = out.length; } return; }
                out.push(o);
            });
            out.splice(at === -1 ? 0 : at, 0, entry);
            return out;
        }
        function HB_previewMerge(own, res) {
            var doc = res.data, type = res.type, entry = doc.offers[type][0];
            var data = own;
            if (own) {
                own.offers = own.offers || { fb: [], vd: [], addon: [] };
                var had = Array.isArray(own.offers[type]) && own.offers[type].length > 0;
                if (type === 'addon') {
                    own.offers.addon = HB_previewAddons(own.offers.addon || [], entry);
                } else {
                    own.offers[type] = [entry];
                }
                own.products = own.products || {};
                Object.keys(doc.products || {}).forEach(function (k) { if (!own.products[k]) { own.products[k] = doc.products[k]; } });
                if (!own.product) { own.product = doc.product; }
                if (!had && own.cfg) { own.cfg.css_in_head = false; }
            } else {
                data = doc;
                data.v1 = { fb: true, vd: true, addon: true };
            }
            data.v1 = data.v1 || { fb: true, vd: true, addon: true };
            data.v1[type] = false;
            if (type === 'fb') { data.offers.vd = []; data.v1.vd = false; }
            if (res.design && typeof res.design === 'object') {
                data.cfg = data.cfg || {};
                var plain = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); };
                var lay = function (into, over) {
                    var out = Object.assign({}, plain(into) ? into : {});
                    Object.keys(over).forEach(function (k) { if (over[k] === null) { delete out[k]; } else { out[k] = over[k]; } });
                    return out;
                };
                if (plain(res.design.style)) { data.cfg.style = lay(data.cfg.style, res.design.style); }
                if (plain(res.design.cfg)) {
                    Object.keys(res.design.cfg).forEach(function (k) {
                        var v = res.design.cfg[k];
                        data.cfg[k] = plain(v) ? lay(data.cfg[k], v) : v;
                    });
                }
                if (plain(res.design.themeSettings)) {
                    data.cfg.themeSettings = Object.assign({}, data.cfg.themeSettings || {});
                    Object.keys(res.design.themeSettings).forEach(function (t) {
                        if (plain(res.design.themeSettings[t])) { data.cfg.themeSettings[t] = lay(data.cfg.themeSettings[t], res.design.themeSettings[t]); }
                    });
                }
            }
            data.preview = { id: String(entry.id), type: type, live: res.live === true, cartNote: (res.ribbon && res.ribbon.cartNote) || '',
                cartNoteLink: (res.ribbon && res.ribbon.cartNoteLink) || '', guideUrl: (res.ribbon && res.ribbon.guideUrl) || '' };
            return data;
        }
        function HB_previewDesignCss(design, doc) {
            if (!design || typeof design.css !== 'string' || design.css === '' || !doc.head || doc.getElementById('hb-preview-design')) { return; }
            var st = doc.createElement('style');
            st.id = 'hb-preview-design';
            st.textContent = design.css;
            doc.head.appendChild(st);
        }
        window.HB_previewDesignCss = HB_previewDesignCss;
        function HB_testTokenToCart(token) {
            var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
            return fetch(root + 'cart/update.js', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ attributes: { __hb_test: token } }),
            }).then(function (r) {
                if (!r.ok) { consoleLog('[happybundle] test link: cart attribute not set (' + r.status + ')'); }
            }).catch(function (e) { consoleLog('[happybundle] test link: cart attribute not set'); });
        }
        function HB_previewPlanPrices(data) {
            var prod = data && data.product;
            var missing = prod && Array.isArray(prod.plans) && prod.plans.length && prod.handle
                && (prod.variants || []).some(function (v) { return Array.isArray(v.plans) && v.plans.length && !v.pa; });
            if (!missing || typeof fetch !== 'function') { return Promise.resolve(); }
            var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
            return fetch(root + 'products/' + encodeURIComponent(prod.handle) + '.js', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (js) {
                    if (!js || String(js.id) !== String(prod.id)) { return; }
                    var byId = {};
                    if (prod.variants_count == null && Array.isArray(js.variants)) { prod.variants_count = js.variants.length; }
                    (js.variants || []).forEach(function (v) { byId[String(v.id)] = v; });
                    prod.variants.forEach(function (v) {
                        var src = byId[String(v.id)];
                        if (v.pa || !src || !Array.isArray(src.selling_plan_allocations) || Math.round(Number(src.price)) !== Math.round(Number(v.price))) { return; }
                        var pa = {};
                        src.selling_plan_allocations.forEach(function (a) {
                            if (!a || !/^\d+$/.test(String(a.selling_plan_id)) || !(Number(a.price) >= 0)) { return; }
                            pa[String(a.selling_plan_id)] = [Math.round(Number(a.price)), Math.round(Number(a.compare_at_price) || 0), Math.round(Number(a.per_delivery_price != null ? a.per_delivery_price : a.price))];
                        });
                        if (Object.keys(pa).length) { v.pa = pa; }
                    });
                })
                .catch(function () { });
        }
        window.HB_previewPlanPrices = HB_previewPlanPrices;
        function HB_previewStripToken(ribbon, href) {
            if (ribbon) { return; }
            try {
                var u = new URL(href || window.location.href);
                if (u.searchParams.has('hb_preview')) {
                    u.searchParams.delete('hb_preview');
                    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
                }
            } catch (e) { }
        }
        window.HB_previewStripToken = HB_previewStripToken;
        function HB_previewBoot(token) {
            var boot = window.HB_BOOT || {};
            var fallback = function () { if (!HB_v2Boot()) { getOffersData(); } };
            if (!boot.product || !boot.product.id) { fallback(); return; }
            window.HB_PREVIEW = true;
            fetch(window.appUrl + '/api/store_preview', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: token, shop_permanent_domain: boot.shopDomain, product_id: boot.product.id,
                    locale: (window.Shopify && window.Shopify.locale) || 'en', country: (window.Shopify && window.Shopify.country) || '' }),
            }).then(function (r) {
                return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j || {} }; });
            }).then(function (res) {
                var j = res.j;
                if (!res.ok || !j.ok || !j.data || !j.data.offers || !j.type || !j.data.offers[j.type] || !j.data.offers[j.type][0]) {
                    consoleLog('[happybundle] store preview not drawn: ' + (j.error || 'no answer'));
                    HB_previewStripToken(j.ribbon);
                    HB_previewRibbon(j.ribbon, true);
                    fallback();
                    return;
                }
                var data = HB_previewMerge(HB_pageData(), j);
                HB_previewDesignCss(j.design, document);
                var ready = j.test === true ? HB_testTokenToCart(token) : Promise.resolve();
                return ready.then(function () { return HB_previewPlanPrices(data); }).then(function () { return HB_previewAssets(data); }).then(function () {
                    HB_previewRibbon(j.ribbon, false);
                    HB_previewStripToken(j.ribbon);
                    if (!HB_v2Boot(data)) { fallback(); return; }
                    if (data.preview && data.preview.live !== true && typeof HB_previewCartNote === 'function') { HB_previewCartNote(data, document); }
                });
            }).catch(function (e) {
                console.error('[happybundle] store preview failed:', e);
                fallback();
            });
        }
        function HB_featuredBoot() {
            var forms = HB_featuredForms(document);
            var pids = [];
            forms.forEach(function (f) { var v = String(f.querySelector('input[name="product-id"]').value); if (pids.indexOf(v) === -1) { pids.push(v); } });
            if (pids.length !== 1) { return false; }
            var root = HB_featuredRoot(forms[0]);
            var path = HB_featuredPath(root);
            if (!root || !path) { return false; }
            consoleLog('[happybundle] featured bundle ' + pids[0] + ': drawing it from ' + path);
            window.HB_FEATURED = { pid: pids[0], root: root, state: 'loading' };
            HB_fetchPageData(path, pids[0])
                .then(function (data) {
                    if (!data) {
                        window.HB_FEATURED.state = 'none';
                        getOffersData();
                        return;
                    }
                    data.offers.vd = []; data.offers.addon = [];
                    data.v1 = { fb: false, vd: true, addon: true };
                    data.cfg = data.cfg || {};
                    data.cfg.stickyAtc = false;
                    data.cfg.css_in_head = false;
                    data.cfg.selectors = Object.assign({}, data.cfg.selectors || {}, { add_to: null });
                    data.__featuredRoot = root;
                    return HB_previewAssets(data).then(function () {
                        if (!HB_v2Boot(data)) { window.HB_FEATURED.state = 'none'; getOffersData(); return; }
                        window.HB_FEATURED.state = 'drawn';
                    });
                })
                .catch(function (e) {
                    consoleLog('[happybundle] featured bundle not drawn', e);
                    window.HB_FEATURED.state = 'none';
                    getOffersData();
                });
            return true;
        }
        window.HB_featuredBoot = HB_featuredBoot;
        function HB_fetchPageData(path, pid) {
            return fetch(path, { credentials: 'same-origin', headers: { accept: 'text/html' } })
                .then(function (r) { return r.ok ? r.text() : ''; })
                .then(function (html) {
                    var m = /<script[^>]*\bid="hb-data"[^>]*>([\s\S]*?)<\/script>/.exec(html || '');
                    var data = null;
                    try { data = m ? (function (d) { return typeof d === 'string' ? JSON.parse(d.replace(/<!--[\s\S]*?-->/g, '')) : d; })(JSON.parse(m[1].replace(/<!--[\s\S]*?-->/g, ''))) : null; } catch (e) { data = null; }
                    if (!data || data.v !== 2 || !data.product || String(data.product.id) !== String(pid) || !data.offers || !(data.offers.fb || []).length || !data.v1 || data.v1.fb !== false) {
                        return null;
                    }
                    return data;
                });
        }
        window.HB_fetchPageData = HB_fetchPageData;
        var HB_GROUP = { pages: {}, busy: 0, page0: null, pid0: null };
        window.HB_GROUP = HB_GROUP;
        function HB_groupContainer() {
            return document.getElementById('moose-fb__container') || document.getElementById('moose-fb__container-default');
        }
        function HB_groupData(pid, path) {
            if (HB_GROUP.pages[pid]) { return HB_GROUP.pages[pid]; }
            var p = HB_fetchPageData(path, pid).then(function (d) {
                if (!d) { delete HB_GROUP.pages[pid]; }
                return d;
            }, function (e) { delete HB_GROUP.pages[pid]; throw e; });
            HB_GROUP.pages[pid] = p;
            return p;
        }
        function HB_memberPrep(page, member, pid) {
            if (!member || !member.market || !page.market || member.market.currency !== page.market.currency) {
                consoleLog('[happybundle] bundle ' + pid + ' not drawn here (no data or another currency)');
                return Promise.resolve(null);
            }
            member.offers.vd = []; member.offers.addon = [];
            member.v1 = { fb: false, vd: true, addon: true };
            member.cfg = page.cfg;
            HB_abFilter(member);
            HB_targetFilter(member, window.HB_BOOT && window.HB_BOOT.viewer);
            if (!member.offers.fb.length) { return Promise.resolve(null); }
            return HB_resolveComponents(member).then(function (r) {
                member.products = r.products;
                member.__unresolved = r.unresolved;
                member.__absent = r.absent || [];
                var o = member.offers.fb[0];
                var needs = [];
                [].concat(o.buy || [], o.buyXGetY ? (o.get || []) : []).forEach(function (c) {
                    needs.push(c.gid);
                    (c.choices || []).forEach(function (ch) { needs.push(ch.gid); });
                });
                if (needs.some(function (g) { return (r.unresolved || []).indexOf(g) !== -1; })) { return null; }
                member.products = Object.assign({}, page.products || {}, member.products || {});
                member.__bundleProduct = member.product;
                member.product = page.product;
                return member;
            });
        }
        window.HB_memberPrep = HB_memberPrep;
        function HB_bundleDraw(page, member, box) {
            var rendered = HB_renderFixedBundle(member);
            if (!rendered) { return null; }
            page.offers.fb = member.offers.fb;
            page.products = member.products;
            page.__unresolved = member.__unresolved;
            page.__absent = member.__absent;
            page.__bundleProduct = member.__bundleProduct;
            page.fbd = member.fbd;
            box.innerHTML = hbLocalisePriceHtml(rendered.html);
            if (typeof HB_offerMark === 'function') { HB_offerMark(box, 'fb', rendered.offerId); }
            if (typeof HB_inkWatch === 'function') { HB_inkWatch(box); }
            if (window.HappyBundleOffers) { window.HappyBundleOffers.fixed_bundles = rendered; }
            if (typeof FB_recalculateAllPrices === 'function') { FB_recalculateAllPrices(); }
            if (typeof HB_fbStockRefresh === 'function') { HB_fbStockRefresh(); }
            return rendered;
        }
        function HB_groupSwitch(pid, path) {
            pid = String(pid);
            var page = window.HB_DATA;
            var box = HB_groupContainer();
            if (!page || !box || page.__featuredRoot) { return Promise.resolve(false); }
            var cur = box.querySelector('.hb-grp__card--on');
            if (cur && cur.getAttribute('data-hb-grp-pid') === pid) { return Promise.resolve(false); }
            var token = ++HB_GROUP.busy;
            var src = pid === HB_GROUP.pid0 ? Promise.resolve(JSON.parse(HB_GROUP.page0)) : HB_groupData(pid, path).then(function (d) { return d && JSON.parse(JSON.stringify(d)); });
            return src.then(function (member) {
                if (token !== HB_GROUP.busy) { return false; }
                return HB_memberPrep(page, member, pid).then(function (member) {
                    if (!member || token !== HB_GROUP.busy) { return false; }
                    var rendered = HB_bundleDraw(page, member, box);
                    if (!rendered) { return false; }
                    HB_impressions(rendered, null, null);
                    try {
                        if (window.history && history.replaceState && path) { history.replaceState(history.state, '', path); }
                    } catch (e) { }
                    var on = box.querySelector('.hb-grp__card--on');
                    if (on && document.activeElement && document.activeElement.closest && document.activeElement.closest('.hb-grp')) { try { on.focus(); } catch (e) { } }
                    HB_emit('hb:group-switch', { pid: pid, offerId: rendered.offerId });
                    return true;
                });
            }).catch(function (e) {
                consoleLog('[happybundle] group switch failed', e);
                return false;
            });
        }
        window.HB_groupSwitch = HB_groupSwitch;
        function HB_groupBoot() {
            var page = window.HB_DATA;
            var box = HB_groupContainer();
            if (!page || !box || page.__featuredRoot || HB_GROUP.page0) { return; }
            var cards = box.querySelectorAll('.hb-grp__card[data-hb-grp-pid]');
            if (cards.length < 2) { return; }
            HB_GROUP.pid0 = String(page.product && page.product.id);
            HB_GROUP.page0 = JSON.stringify(page);
            var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 1500); };
            idle(function () {
                [].forEach.call(cards, function (c) {
                    var pid = c.getAttribute('data-hb-grp-pid');
                    if (pid !== HB_GROUP.pid0) { HB_groupData(pid, c.getAttribute('data-hb-grp-path')).catch(function () { }); }
                });
            });
        }
        window.HB_groupBoot = HB_groupBoot;
        window.addEventListener('happyBundleOffersSet', function () { setTimeout(HB_groupBoot, 0); });
        function HB_groupTap(e) {
            var card = e.target && e.target.closest ? e.target.closest('.hb-grp__card[data-hb-grp-pid]') : null;
            if (!card || card.classList.contains('hb-grp__card--on')) { return; }
            if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') { return; }
            e.preventDefault();
            HB_groupSwitch(card.getAttribute('data-hb-grp-pid'), card.getAttribute('data-hb-grp-path'));
        }
        document.addEventListener('click', HB_groupTap);
        document.addEventListener('keydown', HB_groupTap);
        function HB_choiceBox() { return HB_groupContainer(); }
        function HB_choiceMember(pid) {
            var C = window.HB_CHOICE;
            var m = (C.cp.m || []).filter(function (x) { return String(x.pid) === String(pid); })[0];
            if (!m) { return Promise.resolve(null); }
            var path = HB_choiceRoot() + 'products/' + m.h;
            if (!C.pages[pid]) {
                C.pages[pid] = HB_fetchPageData(path, pid).then(function (d) { if (!d) { delete C.pages[pid]; } return d; }, function (e) { delete C.pages[pid]; throw e; });
            }
            return C.pages[pid].then(function (d) {
                if (!d) { return null; }
                var member = JSON.parse(JSON.stringify(d));
                member.offers.fb = member.offers.fb.map(function (o) { var c = Object.assign({}, o); delete c.grp; return c; });
                return HB_memberPrep(C.data, member, pid).then(function (mm) {
                    if (!mm) { return null; }
                    var rendered = HB_renderFixedBundle(mm);
                    if (!rendered) { return null; }
                    return { member: mm, rendered: rendered };
                });
            });
        }
        function HB_choiceOffer(C) {
            var cfg = C.data.cfg || {};
            var r = C.rendered && C.rendered.rendered;
            var css = (!cfg.css_in_head && cfg.css && cfg.css.fb) || {};
            var ts = (cfg.themeSettings && cfg.themeSettings.fb) || {};
            var fbAnswer = r ? Object.assign({}, r) : {
                cssMerchantFixedBundle: css.merchant || '', cssCustomizationFixedBundle: css.customization || '',
                selectedFixedBundleTheme: (cfg.themes && cfg.themes.fb) || 'dawn',
                showOptionNextToOptionName: (ts.FB_showOptionNextToOptionName && ts.FB_showOptionNextToOptionName !== '0') ? 1 : 0,
            };
            return Object.assign(fbAnswer, { html: HB_renderChoice(C.data, C), offerIsAvailable: true, choice: C.sel });
        }
        function HB_choiceApply(C) {
            var page = C.data, r = C.rendered;
            if (r) {
                page.offers.fb = r.member.offers.fb;
                page.products = r.member.products;
                page.__unresolved = r.member.__unresolved;
                page.__absent = r.member.__absent;
                page.__bundleProduct = r.member.__bundleProduct;
            } else {
                page.offers.fb = [];
                page.__bundleProduct = null;
            }
        }
        function HB_choiceKey(want, data) {
            var cp = data.cp;
            var k = String(want || 'a');
            if (k.charAt(0) === 'b' && cp.m.some(function (m) { return 'b' + m.pid === k; })) { return k; }
            if (k.charAt(0) === 's' && (cp.s || []).some(function (x) { return 's' + x.pid === k && data.products && data.products[String(x.pid)]; })) { return k; }
            return 'a';
        }
        function HB_choiceBoot(data) {
            var cp = data.cp;
            if (!cp || !Array.isArray(cp.m) || !cp.m.length || data.__featuredRoot) { return false; }
            if (!window.HB_fbMarket && data.market && data.cfg && data.cfg.shop_currency && data.market.currency !== data.cfg.shop_currency) { HB_settle(); return true; }
            if (HB_noForm(data, { fb: false, vd: false, addon: false })) { return true; }
            data.offers = data.offers || {};
            data.offers.vd = []; data.offers.addon = []; data.offers.fb = [];
            data.v1 = { fb: false, vd: true, addon: true };
            data.cfg = data.cfg || {};
            data.cfg.stickyAtc = false;
            var C = window.HB_CHOICE = { data: data, cp: cp, sel: 'a', pages: {}, busy: 0, rendered: null, solo: {}, aloneId: HB_choiceAloneId(data) };
            var first = HB_choiceKey(cp.d, data);
            var start = first.charAt(0) === 'b' ? HB_choiceMember(first.slice(1)).catch(function () { return null; }) : Promise.resolve(null);
            start.then(function (r) {
                if (first.charAt(0) === 'b' && !r) { first = 'a'; }
                C.sel = first; C.rendered = r;
                HB_choiceApply(C);
                var offers = HB_v2Offers(data, HB_choiceOffer(C), null, null, null);
                offers.stickyAtc = false; offers.urgency = null;
                window.HappyBundleOffers = offers;
                if (r) { HB_impressions(r.rendered, null, null); }
            }).catch(function (e) {
                console.error('[happybundle] bundle choice failed:', e);
                HB_settle();
            });
            return true;
        }
        window.HB_choiceBoot = HB_choiceBoot;
        function HB_choiceDraw(C) {
            var box = HB_choiceBox();
            if (!box) { return; }
            var focused = document.activeElement && document.activeElement.closest && document.activeElement.closest('.hb-cp');
            box.innerHTML = hbLocalisePriceHtml(HB_renderChoice(C.data, C));
            if (typeof HB_inkWatch === 'function') { HB_inkWatch(box); }
            if (window.HappyBundleOffers) { window.HappyBundleOffers.fixed_bundles = HB_choiceOffer(C); }
            if (focused) { var on = box.querySelector('.hb-cp__card.hb-grp__card--on'); if (on) { try { on.focus(); } catch (e) { } } }
        }
        function HB_choicePick(key) {
            var C = window.HB_CHOICE;
            if (!C || !C.sel || key === C.sel) { return Promise.resolve(false); }
            var token = ++C.busy;
            var src = key.charAt(0) === 'b' ? HB_choiceMember(key.slice(1)) : Promise.resolve(null);
            return src.then(function (r) {
                if (token !== C.busy) { return false; }
                if (key.charAt(0) === 'b' && !r) { consoleLog('[happybundle] bundle choice: ' + key + ' not drawn here'); return false; }
                C.sel = key; C.rendered = r;
                HB_choiceApply(C);
                HB_choiceDraw(C);
                if (typeof window.HB_choiceTheme === 'function') { window.HB_choiceTheme(key !== 'a'); }
                if (r) {
                    if (typeof FB_recalculateAllPrices === 'function') { FB_recalculateAllPrices(); }
                    if (typeof HB_fbStockRefresh === 'function') { HB_fbStockRefresh(); }
                    HB_impressions(r.rendered, null, null);
                }
                HB_emit('hb:choice', { card: key, offerId: r ? r.rendered.offerId : null });
                return true;
            }).catch(function (e) {
                consoleLog('[happybundle] bundle choice failed', e);
                return false;
            });
        }
        window.HB_choicePick = HB_choicePick;
        function HB_choiceLines(themeVariantId, themeQuantity) {
            var C = window.HB_CHOICE;
            if (!C || !C.sel || C.data !== window.HB_DATA) { return null; }
            var k = C.sel;
            if (k.charAt(0) === 'b') { return C.rendered ? null : false; }
            if (k === 'a') {
                var id = String(themeVariantId || C.aloneId || '');
                if (!/^\d+$/.test(id)) { return false; }
                return [{ id: Number(id), quantity: Math.max(1, parseInt(themeQuantity, 10) || 1) }];
            }
            var pid = k.slice(1);
            var v = HB_choiceVariant((C.data.products || {})[pid], C.solo[pid]);
            return v && v.available !== false ? [{ id: Number(v.id), quantity: 1 }] : false;
        }
        window.HB_choiceLines = HB_choiceLines;
        function HB_choiceTap(e) {
            var card = e.target && e.target.closest ? e.target.closest('.hb-cp__card[data-hb-cp]') : null;
            if (!card || card.classList.contains('hb-grp__card--on')) { return; }
            if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') { return; }
            e.preventDefault();
            HB_choicePick(card.getAttribute('data-hb-cp'));
        }
        document.addEventListener('click', HB_choiceTap);
        document.addEventListener('keydown', HB_choiceTap);
        document.addEventListener('change', function (e) {
            var t = e.target, C = window.HB_CHOICE;
            if (!C || !t || !t.classList || !t.classList.contains('hb-cp__variant')) { return; }
            C.solo[t.getAttribute('data-hb-cp-pid')] = t.value;
            HB_choiceDraw(C);
            var sel = HB_choiceBox() && HB_choiceBox().querySelector('.hb-cp__variant');
            if (sel) { try { sel.focus(); } catch (err) { } }
        });
        (function () {
            var follow = function () {
                var C = window.HB_CHOICE;
                if (!C || !C.sel) { return; }
                var id = HB_choiceAloneId(C.data);
                if (id && id !== C.aloneId) { C.aloneId = id; HB_choiceDraw(C); }
            };
            var soon = function () { [0, 400, 1200, 2500].forEach(function (ms) { setTimeout(follow, ms); }); };
            document.addEventListener('change', function (e) { if (!(e.target && e.target.closest && e.target.closest('.hb-cp'))) { soon(); } });
            document.addEventListener('variant:change', soon);
            document.addEventListener('shopify:product:select', soon);
        })();
        function HB_lateHold() {
            var button = function () { var f = HB_productForms(document)[0]; return f ? HB_shownSubmit(f) : null; };
            var b = button(), top = b ? b.getBoundingClientRect().top : -1, y = window.scrollY, end = Date.now() + 4000;
            if (top < 0 || top >= window.innerHeight) { return; }
            var step = function () {
                b = button();
                var now = b ? b.getBoundingClientRect().top : top, moved = now - top;
                if (window.scrollY !== y) { top = now; }
                else if (Math.abs(moved) >= 1) {
                    window.scrollBy({ top: moved, behavior: 'instant' });
                    if (Math.abs(b.getBoundingClientRect().top - top) >= Math.abs(moved)) { window.scrollTo({ top: y, behavior: 'instant' }); return; }
                }
                y = window.scrollY;
                if (Date.now() < end) { window.requestAnimationFrame(step); }
            };
            window.requestAnimationFrame(step);
        }
        function HB_sfBoot() {
            if (window.HB_late) { try { HB_lateHold(); } catch (e) { } }
            var HB_previewWanted = HB_previewToken();
            if (HB_previewWanted) {
                HB_previewBoot(HB_previewWanted);
            } else if (!HB_v2Boot() && !HB_featuredBoot()) {
                getOffersData();
            }
        }
        var HB_sfBooted = false;
        function HB_widgetsGone() {
            if ((window.HB_LOADED || {}).widgets !== 2) { return false; }
            document.querySelectorAll('[id^="moose-"],.hb-cp').forEach(function (e) { e.remove(); });
            HB_settle();
            window.HB_reportError && HB_reportError('not loaded', 'happybundle.js');
            return true;
        }
        function HB_sfTry() {
            if (HB_sfBooted) { return; }
            var need = (window.HB_BOOT && Array.isArray(window.HB_BOOT.deps)) ? window.HB_BOOT.deps : ['theme'];
            var L = window.HB_LOADED || {};
            for (var i = 0; i < need.length; i++) { if (!L[need[i]]) { return; } }
            HB_sfBooted = true;
            window.HB_onDep = HB_widgetsGone;
            if (L.sf === 2) { window.HB_resolveComponents = async (d) => ({ products: d.products || {}, unresolved: d.missing || [] }); }
            if (L.vd === 2) { window.HB_renderVolumeDiscount = function () { return null; }; }
            window.HB_sfBoots = (window.HB_sfBoots || 0) + 1;
            HB_sfBoot();
        }
        window.HB_onDep = HB_sfTry;
        HB_sfTry();
        (function () {
            if (!(window.Shopify && window.Shopify.designMode) || !document.addEventListener) { return; }
            var OURS = '[id^="moose-fb__container"],[id^="moose-vd__container"],[id^="moose-addons__container"],.hb-cp';
            var timer = null;
            document.addEventListener('shopify:section:unload', function (e) {
                var sec = e.target;
                if (!sec || !sec.querySelectorAll) { return; }
                var mine = sec.querySelectorAll('[id^="moose-"],[data-hb-reserved],.hb-cp');
                for (var i = 0; i < mine.length; i++) { if (mine[i].parentNode) { mine[i].parentNode.removeChild(mine[i]); } }
            });
            document.addEventListener('shopify:section:load', function () {
                if (!HB_sfBooted) { return; }
                if (timer) { clearTimeout(timer); }
                timer = setTimeout(function () {
                    timer = null;
                    if (document.querySelector(OURS)) { return; }
                    window.HB_sfRedraws = (window.HB_sfRedraws || 0) + 1;
                    try { HB_sfBoot(); } catch (err) { consoleLog('[happybundle] editor redraw failed', err); }
                }, 50);
            });
        })();
            async function addToCart(atc_params)
            {
                const response = await fetch(((window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || "/") + "cart/add.js", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(atc_params)
                }).then;
                consoleLog("add to cart response:");
                consoleLog(response.ok);
                consoleLog("add to cart response.text:");
                consoleLog(response.text());
                if (!response.ok) {
                    const message = "An error has occured: ${response.status}";
                    throw new Error(message);
                }
            }
            var hasAddons = false;
            var hasVolumeDiscounts = false;
            var hasFixedBundles = false;
            var hasJS = false;
            var shouldConsoleLog = 0;
            var freeString = 'FREE';
            var translationSelectVariantsForAllProducts = '';
            var buttonAction = 'cart';
            var addToElement = null;
            var priceElements = null;
            var quantityElements = null;
            var variantElements = null;
            var atcButtonElements = null;
            var FB_showOptionNextToOptionName = false;
            function getOffers(offers) {
                if (HB_widgetsGone()) { return; }
                hasJS = ((typeof offers.js !== 'undefined') && (offers.js !== null));
                hasAddons = ((typeof offers.addons !== 'undefined') && (offers.addons !== null));
                hasVolumeDiscounts = ((typeof offers.volume_discounts !== 'undefined') && (offers.volume_discounts !== null));
                hasFixedBundles = ((typeof offers.fixed_bundles !== 'undefined') && (offers.fixed_bundles !== null));
                freeString = ((typeof offers.freeString !== 'undefined') && (offers.freeString !== null)) ? offers.freeString : 'FREE';
                shouldConsoleLog = ((typeof offers.shouldConsoleLog !== 'undefined') && (offers.shouldConsoleLog !== null)) ? offers.shouldConsoleLog : 0;
                translationSelectVariantsForAllProducts = ((typeof offers.translationSelectVariantsForAllProducts !== 'undefined') && (offers.translationSelectVariantsForAllProducts !== null)) ? offers.translationSelectVariantsForAllProducts : '';
                buttonAction = ((typeof offers.buttonAction !== 'undefined') && (offers.buttonAction !== null)) ? offers.buttonAction : 'cart';
                addToElement = ((typeof offers.addToElement !== 'undefined') && (offers.addToElement !== null)) ? offers.addToElement : null;
                priceElements = ((typeof offers.priceElements !== 'undefined') && (offers.priceElements !== null)) ? offers.priceElements : null;
                quantityElements = ((typeof offers.quantityElements !== 'undefined') && (offers.quantityElements !== null)) ? offers.quantityElements : null;
                variantElements = ((typeof offers.variantElements !== 'undefined') && (offers.variantElements !== null)) ? offers.variantElements : null;
                atcButtonElements = ((typeof offers.atcButtonElements !== 'undefined') && (offers.atcButtonElements !== null)) ? offers.atcButtonElements : null;
                FB_showOptionNextToOptionName = ((typeof offers?.fixed_bundles?.showOptionNextToOptionName !== 'undefined') && (offers?.fixed_bundles?.showOptionNextToOptionName !== null)) ? offers?.fixed_bundles?.showOptionNextToOptionName : false;
                consoleLog('v14');
                consoleLog('hasJS: ', hasJS);
                consoleLog('hasAddons: ', hasAddons);
                consoleLog('hasVolumeDiscounts: ', hasVolumeDiscounts);
                consoleLog('hasFixedBundles: ', hasFixedBundles);
                consoleLog('freeString: ', freeString);
                consoleLog('shouldConsoleLog: ', shouldConsoleLog);
                consoleLog('translationSelectVariantsForAllProducts: ', translationSelectVariantsForAllProducts);
                consoleLog('buttonAction: ', buttonAction);
                consoleLog('addToElement: ', addToElement);
                consoleLog('priceElements: ', priceElements);
                consoleLog('quantityElements: ', quantityElements);
                consoleLog('variantElements: ', variantElements);
                consoleLog('atcButtonElements: ', atcButtonElements);
                consoleLog('FB_showOptionNextToOptionName: ', FB_showOptionNextToOptionName);
                bbInit();
                if (!hasFixedBundles && !hasVolumeDiscounts && !hasAddons) {
                    HB_settle();
                }
                if (hasFixedBundles)
                {
                    const mooseFBContainerDefault = document.getElementById("moose-fb__container-default");
                    const mooseFBContainer = document.getElementById("moose-fb__container");
                    if (offers?.fixed_bundles?.selectedFixedBundleTheme)
                    {
                        let themeHandle = 'happybundle';
                        let offerType = 'fixedbundle';
                        let cssUrlDefault = '';
                        if (window.cssUrls && window.cssUrls[offerType][themeHandle]['default']) {
                            cssUrlDefault = window.cssUrls[offerType][themeHandle]['default'];
                        }
                        consoleLog("[happybundle] cssUrlDefault: " + cssUrlDefault);
                        if (cssUrlDefault !== '') {
                            const link = document.createElement('link');
                            link.rel = 'stylesheet';
                            link.href = cssUrlDefault;
                            document.head.appendChild(link);
                        } else {
                            console.error('[happybundle] Fixed Bundle Default CSS Asset URL not found');
                        }
                        let cssUrlCustomization = '';
                        if (window.cssUrls && window.cssUrls[offerType][themeHandle]['customization']) {
                            cssUrlCustomization = window.cssUrls[offerType][themeHandle]['customization'];
                        }
                        consoleLog("[happybundle] cssUrlCustomization: " + cssUrlCustomization);
                        if (cssUrlCustomization !== '') {
                            const link = document.createElement('link');
                            link.rel = 'stylesheet';
                            link.href = cssUrlCustomization;
                            document.head.appendChild(link);
                        } else {
                            console.error('[happybundle] Fixed Bundle Customization CSS Asset URL not found');
                        }
                    }
                    if (offers?.fixed_bundles?.cssCustomizationFixedBundle)
                    {
                        consoleLog('Adding Fixed Bundle Customization CSS');
                        let style = document.getElementById('hb-fixed-bundle-customization-style');
                        if (!style) {
                            style = document.createElement('style');
                            style.id = 'hb-fixed-bundle-customization-style';
                            style.type = 'text/css';
                            document.head.appendChild(style);
                        }
                        style.textContent = offers.fixed_bundles.cssCustomizationFixedBundle;
                    }
                    if (offers?.fixed_bundles?.cssMerchantFixedBundle)
                    {
                        consoleLog('Adding Fixed Bundle Merchant CSS');
                        let style = document.getElementById('hb-fixed-bundle-merchant-style');
                        if (!style) {
                            style = document.createElement('style');
                            style.id = 'hb-fixed-bundle-merchant-style';
                            style.type = 'text/css';
                            document.head.appendChild(style);
                        }
                        style.textContent = offers.fixed_bundles.cssMerchantFixedBundle;
                    }
                    if (mooseFBContainer) {
                        consoleLog('mooseFBContainer: Setting fixed bundles');
                        HB_claimReserved(mooseFBContainer);
                        mooseFBContainer.innerHTML = hbLocalisePriceHtml(offers.fixed_bundles.html);
                        if (typeof HB_offerMark === 'function') { HB_offerMark(mooseFBContainer, 'fb', offers.fixed_bundles.offerId); }
                        if (typeof HB_inkWatch === 'function') { HB_inkWatch(mooseFBContainer); }
                    }
                    else if (mooseFBContainerDefault)
                    {
                        consoleLog('mooseFBContainerDefault: Setting fixed bundles');
                        HB_claimReserved(mooseFBContainerDefault);
                        mooseFBContainerDefault.innerHTML = hbLocalisePriceHtml(offers.fixed_bundles.html);
                        if (typeof HB_offerMark === 'function') { HB_offerMark(mooseFBContainerDefault, 'fb', offers.fixed_bundles.offerId); }
                        if (typeof HB_inkWatch === 'function') { HB_inkWatch(mooseFBContainerDefault); }
                    }
                    else
                    {
                        consoleLog('[happybundle] No place for fixed bundles');
                    }
                }
                if (hasVolumeDiscounts)
                {
                    const mooseVDContainerDefault = document.getElementById("moose-vd__container-default");
                    const mooseVDContainer = document.getElementById("moose-vd__container");
                    if (offers?.volume_discounts?.selectedVolumeDiscountTheme) {
                        let themeHandle = offers?.volume_discounts?.selectedVolumeDiscountTheme;
                        let offerType = 'volumediscount';
                        let cssUrlDefault = '';
                        if (window.cssUrls && window.cssUrls[offerType][themeHandle]['default']) {
                            cssUrlDefault = window.cssUrls[offerType][themeHandle]['default'];
                        }
                        consoleLog("[happybundle] cssUrlDefault: " + cssUrlDefault);
                        if (cssUrlDefault !== '') {
                            const link = document.createElement('link');
                            link.rel = 'stylesheet';
                            link.href = cssUrlDefault;
                            document.head.appendChild(link);
                        } else {
                            console.error('[happybundle] Volume Discount Default CSS Asset URL not found');
                        }
                        let cssUrlCustomization = '';
                        if (window.cssUrls && window.cssUrls[offerType][themeHandle]['customization']) {
                            cssUrlCustomization = window.cssUrls[offerType][themeHandle]['customization'];
                        }
                        consoleLog("[happybundle] cssUrlCustomization: " + cssUrlCustomization);
                        if (cssUrlCustomization !== '') {
                            const link = document.createElement('link');
                            link.rel = 'stylesheet';
                            link.href = cssUrlCustomization;
                            document.head.appendChild(link);
                        } else {
                            console.error('[happybundle] Volume Discount Customization CSS Asset URL not found');
                        }
                    }
                    consoleLog('offers.volume_discounts:');
                    consoleLog(offers.volume_discounts);
                    consoleLog('offers?.volume_discounts?.css:');
                    consoleLog(offers?.volume_discounts?.css);
                    if (offers?.volume_discounts?.cssCustomizationVolumeDiscount)
                    {
                        consoleLog('Adding Volume Discount Customization CSS');
                        let style = document.getElementById('hb-volume-discount-customization-style');
                        if (!style) {
                            style = document.createElement('style');
                            style.id = 'hb-volume-discount-customization-style';
                            style.type = 'text/css';
                            document.head.appendChild(style);
                        }
                        style.textContent = offers.volume_discounts.cssCustomizationVolumeDiscount;
                    }
                    if (offers?.volume_discounts?.cssMerchantVolumeDiscount)
                    {
                        consoleLog('Adding Volume Discount Merchant CSS');
                        let style = document.getElementById('hb-volume-discount-merchant-style');
                        if (!style) {
                            style = document.createElement('style');
                            style.id = 'hb-volume-discount-merchant-style';
                            style.type = 'text/css';
                            document.head.appendChild(style);
                        }
                        style.textContent = offers.volume_discounts.cssMerchantVolumeDiscount;
                    }
                    if (mooseVDContainer) {
                        HB_claimReserved(mooseVDContainer);
                        mooseVDContainer.innerHTML = hbLocalisePriceHtml(offers.volume_discounts.html);
                        if (typeof HB_vdPlanInit === 'function') { try { HB_vdPlanInit(mooseVDContainer); } catch (err) { } }
                        if (typeof HB_offerMark === 'function') { HB_offerMark(mooseVDContainer, 'vd', offers.volume_discounts.offerId); }
                        if (typeof HB_inkWatch === 'function') { HB_inkWatch(mooseVDContainer); }
                        if (typeof HB_fitWatch === 'function') { HB_fitWatch(mooseVDContainer); }
                    }
                    else if (mooseVDContainerDefault)
                    {
                        HB_claimReserved(mooseVDContainerDefault);
                        mooseVDContainerDefault.innerHTML = hbLocalisePriceHtml(offers.volume_discounts.html);
                        if (typeof HB_vdPlanInit === 'function') { try { HB_vdPlanInit(mooseVDContainerDefault); } catch (err) { } }
                        if (typeof HB_offerMark === 'function') { HB_offerMark(mooseVDContainerDefault, 'vd', offers.volume_discounts.offerId); }
                        if (typeof HB_inkWatch === 'function') { HB_inkWatch(mooseVDContainerDefault); }
                        if (typeof HB_fitWatch === 'function') { HB_fitWatch(mooseVDContainerDefault); }
                    }
                    else
                    {
                        consoleLog('[happybundle] No place for volume discounts');
                    }
                }
                if (hasAddons)
                {
                    const mooseAddonsContainerDefault = document.getElementById("moose-addons__container-default");
                    const mooseAddonsContainer = document.getElementById("moose-addons__container");
                    if (offers?.addons?.selectedAddonTheme) {
                        let themeHandle = offers?.addons?.selectedAddonTheme;
                        let offerType = 'addon';
                        let cssUrlDefault = '';
                        if (window.cssUrls && window.cssUrls[offerType][themeHandle]['default']) {
                            cssUrlDefault = window.cssUrls[offerType][themeHandle]['default'];
                        }
                        consoleLog("[happybundle] cssUrlDefault: " + cssUrlDefault);
                        if (cssUrlDefault !== '') {
                            const link = document.createElement('link');
                            link.rel = 'stylesheet';
                            link.href = cssUrlDefault;
                            document.head.appendChild(link);
                        } else {
                            console.error('[happybundle] Addon Default CSS Asset URL not found');
                        }
                        let cssUrlCustomization = '';
                        if (window.cssUrls && window.cssUrls[offerType][themeHandle]['customization']) {
                            cssUrlCustomization = window.cssUrls[offerType][themeHandle]['customization'];
                        }
                        consoleLog("[happybundle] cssUrlCustomization: " + cssUrlCustomization);
                        if (cssUrlCustomization !== '') {
                            const link = document.createElement('link');
                            link.rel = 'stylesheet';
                            link.href = cssUrlCustomization;
                            document.head.appendChild(link);
                        } else {
                            console.error('[happybundle] Addon Customization CSS Asset URL not found');
                        }
                    }
                    if (offers?.addons?.cssCustomizationAddon)
                    {
                        consoleLog('Adding Addon Customization CSS');
                        let style = document.getElementById('hb-addon-customization-style');
                        if (!style) {
                            style = document.createElement('style');
                            style.id = 'hb-addon-customization-style';
                            style.type = 'text/css';
                            document.head.appendChild(style);
                        }
                        style.textContent = offers.addons.cssCustomizationAddon;
                    }
                    if (offers?.addons?.cssMerchantAddon)
                    {
                        consoleLog('Adding Addon Merchant CSS');
                        let style = document.getElementById('hb-addon-merchant-style');
                        if (!style) {
                            style = document.createElement('style');
                            style.id = 'hb-addon-merchant-style';
                            style.type = 'text/css';
                            document.head.appendChild(style);
                        }
                        style.textContent = offers.addons.cssMerchantAddon;
                    }
                    if (mooseAddonsContainer) {
                        HB_claimReserved(mooseAddonsContainer);
                        mooseAddonsContainer.innerHTML = hbLocalisePriceHtml(offers.addons.html);
                        if (typeof HB_aoPark === 'function') { HB_aoPark(mooseAddonsContainer); }
                        if (typeof HB_offerMark === 'function') { (offers.addons.offers || []).forEach(function (a) { HB_offerMark(null, 'addon', a && (a.offerId || a.id)); }); }
                        if (typeof HB_inkWatch === 'function') { HB_inkWatch(mooseAddonsContainer); }
                        consoleLog('[happybundle] Adding Addons to mooseAddonsContainer');
                        if (typeof HB_fitWatch === 'function') { HB_fitWatch(mooseAddonsContainer); }
                    }
                    else if (mooseAddonsContainerDefault)
                    {
                        HB_claimReserved(mooseAddonsContainerDefault);
                        mooseAddonsContainerDefault.innerHTML = hbLocalisePriceHtml(offers.addons.html);
                        if (typeof HB_aoPark === 'function') { HB_aoPark(mooseAddonsContainerDefault); }
                        if (typeof HB_offerMark === 'function') { (offers.addons.offers || []).forEach(function (a) { HB_offerMark(null, 'addon', a && (a.offerId || a.id)); }); }
                        if (typeof HB_inkWatch === 'function') { HB_inkWatch(mooseAddonsContainerDefault); }
                        consoleLog('[happybundle] Adding Addons to mooseAddonsContainerDefault');
                        if (typeof window.HB_fbtrPlaceBelow === 'function') {
                            try { window.HB_fbtrPlaceBelow(mooseAddonsContainerDefault, addToElement); } catch (e) { consoleLog('[happybundle] picture row placement failed', e); }
                        }
                        if (typeof HB_fitWatch === 'function') {
                            HB_fitWatch(mooseAddonsContainerDefault);
                            document.querySelectorAll('.moose-fbtr').forEach(function (r) { if (!mooseAddonsContainerDefault.contains(r)) { HB_fitWatch(r); } });
                        }
                    }
                    else
                    {
                        consoleLog('[happybundle] No place for addons');
                    }
                }
                if (hasJS)
                {
                }
                if (hasVolumeDiscounts || hasAddons || hasFixedBundles)
                {
                    window.offers = offers;
                    if (window.HappyBundle && typeof window.HappyBundle.startWidgets === 'function') {
                        window.HappyBundle.startWidgets();
                    } else if (!document.querySelector('script[data-hb-widgets]')) {
                        var script = document.createElement('script');
                        script.src = window.HB_BOOT.assets.happybundleJs;
                        document.body.appendChild(script);
                    }
                }
            }
            function replaceSelf(node) {
                const clone = node.cloneNode(true);
                node.replaceWith(clone);
                return clone;
            }
            function replaceButton(sbtn) {
                let new_sbtn = replaceSelf(sbtn);
                return new_sbtn;
            }
            function bbInit()
            {
                let lastInsertedElement = {};
                function addElementToProductPage(containerElement, sbtn) {
                    consoleLog('[happybundle] addElementToProductPage called');
                    consoleLog('[happybundle] addElementToProductPage addToElement name:', addToElement);
                    consoleLog('[happybundle] addElementToProductPage containerElement:', containerElement);
                    consoleLog('[happybundle] addElementToProductPage sbtn:', sbtn);
                    if (!sbtn) {
                        consoleLog('[happybundle] Cannot insert element: No submit button found');
                        return false;
                    }
                    if (addToElement && addToElement.trim() !== '') {
                        const realAddToElement = document.querySelector(addToElement.trim());
                        if (realAddToElement) {
                            consoleLog('[happybundle] Element specified by addToElement found:', addToElement);
                            if (!lastInsertedElement[addToElement]) {
                                realAddToElement.prepend(containerElement);
                                lastInsertedElement[addToElement] = containerElement;
                            } else {
                                lastInsertedElement[addToElement].after(containerElement);
                                lastInsertedElement[addToElement] = containerElement;
                            }
                            return true;
                        } else {
                            consoleLog('[happybundle] Element specified by addToElement not found:', addToElement);
                            sbtn.parentNode.insertBefore(containerElement, sbtn);
                            return false;
                        }
                    } else {
                        var at = HB_flexRowAnchor(sbtn);
                        at.parent.insertBefore(containerElement, at.before);
                        return false;
                    }
                }
                function HB_flexRowAnchor(sbtn) {
                    var before = sbtn, p = sbtn.parentNode, lifted = false;
                    var deep = typeof HB_isBuilderPage === 'function' && HB_isBuilderPage();
                    for (var i = 0; i < (deep ? 6 : 4) && p && p.parentNode && p.tagName !== 'FORM'; i++) {
                        var lift = false;
                        try {
                            var cs = getComputedStyle(p);
                            var flexRow = (cs.display === 'flex' || cs.display === 'inline-flex') && cs.flexDirection.indexOf('column') === -1;
                            var raw = String(cs.gridTemplateColumns || ''), t = raw.replace(/\[[^\]]*\]/g, ' ');
                            while (/\([^()]*\)/.test(t)) { t = t.replace(/\([^()]*\)/g, '<>'); }
                            var tracks = t.trim().split(/\s+/).filter(Boolean);
                            var gridRow = (cs.display === 'grid' || cs.display === 'inline-grid') && raw !== 'none'
                                && (tracks.length > 1 || (tracks[0] === 'repeat<>' && !/repeat\(\s*1\s*,/.test(raw)));
                            lift = flexRow || gridRow || p.tagName === 'BUY-BUTTON';
                        } catch (e) { }
                        if (lift) { before = p; lifted = true; }
                        else if (!deep || lifted) { break; }
                        p = p.parentNode;
                    }
                    return { parent: before.parentNode, before: before };
                }
                window.HB_flexRowAnchor = HB_flexRowAnchor;
                function HB_liftReserved(sbtn) {
                    ['happybundle-timer-slot', 'moose-fb__container-default', 'moose-vd__container-default', 'moose-addons__container-default'].forEach(function (id) {
                        var el = document.getElementById(id);
                        if (!el || !sbtn || el.parentNode !== sbtn.parentNode) { return; }
                        var at = HB_flexRowAnchor(sbtn);
                        if (at.before !== sbtn) { at.parent.insertBefore(el, at.before); }
                    });
                }
                let addToCartForms = typeof HB_productForms === 'function' ? HB_productForms(document) : document.querySelectorAll('form[action$="/cart/add"]');
                consoleLog('atc forms length: ' + addToCartForms.length);
                addToCartForms.forEach(function(form, formIndex)
                {
                    var sbtn = getSubmitButton(form, "product_page");
                    if (sbtn && formIndex === 0 && !(addToElement && addToElement.trim() !== '') && typeof HB_moveReservedInto === 'function') { HB_moveReservedInto(form, HB_flexRowAnchor(sbtn)); }
                    if (sbtn) { HB_liftReserved(sbtn); }
                    var mooseFBContainerDefault = document.getElementById("moose-fb__container-default");
                    var mooseFBContainer = document.getElementById("moose-fb__container");
                    if (!mooseFBContainerDefault) {
                        const newFBContainerDefault = document.createElement("div");
                        newFBContainerDefault.id = "moose-fb__container-default";
                        addElementToProductPage(newFBContainerDefault, sbtn);
                    }
                    var mooseVDContainerDefault = document.getElementById("moose-vd__container-default");
                    var mooseVDContainer = document.getElementById("moose-vd__container");
                    if (!mooseVDContainerDefault) {
                        const newVDContainerDefault = document.createElement("div");
                        newVDContainerDefault.id = "moose-vd__container-default";
                        consoleLog("is there an sbtn?");
                        consoleLog(sbtn);
                        addElementToProductPage(newVDContainerDefault, sbtn);
                    }
                    var mooseAddonsContainerDefault = document.getElementById("moose-addons__container-default");
                    var mooseAddonsContainer = document.getElementById("moose-addons__container");
                    if (!mooseAddonsContainerDefault) {
                        const newAddonsContainerDefault = document.createElement("div");
                        newAddonsContainerDefault.id = "moose-addons__container-default";
                        addElementToProductPage(newAddonsContainerDefault, sbtn);
                    }
                    var mooseErrorContainerDefault = document.getElementById("moose__error-container-default");
                    if (!mooseErrorContainerDefault) {
                        const newErrorContainerDefault = document.createElement("div");
                        newErrorContainerDefault.id = "moose__error-container-default";
                        newErrorContainerDefault.classList.add("moose__error-container-default");
                        addElementToProductPage(newErrorContainerDefault, sbtn);
                    }
                });
            }
        }
