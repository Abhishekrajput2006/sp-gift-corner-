function getSubmitButton(form, page) {
            let btn = null;
            if (page === "product_page") {
                btn = HB_shownSubmit(form) ||
                      form.querySelector('button[type="submit"]') ||
                      form.querySelector('input[type="submit"]') ||
                      form.querySelector('.btn-addtocart') ||
                      form.querySelector('button[name="add"]') ||
                      form.querySelector('a.addtocart');
                if (!btn) {
                    consoleLog('[happybundle] Submit button not found in form, trying document-wide selectors');
                    const fallbackSelectors = [
                        '.shopify-product-form .product-form-buttons',
                        '.product-form__submit',
                        '.product-form button[type="submit"]',
                        '.product-form input[type="submit"]',
                        '.product-form__cart button[type="submit"]',
                        '.product__form button[type="submit"]',
                        '#product-form button[type="submit"]',
                        'form[action$="/cart/add"] button[type="submit"]'
                    ];
                    for (const selector of fallbackSelectors) {
                        btn = document.querySelector(selector);
                        if (btn) {
                            consoleLog('[happybundle] Found submit button with selector:', selector);
                            break;
                        }
                    }
                    if (!btn) {
                        consoleLog('[happybundle] No submit button found. Checked selectors:', fallbackSelectors);
                    }
                }
            }
            if (page === "cart_page") {
                btn = form.querySelector('button[name="checkout"]') ||
                      form.querySelector('input[name="checkout"]') ||
                      document.querySelector('.cart__checkout-button');
            }
            return btn;
        }
        function HB_productVariantIds() {
            var w = typeof window !== 'undefined' ? window : {};
            try {
                var p = w.HB_DATA && w.HB_DATA.product;
                if (p && Array.isArray(p.variants) && p.variants.length) { return p.variants.map(function (v) { return String(v.id); }); }
                var m = w.ShopifyAnalytics && w.ShopifyAnalytics.meta && w.ShopifyAnalytics.meta.product;
                if (m && Array.isArray(m.variants) && m.variants.length) { return m.variants.map(function (v) { return String(v.id); }); }
            } catch (e) { }
            return null;
        }
        function HB_formVariantId(form) {
            if (!form || !form.querySelector) { return null; }
            var v = form.querySelector('input[name="id"], select[name="id"]');
            var fid = String(form.getAttribute('id') || '').replace(/["\\]/g, '');
            if (!v && fid && form.ownerDocument) { v = form.ownerDocument.querySelector('[form="' + fid + '"][name="id"]'); }
            var id = v ? String(v.value || '') : '';
            return /^\d+$/.test(id) ? id : null;
        }
        function HB_pageProductId() {
            var w = typeof window !== 'undefined' ? window : {};
            try {
                var c = [w.HB_DATA && w.HB_DATA.product && w.HB_DATA.product.id,
                    w.ShopifyAnalytics && w.ShopifyAnalytics.meta && w.ShopifyAnalytics.meta.product && w.ShopifyAnalytics.meta.product.id,
                    w.HB_BOOT && w.HB_BOOT.product && w.HB_BOOT.product.id];
                for (var i = 0; i < c.length; i++) { var id = String(c[i] == null ? '' : c[i]).replace(/^gid:\/\/shopify\/Product\//, ''); if (/^\d+$/.test(id)) { return id; } }
            } catch (e) { }
            return null;
        }
        function HB_formProductId(form) {
            if (!form || !form.getAttribute) { return null; }
            var el = form.querySelector('input[name="product-id"]');
            var id = (el && el.value) || form.getAttribute('data-productid') || form.getAttribute('data-product-id') || '';
            if (!id) { var b = form.querySelector('[name="add"][data-product-id]'); id = b ? b.getAttribute('data-product-id') : ''; }
            id = String(id || '');
            return /^\d+$/.test(id) ? id : null;
        }
        function HB_isOtherProductForm(form, ids) {
            var list = ids === undefined ? HB_productVariantIds() : ids;
            var id = HB_formVariantId(form);
            if (id) { return !!list && list.indexOf(id) === -1; }
            var pid = HB_formProductId(form), own = pid ? HB_pageProductId() : null;
            return !!pid && !!own && pid !== own;
        }
        function HB_submitHiddenInline(el) {
            for (var e = el; e && e.nodeType === 1 && e.tagName !== 'FORM'; e = e.parentNode) {
                if (e.hidden || /display\s*:\s*none/i.test(e.getAttribute('style') || '')) { return true; }
            }
            return false;
        }
        function HB_shownSubmit(form) {
            if (!form || !form.querySelectorAll) { return null; }
            var all = form.querySelectorAll('button[type="submit"], input[type="submit"], button[name="add"], .btn-addtocart, a.addtocart');
            for (var i = 0; i < all.length; i++) {
                var b = all[i];
                if (HB_submitHiddenInline(b)) { continue; }
                if (typeof b.getClientRects === 'function' && document.readyState !== 'loading' && b.getClientRects().length === 0 && typeof window.getComputedStyle === 'function' && window.getComputedStyle(b).display === 'none') { continue; }
                return b;
            }
            return null;
        }
        var HB_SIDE_LIST_SEL = 'cart-drawer, cart-drawer-component, cart-notification, [id*="cart-drawer" i], [class*="cart-drawer" i], [id*="cartdrawer" i], [class*="cartdrawer" i], [id*="upsell" i], [class*="upsell" i], [class*="cross-sell" i], product-recommendations, complementary-products, [class*="recommendation" i]';
        function HB_inSideList(f) {
            try {
                for (var e = f.parentElement; e && e.parentElement && !e.matches('body, main, [role="main"], #MainContent'); e = e.parentElement) {
                    if (e.matches(HB_SIDE_LIST_SEL) && !e.querySelector('main, [role="main"], #MainContent')) { return true; }
                }
            } catch (x) { }
            return false;
        }
        function HB_productForms(doc) {
            var d = doc || document, ids = HB_productVariantIds();
            var froot = typeof window !== 'undefined' && window.HB_DATA && window.HB_DATA.__featuredRoot;
            var forms = Array.prototype.slice.call(d.querySelectorAll('form[action$="/cart/add"]')).filter(function (f) { return !HB_isOtherProductForm(f, ids) && (!froot || froot.contains(f)) && !HB_inSideList(f); });
            var shown = forms.filter(function (f) { return !!HB_shownSubmit(f); });
            var builder = shown.filter(HB_isBuilderMainForm);
            var first = builder.concat(shown.filter(function (f) { return builder.indexOf(f) === -1; }));
            return first.concat(forms.filter(function (f) { return first.indexOf(f) === -1; }));
        }
        var HB_BUILDER_FORM_SEL = 'form.pf-product-form, form.ecom-product-form, gp-product form, form.shg-product-form';
        var HB_BUILDER_LIST_SEL = '[data-pf-type^="ProductList"], .pf-slide, gp-product-list, [class*="ecom-collection"], product-card, .card, [class*="product-card" i], [class*="card-product" i], [class*="recommend" i], [class*="related" i], [class*="carousel" i], [class*="slider" i], [class*="swiper" i], [class*="splide" i]';
        function HB_isBuilderMainForm(f) {
            try { return !!f && f.matches(HB_BUILDER_FORM_SEL) && !(f.parentElement && f.parentElement.closest(HB_BUILDER_LIST_SEL)); } catch (e) { return false; }
        }
        function HB_moveReservedInto(form, at) {
            if (!form || !at || !at.parent) { return 0; }
            var n = 0;
            ['happybundle-timer-slot', 'moose-fb__container-default', 'moose-vd__container-default', 'moose-addons__container-default'].forEach(function (id) {
                var el = document.getElementById(id);
                if (!el || form.contains(el)) { return; }
                var other = el.closest('form[action*="/cart/add"]');
                if (!other || other === form) { return; }
                at.parent.insertBefore(el, at.before);
                n++;
            });
            return n;
        }
        function HB_pageHasProductForm(doc) {
            var d = doc || document;
            var forms = HB_productForms(d);
            for (var i = 0; i < forms.length; i++) {
                var f = forms[i];
                if (f.querySelector('button, input[type="submit"], input[type="image"], .btn-addtocart, a.addtocart')) { return true; }
                if (f.getAttribute('id')) {
                    var id = String(f.getAttribute('id')).replace(/["\\]/g, '');
                    if (d.querySelector('button[form="' + id + '"], input[type="submit"][form="' + id + '"]')) { return true; }
                }
            }
            return false;
        }
        var HB_BUILDER_ADD_SEL = '[data-button-action="add-to-cart"], [data-action="add-to-cart"], [data-action="add_to_cart"], [data-add-to-cart], [data-add-to-cart-button], button[name="add"], [class*="add-to-cart" i], [class*="addtocart" i], [class*="add_to_cart" i], [id*="add-to-cart" i], [id*="addtocart" i]';
        var HB_BUILDER_ADD_SKIP = 'form, header, footer, nav, dialog, [role="dialog"], [aria-modal="true"], aside, cart-drawer, cart-notification, cart-drawer-component, quick-add-modal, product-recommendations, product-card, .card, .card-wrapper, [class*="product-card" i], [class*="card-product" i], [class*="recommend" i], [class*="related" i], [class*="upsell" i], [class*="sticky-atc" i], [class*="sticky_atc" i], [class*="stickyatc" i], [class*="sticky-add" i], [class*="sticky-cart" i], [class*="sticky-buy" i], [class*="cart-drawer" i], [id*="cart-drawer" i], [class*="mini-cart" i], [id^="moose-"], [class*="moose-"], .happybundle-sticky, .hb-own-form';
        function HB_styleHidden(el) {
            for (var n = el; n && n.nodeType === 1 && n !== document.body; n = n.parentNode) {
                if (n.hidden || n.getAttribute('aria-hidden') === 'true') { return true; }
                try { var cs = window.getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') { return true; } } catch (e) { }
            }
            return false;
        }
        function HB_ownFormAllowed(data) {
            var S = window.Shopify || {}, B = window.HB_BOOT || {};
            if (S.designMode || !data || data.__featuredRoot || data.preview) { return false; }
            if (!/^product(\.|$)/.test(String(B.pageType || ''))) { return false; }
            var p = data.product;
            if (!p || !Array.isArray(p.variants) || !p.variants.length) { return false; }
            try { var el = document.getElementById('hb-data'); if (el && el.closest && el.closest('dialog, [role="dialog"], [aria-modal="true"], quick-add-modal, quick-add-dialog')) { return false; } } catch (e) { }
            return true;
        }
        var HB_OTHER_BUILDER_SEL = '#byobApp, #byob-app, [id*="__charmi_"], charmi-context, [id*="__byob_"], [class*="byob_"], [class*="byob-"], [class*="add-to-bundle" i], [class*="add_to_bundle" i], [class*="addtobundle" i], [class*="add-to-box" i], [class*="add_to_box" i], [class*="addtobox" i]';
        var HB_OTHER_BUILDER_WORDS = /\b(?:add (?:to )?(?:my |your |the )?(?:bundle|box)\b|add bundle\b|build (?:my|your|a) (?:own )?(?:bundle|box)\b)/i;
        var HB_OURS_SEL = '[id^="moose-"], [class*="moose-"], .happybundle-sticky, .hb-own-form';
        function HB_otherAppBuilder(doc) {
            var d = doc || document;
            var list = d.querySelectorAll(HB_OTHER_BUILDER_SEL);
            for (var i = 0; i < list.length; i++) { if (!list[i].closest(HB_OURS_SEL)) { return list[i]; } }
            var scope = d.querySelector('main, #MainContent, [role="main"]') || d.body;
            var btns = scope ? scope.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]') : [];
            for (var j = 0; j < btns.length; j++) {
                var b = btns[j];
                if (b.closest(HB_OURS_SEL)) { continue; }
                var text = String(b.textContent || b.value || '').replace(/\s+/g, ' ').trim();
                if (text && text.length <= 60 && HB_OTHER_BUILDER_WORDS.test(text)) { return b; }
            }
            return null;
        }
        function HB_builderAddButton(doc, data) {
            var d = doc || document, ids = HB_productVariantIds() || [];
            var scope = d.querySelector('main, #MainContent, [role="main"]') || d.body;
            var list = Array.prototype.slice.call(scope.querySelectorAll(HB_BUILDER_ADD_SEL));
            for (var i = 0; i < list.length; i++) {
                var b = list[i];
                if (!/^(A|BUTTON|INPUT)$/.test(b.tagName) && !b.getAttribute('data-button-action') && b.getAttribute('role') !== 'button') { continue; }
                if (b.closest(HB_BUILDER_ADD_SKIP) || HB_styleHidden(b)) { continue; }
                var text = String(b.textContent || b.value || '').replace(/\s+/g, ' ').trim();
                if (!text || text.length > 60) { continue; }
                var vid = b.getAttribute('data-variant-id') || b.getAttribute('data-variant') || b.getAttribute('data-id') || '';
                if (vid && /^\d+$/.test(vid) && ids.length && ids.indexOf(String(vid)) === -1) { continue; }
                return b;
            }
            return null;
        }
        function HB_builderQuantity(btn) {
            for (var p = btn && btn.parentNode, k = 0; p && k < 3 && p !== document.body; p = p.parentNode, k++) {
                var q = p.querySelector('input[type="number"], input[name*="quantity" i], input[class*="quantity" i], input[class*="qty" i]');
                if (q && !q.closest('form, [id^="moose-"], .hb-own-form')) { return q; }
            }
            return null;
        }
        function HB_ownFormSpot(btn) {
            var before = btn;
            for (var p = btn.parentNode, k = 0; p && k < 4 && p.parentNode && !/^(MAIN|BODY)$/.test(p.tagName); p = p.parentNode, k++) {
                var row = false;
                try { var cs = window.getComputedStyle(p); row = ((cs.display === 'flex' || cs.display === 'inline-flex') && cs.flexDirection.indexOf('column') === -1) || cs.display === 'grid' || cs.display === 'inline-grid'; } catch (e) { row = false; }
                if (!row) { break; }
                before = p;
            }
            return before;
        }
        function HB_ownFormLabel(btn) {
            var t = btn ? String(btn.textContent || btn.value || '').replace(/\s+/g, ' ').trim() : '';
            if (t && t.length <= 40) { return t; }
            try { if (window.variantStrings && window.variantStrings.addToCart) { return String(window.variantStrings.addToCart); } } catch (e) { }
            try { if (window.theme && window.theme.strings && window.theme.strings.addToCart) { return String(window.theme.strings.addToCart); } } catch (e) { }
            return null;
        }
        var HB_OWN_LABEL_KEY = 'Add to cart';
        function HB_ownFormFetchLabel() {
            var B = window.HB_BOOT || {}, S = window.Shopify || {};
            var locale = String(S.locale || (B.locales && B.locales[0]) || 'en');
            var put = function (text) {
                var b = document.querySelector('form.hb-own-form .hb-own-form__add');
                if (b && typeof text === 'string' && text.trim() !== '' && b.getAttribute('data-hb-label') === 'fallback') { b.textContent = text; b.setAttribute('data-hb-label', 'own'); }
            };
            var ck = 'hb:atc-label:' + locale, cached = null;
            try { cached = window.sessionStorage.getItem(ck); } catch (e) { cached = null; }
            if (cached !== null) { put(cached); return Promise.resolve(cached); }
            if (!window.appUrl || !B.shopDomain || typeof fetch !== 'function') { return Promise.resolve(null); }
            return fetch(window.appUrl + '/api/store_get_translations', { method: 'POST', body: JSON.stringify({ shop_id: B.shopId, shop_permanent_domain: B.shopDomain, locales: [locale] }) })
                .then(function (r) { return r && r.ok ? r.json() : null; })
                .then(function (j) {
                    var t = j && j.translations && j.translations[locale] && j.translations[locale][HB_OWN_LABEL_KEY];
                    if (typeof t !== 'string' || t.trim() === '') { return null; }
                    try { window.sessionStorage.setItem(ck, t); } catch (e) { }
                    put(t);
                    return t;
                })
                .catch(function () { return null; });
        }
        function HB_ownFormVariant(p) {
            var vs = p.variants, want = '';
            try { want = new URLSearchParams(window.location.search).get('variant') || ''; } catch (e) { want = ''; }
            for (var i = 0; i < vs.length; i++) { if (String(vs[i].id) === want) { return String(vs[i].id); } }
            for (var j = 0; j < vs.length; j++) { if (vs[j].available !== false) { return String(vs[j].id); } }
            return String(vs[0].id);
        }
        function HB_ownProductForm(data) {
            var d = document;
            if (!HB_ownFormAllowed(data)) { return null; }
            if (HB_otherAppBuilder(d)) { return null; }
            var existing = d.querySelector('form.hb-own-form');
            if (existing) { return existing; }
            var p = data.product, builderBtn = HB_builderAddButton(d, data);
            var blocks = d.querySelectorAll('#moose-vd__container, #moose-fb__container, #moose-addons__container');
            var scope = d.querySelector('main, #MainContent, [role="main"]') || d.body;
            var title = scope.querySelector('h1');
            var parent = null, before = null;
            if (blocks.length) { var last = blocks[blocks.length - 1]; parent = last.parentNode; before = last.nextSibling; }
            else if (builderBtn) { var spot = HB_ownFormSpot(builderBtn); parent = spot.parentNode; before = spot; }
            else if (title && !title.closest(HB_BUILDER_ADD_SKIP)) { parent = title.parentNode; before = title.nextSibling; }
            if (!parent) { return null; }
            var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
            var form = d.createElement('form');
            form.method = 'post'; form.setAttribute('action', root + 'cart/add'); form.setAttribute('accept-charset', 'UTF-8');
            form.className = 'hb-own-form'; form.setAttribute('data-hb-own-form', '1'); form.setAttribute('data-type', 'add-to-cart-form');
            form.setAttribute('id', 'hb-own-form-' + String(p.id || '').replace(/\D/g, ''));
            form.style.cssText = 'display:block;margin:1rem 0;';
            var ft = d.createElement('input'); ft.type = 'hidden'; ft.name = 'form_type'; ft.value = 'product'; form.appendChild(ft);
            var vid = HB_ownFormVariant(p), idField;
            var many = p.variants.length > 1 && !(typeof VD_widgetDrawsPickers === 'function' && VD_widgetDrawsPickers(d));
            if (many) {
                idField = d.createElement('select'); idField.name = 'id'; idField.className = 'hb-own-form__variant';
                idField.setAttribute('aria-label', (p.options || []).map(function (o) { return o && (o.name || o); }).filter(Boolean).join(' / ') || String(p.title || ''));
                idField.style.cssText = 'display:block;width:100%;margin:0 0 .75rem;padding:.6rem .75rem;font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:4px;';
                p.variants.forEach(function (v) {
                    var o = d.createElement('option'); o.value = String(v.id); o.textContent = String(v.title || v.id);
                    if (v.available === false) { o.disabled = true; }
                    if (String(v.id) === vid) { o.selected = true; }
                    idField.appendChild(o);
                });
            } else {
                idField = d.createElement('input'); idField.type = 'hidden'; idField.name = 'id';
            }
            idField.value = vid;
            form.appendChild(idField);
            var qty = d.createElement('input'); qty.type = 'hidden'; qty.name = 'quantity'; qty.value = '1'; form.appendChild(qty);
            var btn = d.createElement('button'); btn.type = 'submit'; btn.name = 'add'; btn.className = 'hb-own-form__add button btn';
            var label = HB_ownFormLabel(builderBtn);
            btn.textContent = label || 'Add to cart';
            btn.setAttribute('data-hb-label', label ? 'page' : 'fallback');
            var css = 'display:block;width:100%;min-height:44px;cursor:pointer;text-align:center;';
            try {
                if (builderBtn) {
                    var bs = window.getComputedStyle(builderBtn);
                    ['background-color', 'background-image', 'color', 'border', 'border-radius', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-transform', 'padding', 'box-shadow'].forEach(function (k) { var v = bs.getPropertyValue(k); if (v) { css += k + ':' + v + ';'; } });
                } else {
                    var body = window.getComputedStyle(d.body);
                    var bg = body.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(body.backgroundColor) ? body.backgroundColor : '#fff';
                    css += 'background:' + body.color + ';color:' + bg + ';border:0;border-radius:4px;font:inherit;padding:.8rem 1rem;';
                }
            } catch (e) { }
            btn.style.cssText = css;
            form.appendChild(btn);
            parent.insertBefore(form, before);
            if (builderBtn) { builderBtn.setAttribute('data-hb-own-hidden', '1'); builderBtn.style.setProperty('display', 'none', 'important'); }
            var builderQty = builderBtn ? HB_builderQuantity(builderBtn) : null;
            var hasVd = !!(data.offers && Array.isArray(data.offers.vd) && data.offers.vd.length && data.v1 && data.v1.vd === false);
            if (builderQty && hasVd) {
                var box = builderQty;
                while (box.parentNode && box.parentNode !== d.body && !box.parentNode.contains(builderBtn) && box.parentNode.querySelectorAll('input').length === 1) { box = box.parentNode; }
                box.setAttribute('data-hb-own-hidden', '1'); box.style.setProperty('display', 'none', 'important');
            }
            HB_ownFormListen(builderQty && !hasVd ? builderQty : null);
            data.__ownForm = true;
            if (!label) { HB_ownFormFetchLabel(); }
            consoleLog('[happybundle] no product form on this page: our own Add to cart', form);
            return form;
        }
        var HB_ownFormListening = false;
        function HB_ownFormListen(builderQty) {
            if (HB_ownFormListening) { return; }
            HB_ownFormListening = true;
            var live = function () { return document.querySelector('form.hb-own-form'); };
            var follow = function () {
                var f = live(), v = '';
                if (!f) { return; }
                try { v = new URLSearchParams(window.location.search).get('variant') || ''; } catch (e) { v = ''; }
                var ids = HB_productVariantIds() || [], field = f.querySelector('[name="id"]');
                if (!v || !field || ids.indexOf(v) === -1 || String(field.value) === v) { return; }
                field.value = v;
                try { field.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { }
            };
            document.addEventListener('change', function (e) {
                if (e.target && e.target.closest && e.target.closest('.hb-own-form, [id^="moose-"], [class*="moose-"]')) { return; }
                setTimeout(follow, 0);
            }, true);
            document.addEventListener('click', function (e) {
                if (e.target && e.target.closest && e.target.closest('.hb-own-form, [id^="moose-"], [class*="moose-"]')) { return; }
                setTimeout(follow, 50);
            }, true);
            window.addEventListener('popstate', follow);
            window.addEventListener('submit', function (e) {
                var f = e.target;
                if (!f || !f.matches || !f.matches('form.hb-own-form')) { return; }
                follow();
                var q = f.querySelector('input[name="quantity"]');
                var n = builderQty ? parseInt(builderQty.value, 10) : 1;
                if (q) { q.value = String(n > 0 ? n : 1); }
            }, true);
        }
        function VD_widgetDrawsPickers(doc) {
            var d = doc || document;
            var w = typeof window !== 'undefined' ? window : {};
            var vd = w.HB_DATA && w.HB_DATA.offers && Array.isArray(w.HB_DATA.offers.vd) ? w.HB_DATA.offers.vd : null;
            var page = w.HB_DATA && w.HB_DATA.product;
            var mm = d.querySelector('.moose-mm');
            if (mm) {
                if (vd && vd[0] && vd[0].themePicker === true) { return false; }
                if (mm.classList.contains('moose-mm--collapsible') || mm.querySelector('.moose-mm__head')) { return false; }
                var tile = page ? mm.querySelector('.moose-mm__item[data-mm-pid="' + String(page.id) + '"]') : null;
                return !!(tile && tile.querySelector('select.moose-mm__variant, .moose-mm__picker'));
            }
            if (d.querySelector('.moose-vd__option-block')) {
                return !!d.querySelector('.moose-vd__option-block[data-show-variants="1"]:not([data-hb-theme-picker="1"])');
            }
            if (vd && vd.length) { return vd.some(function (o) { return !!(o && o.showVariants && !o.themePicker); }); }
            var html = w.offers && w.offers.volume_discounts && w.offers.volume_discounts.html;
            if (typeof html === 'string') { return html.indexOf('data-show-variants="1"') !== -1; }
            return false;
        }
        function VD_signedForOneVariant(doc) {
            var d = doc || document;
            return Array.prototype.some.call(d.querySelectorAll('.moose-vd_product_input'), function (i) { return (i.getAttribute('data-happybundle-offer-data') || '') !== ''; });
        }
        function HB_themeFormVariantId(doc) {
            var d = doc || document;
            var forms = Array.prototype.slice.call(d.querySelectorAll('form[action*="/cart/add"]'))
                .filter(function (f) { return !f.closest('#moose-vd__container, #moose-vd__container-default, .moose-vd__widget, quick-add-modal, .quick-add-modal, .moose-fbtr'); });
            var main = forms.filter(function (f) { return f.closest('product-info, .product-details, .product__info-wrapper, .product__info-container, [id^="MainProduct"], .product-form'); });
            var list = main.concat(forms);
            for (var i = 0; i < list.length; i++) {
                var v = list[i].querySelector('input[name="id"], select[name="id"]');
                var id = v && String(v.value || '');
                if (id && /^\d+$/.test(id)) {
                    var p = typeof window !== 'undefined' && window.HB_DATA && window.HB_DATA.product;
                    if (p && Array.isArray(p.variants) && !p.variants.some(function (x) { return String(x.id) === id; })) { continue; }
                    return id;
                }
            }
            return null;
        }
        var HB_MAIN_PICKERS = 'variant-picker, variant-selects, variant-radios, .form__selectors';
        var HB_MAIN_QUANTITY = '.quantity__wrapper, .product-single__qty, .product-single__quantity, .product-form__item--quantity, .product__quantity';
        function HB_mainThemePickers(doc) { return HB_mainProductControls(HB_MAIN_PICKERS, doc); }
        function HB_mainThemeQuantities(doc) {
            var found = HB_mainProductControls(HB_MAIN_QUANTITY, doc);
            HB_mainProductControls('input[name="quantity"]:not([type="hidden"])', doc).forEach(function (input) {
                if (found.some(function (box) { return box.contains(input); })) { return; }
                var box = HB_quantityBoxOf(input);
                if (box && !found.some(function (b) { return b === box || b.contains(box) || box.contains(b); })) { found.push(box); }
            });
            return found;
        }
        var HB_QTY_BOX_STOP = 'button[type="submit"], button[name="add"], [name="id"], select, textarea, a, img, picture, .shopify-payment-button, form, #moose-vd__container, [id^="moose-"]';
        function HB_quantityBoxOf(input) {
            var only = function (el) {
                if (el.querySelector(HB_QTY_BOX_STOP)) { return false; }
                var fields = el.querySelectorAll('input:not([type="hidden"])');
                for (var i = 0; i < fields.length; i++) { if (fields[i] !== input) { return false; } }
                return true;
            };
            var box = null;
            for (var el = input.parentElement; el && el.tagName !== 'FORM' && el.tagName !== 'BODY'; el = el.parentElement) {
                if (!only(el)) { break; }
                box = el;
            }
            return box;
        }
        function HB_mainProductControls(selector, doc) {
            var d = doc || document;
            var w = typeof window !== 'undefined' ? window : {};
            var p = w.HB_DATA && w.HB_DATA.product;
            var ids = p && Array.isArray(p.variants) && p.variants.length ? p.variants.map(function (x) { return String(x.id); }) : null;
            var SKIP = '#moose-vd__container, #moose-vd__container-default, .moose-vd__widget, .moose-fbtr, [id^="moose-"], happybundle-variant-selects, quick-add-modal, .quick-add-modal, quick-add-dialog, quick-buy-drawer, quick-buy-popover, .quickbuy-container, product-card, .product-card, .card-wrapper, dialog, [role="dialog"]';
            var formOf = function (el) {
                var fid = el.getAttribute('form-id') || el.getAttribute('form') || el.getAttribute('data-form-id');
                var f = fid ? d.getElementById(fid) : null;
                if (f && f.matches && f.matches('form[action*="/cart/add"]')) { return f; }
                var own = el.closest('form[action*="/cart/add"]');
                if (own) { return own; }
                var box = el.closest('.shopify-section, [id^="shopify-section-"], section, product-info, product-form, .product-details');
                return box ? box.querySelector('form[action*="/cart/add"]') : null;
            };
            return Array.prototype.filter.call(d.querySelectorAll(selector), function (el) {
                if (el.closest(SKIP)) { return false; }
                var f = formOf(el);
                if (!f || f.closest(SKIP)) { return false; }
                var v = f.querySelector('input[name="id"], select[name="id"]');
                if (!v) { return false; }
                return !ids || ids.indexOf(String(v.value || '')) !== -1;
            });
        }
        function hideElement(element) {
            var log = typeof window !== 'undefined' ? window.HB_HIDE_LOG : null;
            if (log && !log.some(function (r) { return r.el === element; })) { log.push({ el: element, style: element.getAttribute('style') }); }
            element.setAttribute('style', 'display:none; visibility: hidden');
        }
        function documentHideAllBuyItNowButtons() {
            const selectors = [
                '[data-testid="Checkout-button"]',
                '.shopify-payment-button__button',
                '.shopify-payment-button',
                'shopify-paypal-button',
                'more-payment-options-link'
            ];
            selectors.forEach(selector => {
                const elements = document.querySelectorAll(selector);
                elements.forEach(element => {
                    hideElement(element);
                });
            });
        }
var HB_EXT_ADDRESS = /\/extensions\/[^\/]+\/([a-z0-9][a-z0-9-]*?)(?:-(\d+(?:-\d+)*)(?:-[0-9a-f]{16,})?)?\/assets\/([^?#]+)/i;
function HB_extApp(url) {
    var m = HB_EXT_ADDRESS.exec(String(url || ''));
    return m ? { app: m[1].toLowerCase(), version: m[2] || null, file: m[3] } : null;
}
function HB_pubSubEvents() {
    try { if (typeof PUB_SUB_EVENTS !== "undefined" && PUB_SUB_EVENTS) { return PUB_SUB_EVENTS; } } catch (e) { }
    return (typeof window !== "undefined" && window.PUB_SUB_EVENTS) || null;
}
function HB_hasStandardEvents() {
    if (window.StandardEvents && typeof window.StandardEvents.CartLinesUpdateEvent === "function") return true;
    var maps = document.querySelectorAll('script[type="importmap"]');
    for (var i = 0; i < maps.length; i++) { if ((maps[i].textContent || "").indexOf('"@shopify/events"') !== -1) return true; }
    return false;
}
function HB_standardEvents() {
    if (window.StandardEvents && typeof window.StandardEvents.CartLinesUpdateEvent === "function") return Promise.resolve(window.StandardEvents);
    try { return import("@shopify/events").catch(function () { return null; }); } catch (e) { return Promise.resolve(null); }
}
function HB_hasThemeEvents() {
    var maps = document.querySelectorAll('script[type="importmap"]');
    for (var i = 0; i < maps.length; i++) { if ((maps[i].textContent || "").indexOf('"@theme/events"') !== -1) return true; }
    return false;
}
var HB_CART_APPS = [
    { name: "UpCart", key: "upcart",
      update: function () { if (typeof window.upcartRefreshCart === "function") { window.upcartRefreshCart(); return true; } return false; },
      detect: function () { return typeof window.upcartRefreshCart === "function" || !!document.getElementById("upCart") || !!document.querySelector('script[src*="/upcart-bundle"]'); },
      refresh: function () { if (typeof window.upcartRefreshCart === "function") { window.upcartRefreshCart(); } if (typeof window.upcartOpenCart === "function") { window.upcartOpenCart(); return true; } return typeof window.upcartRefreshCart === "function"; } },
    { name: "Monster", key: "monster",
      detect: function () { return typeof window.monster_refresh === "function" || !!document.getElementById("monster-cart-wrapper") || !!document.querySelector('script[src*="monster-upsells"]'); },
      refresh: function () { if (typeof window.monster_refresh === "function") { window.monster_refresh(); return true; } return false; } },
    { name: "Slide Cart", key: "slide_cart",
      update: function () { if (typeof window.SLIDECART_UPDATE === "function") { window.SLIDECART_UPDATE(); return true; } return false; },
      detect: function () { return typeof window.SLIDECART_OPEN === "function" || !!document.getElementById("slidecarthq") || !!document.querySelector('script[src*="slidecarthq"]'); },
      refresh: function () { var ok = false; if (typeof window.SLIDECART_UPDATE === "function") { window.SLIDECART_UPDATE(); ok = true; } if (typeof window.SLIDECART_OPEN === "function") { window.SLIDECART_OPEN(); ok = true; } return ok; } },
    { name: "iCart", key: "icart",
      detect: function () { return !!document.getElementById("icartCommonScriptJs") || typeof window.iCartTheme !== "undefined" || typeof window.icartDiscountUpdate === "function"; },
      update: function () { if (typeof window.icartDiscountUpdate === "function") { window.icartDiscountUpdate(); return true; } return false; },
      refresh: function () {
          if (typeof window.icartDiscountUpdate !== "function") { return false; }
          window.icartDiscountUpdate();
          if (!/\bicart-drawer-open\b/.test(document.body.className)) {
              var link = document.querySelector('#cart-icon-bubble, header a[href$="/cart"], a.header__icon--cart');
              if (link) { link.click(); }
          }
          return true;
      } },
    { name: "AOV.ai", key: "aov", takesClick: false,
      detect: function () { return typeof window.aovCartDrawerUpdate === "function" || !!document.getElementById("aov-cart-drawer") || !!document.querySelector('script[src*="aov-cart-drawer"]'); },
      update: function () { if (typeof window.aovCartDrawerUpdate === "function") { window.aovCartDrawerUpdate(); return true; } return false; },
      refresh: function () { if (typeof window.aovCartDrawerUpdateAndOpen === "function") { window.aovCartDrawerUpdateAndOpen(); return true; } if (typeof window.aovCartDrawerUpdate === "function") { window.aovCartDrawerUpdate(); return true; } return false; } },
    { name: "Kaching Cart", key: "kaching_cart", takesClick: false,
      detect: function () { return (typeof window.kachingCartApi === "object" && window.kachingCartApi !== null) || !!document.querySelector("kaching-cart, #kaching-cart") || !!document.querySelector('script[src*="kaching-cart"]'); },
      update: function () { var k = window.kachingCartApi; if (k && typeof k.refreshCart === "function") { try { Promise.resolve(k.refreshCart()).catch(function () {}); } catch (e) { return false; } return true; } return false; },
      refresh: function () { var k = window.kachingCartApi; if (k && typeof k.refreshCart === "function") { try { Promise.resolve(k.refreshCart()).catch(function () {}); } catch (e) { return false; } return true; } return false; } },
    { name: "Essential Cart Drawer", key: "x:essential-cart-drawer",
      detect: function () { var e = window.essentialCartApi; return !!e && typeof e.refreshCart === "function"; },
      update: function () { var e = window.essentialCartApi; if (!e || typeof e.refreshCart !== "function") return false; try { Promise.resolve(e.refreshCart()).catch(function () {}); } catch (x) { return false; } return true; },
      refresh: function () {
          var e = window.essentialCartApi;
          if (!e || typeof e.refreshCart !== "function") return false;
          var paths = window.essentialCartPreventAutoOpenPaths, here = location.pathname, noOpen = false;
          if (Array.isArray(paths)) { for (var i = 0; i < paths.length; i++) { if (typeof paths[i] === "string" && paths[i] && here.indexOf(paths[i]) === 0) noOpen = true; } }
          return new Promise(function (done) {
              var settled = false;
              setTimeout(function () { if (!settled) { settled = true; done(false); } }, 2500);
              Promise.resolve().then(function () { return e.refreshCart(); }).then(function () {
                  if (settled) return;
                  settled = true;
                  try { if (!noOpen && typeof e.openCart === "function") e.openCart(); done(true); } catch (x) { done(false); }
              }, function () { if (!settled) { settled = true; done(false); } });
          });
      },
      shown: function () { var e = window.essentialCartApi; try { return !!e && typeof e.isOpen === "function" && !!e.isOpen(); } catch (x) { return false; } } },
    { name: "Rebuy Smart Cart", key: "rebuy",
      detect: function () { var r = window.Rebuy; return !!(r && r.SmartCart && typeof r.SmartCart.show === "function"); },
      update: function () { var c = window.Rebuy && window.Rebuy.Cart; if (!c || typeof c.fetchShopifyCart !== "function") return false; try { c.fetchShopifyCart(function () {}); } catch (x) { return false; } return true; },
      refresh: function () {
          var r = window.Rebuy, s = r && r.SmartCart, c = r && r.Cart;
          if (!s || typeof s.show !== "function") return false;
          HB_rebuyShown = false;
          if (!HB_rebuyHeard) { HB_rebuyHeard = true; document.addEventListener("rebuy:smartcart.show", function () { HB_rebuyShown = true; }); }
          return new Promise(function (done) {
              var settled = false;
              var open = function () {
                  if (settled) return;
                  settled = true;
                  try { if (s.skip_open !== true) s.show(); done(true); } catch (x) { done(false); }
              };
              if (!c || typeof c.fetchShopifyCart !== "function") return open();
              setTimeout(function () { if (!settled) { settled = true; done(false); } }, 2500);
              try { var p = c.fetchShopifyCart(open); if (p && typeof p.then === "function") p.then(open, function () {}); } catch (x) { open(); }
          });
      },
      shown: function () { return HB_rebuyShown; } }
];
var HB_rebuyShown = false, HB_rebuyHeard = false;
function HB_cartDrawerApp() {
    try {
        for (var i = 0; i < HB_CART_APPS.length; i++) { if (HB_CART_APPS[i].detect()) { return HB_CART_APPS[i]; } }
    } catch (e) { }
    return null;
}
function HB_cartAdapter() {
    try {
        if (typeof window === "undefined" || typeof document === "undefined") return null;
        var app = HB_cartDrawerApp();
        if (app) return { kind: "app", app: app };
        var el = document.querySelector("cart-notification") || document.querySelector("cart-drawer");
        var bus = HB_pubSubEvents();
        if (el && typeof window.publish === "function" && bus && typeof bus.cartUpdate === "string") {
            return { kind: "render", el: el };
        }
        var drawer = document.querySelector("cart-drawer-component");
        var kind = !drawer ? null : HB_hasStandardEvents() ? "events" : HB_hasThemeEvents() ? "themeEvents" : null;
        if (kind) {
            var pref = document.documentElement.getAttribute("data-hb-cart");
            if (pref === "page") return null;
            return { kind: kind, el: drawer };
        }
        if (el && el.tagName === "CART-DRAWER" && !drawer && document.documentElement.getAttribute("data-hb-cart") !== "page" && !bus && typeof window.publish !== "function" && !el.renderContents
            && typeof el.open === "function" && typeof el.refresh === "function") {
            return { kind: "own", el: el };
        }
    } catch (e) { }
    return null;
}
function HB_themeSupportsCartEvents() {
    return !!HB_cartAdapter();
}
function HB_shouldUseCartEvents() {
    var mode = HB_setting("storefrontMode") || "auto";
    if (mode === "legacy") return false;
    if (mode === "event") return true;
    return HB_themeSupportsCartEvents();
}
function HB_notifyThemeCartUpdated(addResponseJson, lines, shopper) {
    try {
        var a = HB_cartAdapter();
        var bus = HB_pubSubEvents();
        if (!a && typeof window.publish === "function" && bus) { a = { kind: "render", el: document.querySelector("cart-drawer") }; }
        if (!a) return false;
        if (a.kind === "app") {
            var told = a.app.refresh();
            return (told && typeof told.then === "function") ? told.then(function (v) { return !!v; }, function () { return false; }) : !!told;
        }
        if (a.kind === "render") {
            if (typeof window.publish !== "function" || !bus) return false;
            window.publish(bus.cartUpdate, { source: "happybundle", cartData: addResponseJson });
            if (!a.el || typeof a.el.renderContents !== "function") return false;
            var render = function (json) {
                var first = json.items && json.items[0];
                if (first && json.key === undefined) { json.key = first.key; }
                if (first && json.id === undefined) { json.id = first.id; }
                a.el.renderContents(json);
                if (a.el.classList && a.el.classList.contains("is-empty")) { a.el.classList.remove("is-empty"); }
                return true;
            };
            if (addResponseJson && HB_hasSections(addResponseJson.sections)) { return render(addResponseJson); }
            return HB_fetchThemeSections(a.el).then(function (sections) {
                if (!sections) return false;
                try { return render(Object.assign({}, addResponseJson || {}, { sections: sections })); } catch (e) { return false; }
            });
        }
        if (a.kind === "events") {
            return HB_standardEvents().then(function (SE) {
                if (!SE || typeof SE.CartLinesUpdateEvent !== "function") return false;
                return HB_dispatchCartLinesUpdate(SE.CartLinesUpdateEvent, addResponseJson, lines);
            });
        }
        if (a.kind === "themeEvents") {
            return HB_dispatchThemeCartAdd(addResponseJson);
        }
        if (a.kind === "own") {
            return HB_ownSideCart(a.el, addResponseJson, shopper);
        }
        return false;
    } catch (e) {
        return false;
    }
}
function HB_ownSideCart(el, json, shopper) {
    var redraw = function () { try { Promise.resolve(el.refresh()).catch(function () {}); } catch (e) { } };
    if (!shopper) { redraw(); return true; }
    var all = function () { return Array.prototype.slice.call(el.querySelectorAll("*")); };
    var old = all(), shut = el.getAttribute("data-open-on-add") === "false";
    var drawn = function (seen) {
        var fresh = all().filter(function (n) { return old.indexOf(n) < 0 && (!seen || (HB_visibleEl(n) && HB_isShown(n))); });
        return json.items.every(function (i) { return fresh.some(function (n) { return n.outerHTML.indexOf(i.variant_id || i.id) >= 0; }); });
    };
    document.dispatchEvent(new CustomEvent("cart:added", { detail: { sections: json.sections, item: json } }));
    if (!drawn()) redraw();
    if (!shut && !el.querySelector("dialog[open]")) el.open();
    var end = Date.now() + 1500;
    return new Promise(function (done) {
        (function poll() {
            if (drawn(!shut)) return done(true);
            if (Date.now() > end) return done(false);
            setTimeout(poll, 50);
        })();
    });
}
function HB_hasSections(sections) {
    if (!sections || typeof sections !== "object") return false;
    for (var k in sections) { if (Object.prototype.hasOwnProperty.call(sections, k) && sections[k]) return true; }
    return false;
}
function HB_fetchThemeSections(el) {
    try {
        var ids = typeof el.getSectionsToRender === "function" ? el.getSectionsToRender().map(function (s) { return s.id; }) : [];
        if (!ids.length) return Promise.resolve(null);
        var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || "/";
        return fetch(root + "?sections=" + encodeURIComponent(ids.join(",")), { credentials: "same-origin" })
            .then(function (r) { return r && r.ok ? r.json() : null; })
            .then(function (j) { return HB_hasSections(j) ? j : null; })
            .catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
}
var HB_CART_COUNT_SEL = "#cart-icon-bubble, cart-count, .cart-count-bubble, .cart-bubble__text-count, [data-cart-count], .cart-count, .cart-link__bubble, .header__cart-count";
var HB_CART_SURFACE_SEL = "cart-notification, #cart-notification, cart-drawer, cart-drawer-component dialog, dialog[open], [role=dialog], [aria-modal=true], aside, [id*=cart i][class*=drawer i], [class*=cart-drawer i], [id*=cart-drawer i], [class*=CartDrawer], [id*=CartDrawer], #upCart, #monster-cart-wrapper, #slidecarthq, #aov-cart-drawer, kaching-cart";
function HB_visibleEl(e) {
    try {
        if (!e || !e.getClientRects || !e.getClientRects().length) return false;
        var cs = window.getComputedStyle(e);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) return false;
        var r = e.getBoundingClientRect();
        return r.width >= 120 && r.height >= 80 && r.bottom > 0 && r.right > 0 && r.top < (window.innerHeight || 1e4) && r.left < (window.innerWidth || 1e4);
    } catch (x) { return false; }
}
function HB_cartConfirmState() {
    var counts = [], open = [];
    try {
        document.querySelectorAll(HB_CART_COUNT_SEL).forEach(function (e) { counts.push((e.textContent || "").replace(/\s+/g, " ").trim()); });
        document.querySelectorAll(HB_CART_SURFACE_SEL).forEach(function (e) {
            var active = (e.classList && (e.classList.contains("active") || e.classList.contains("is-open") || e.classList.contains("open"))) || e.open === true;
            if (active || HB_visibleEl(e)) open.push(e);
        });
    } catch (e) { }
    return { counts: counts.join("|"), open: open, url: location.href, bodyClass: (document.body && document.body.className) || "", cartDrawerOpen: HB_cartDrawerOpen() };
}
function HB_cartDrawerOpen() {
    try {
        var c = document.querySelector("cart-drawer-component");
        var td = c && c.closest ? c.closest("theme-drawer") : null;
        if (td && (td.hasAttribute("open") || td.querySelector("dialog[open]"))) return true;
        var d = document.querySelector("cart-drawer");
        if (d && (d.hasAttribute("open") || (d.classList && d.classList.contains("active")))) return true;
    } catch (e) { }
    return false;
}
function HB_cartConfirmSnapshot() {
    var snap = HB_cartConfirmState();
    snap.countRepainted = false;
    try {
        if (typeof MutationObserver === "function") {
            var mo = new MutationObserver(function () { snap.countRepainted = true; mo.disconnect(); });
            document.querySelectorAll(HB_CART_COUNT_SEL).forEach(function (e) { mo.observe(e, { childList: true, characterData: true, subtree: true }); });
            setTimeout(function () { mo.disconnect(); }, 15000);
        }
    } catch (e) { }
    return snap;
}
function HB_themeConfirmationShown(snap, surfaceOnly) {
    try { var app = HB_cartDrawerApp(); if (app && typeof app.shown === "function" && app.shown()) return true; } catch (e) { }
    var now = HB_cartConfirmState();
    if (!snap) return now.open.length > 0;
    if (now.url !== snap.url) return true;
    if (!surfaceOnly && (now.counts !== snap.counts || snap.countRepainted === true)) return true;
    if (!surfaceOnly && snap.cartDrawerOpen && now.cartDrawerOpen) return true;
    for (var i = 0; i < now.open.length; i++) { if (snap.open.indexOf(now.open[i]) < 0) return true; }
    if (/(cart|drawer)[\w-]*open|open[\w-]*(cart|drawer)/i.test(now.bodyClass) && now.bodyClass !== snap.bodyClass) return true;
    return false;
}
function HB_awaitThemeConfirmation(snap, maxMs, surfaceOnly) {
    var limit = typeof maxMs === "number" ? maxMs : 1500;
    var t0 = Date.now();
    return new Promise(function (resolve) {
        (function poll() {
            var ok = false;
            try { ok = HB_themeConfirmationShown(snap, surfaceOnly); } catch (e) { ok = false; }
            if (ok) return resolve(true);
            if (Date.now() - t0 >= limit) return resolve(false);
            setTimeout(poll, 100);
        })();
    });
}
function HB_isShown(el) {
    try {
        if (!el || !el.isConnected) return false;
        if (typeof el.checkVisibility === "function") return el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
        if (window.getComputedStyle(el).visibility === "hidden") return false;
        for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
            if (n.hidden || window.getComputedStyle(n).display === "none") return false;
        }
        return true;
    } catch (e) { return false; }
}
function HB_gpButtonSetting(btn) {
    try {
        var host = (btn && btn.closest) ? btn.closest("gp-product-button") : null;
        if (!host) host = Array.prototype.find.call(document.querySelectorAll("gp-product-button"), HB_isShown) || null;
        if (!host) return null;
        var data = host.querySelector("script[gp-data]");
        var j = data ? JSON.parse(data.textContent || "{}") : {};
        var st = (j && j.setting) || {};
        return { el: host, effect: String(st.actionEffect || ""), message: st.enableMessage === true,
            text: String(host.getAttribute("gp-success-message") || st.successMessage || "Added to cart") };
    } catch (e) { return null; }
}
function HB_openThemeDrawer() {
    try {
        var c = document.querySelector("cart-drawer-component");
        var els = [c && c.closest ? c.closest("theme-drawer") : null, c, document.querySelector("cart-drawer")];
        for (var i = 0; i < els.length; i++) {
            var el = els[i];
            if (!el) continue;
            if (typeof el.open === "function") { el.open(); return true; }
            if (typeof el.showDialog === "function") { el.showDialog(); return true; }
        }
    } catch (e) { }
    return false;
}
function HB_showAddedMessage(text, after) {
    try {
        document.querySelectorAll(".happybundle-added").forEach(function (x) { x.remove(); });
        var m = document.createElement("p");
        m.className = "happybundle-added";
        m.setAttribute("role", "status");
        m.style.cssText = "margin:8px 0 0;text-align:center;font-size:14px";
        m.textContent = text;
        after.parentNode.insertBefore(m, after.nextSibling);
        if (!HB_isShown(m)) { m.remove(); return false; }
        setTimeout(function () { m.remove(); }, 6000);
        return true;
    } catch (e) { return false; }
}
function HB_isConfirmBuilderPage() {
    try {
        return HB_isBuilderPage() || !!document.querySelector('form.ecom-product-form, .ecom-product-single__add-to-cart--submit');
    } catch (e) {
        return false;
    }
}
function HB_builderConfirm(snap, btn) {
    var a = null;
    try { if (!HB_isConfirmBuilderPage()) return Promise.resolve(null); a = HB_cartAdapter(); } catch (e) { return Promise.resolve(null); }
    if (a && a.kind === "app") return Promise.resolve(null);
    return HB_awaitThemeConfirmation(snap, 700, true).then(function (shown) {
        if (shown) return true;
        if (snap && snap.cartDrawerOpen && HB_cartDrawerOpen()) return true;
        var gp = HB_gpButtonSetting(btn);
        if (gp && gp.effect === "continue-shopping" && gp.message && HB_showAddedMessage(gp.text, gp.el)) return true;
        if (!HB_openThemeDrawer()) return false;
        return HB_awaitThemeConfirmation(snap, 1000, true);
    });
}
function HB_dispatchCartLinesUpdate(Ev, addResponseJson, lines) {
    try {
        var deferred = typeof Ev.createPromise === "function" ? Ev.createPromise() : null;
        var source = document.querySelector('form[action*="/cart/add"]') || document.body;
        source.dispatchEvent(new Ev({
            action: "add",
            context: "product",
            lines: (lines || []).map(function (l) { return { merchandiseId: String(l.id), quantity: Number(l.quantity) || 1 }; }),
            promise: deferred ? deferred.promise : null
        }));
        if (!deferred) return true;
        var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || "/";
        return fetch(root + "cart.js", { credentials: "same-origin" })
            .then(function (r) { return r.json(); })
            .then(function (cart) {
                deferred.resolve({
                    cart: typeof Ev.createCartFromAjaxResponse === "function" ? Ev.createCartFromAjaxResponse(cart) : cart,
                    detail: { items: cart.items, source: "happybundle", sections: addResponseJson && addResponseJson.sections, didError: false }
                });
                return true;
            })
            .catch(function (err) { try { deferred.reject(err); } catch (e) { } return false; });
    } catch (e) {
        return false;
    }
}
function HB_dispatchThemeCartAdd(addResponseJson) {
    try {
        var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || "/";
        return fetch(root + "cart.js", { credentials: "same-origin" })
            .then(function (r) { return r.json(); })
            .then(function (cart) {
                if (!cart || typeof cart.item_count !== "number") return false;
                var first = addResponseJson && addResponseJson.items && addResponseJson.items[0];
                var ev = new Event("cart:update", { bubbles: true });
                ev.detail = {
                    resource: {},
                    sourceId: "happybundle",
                    source: "happybundle",
                    data: {
                        source: "happybundle",
                        itemCount: cart.item_count,
                        productId: first && first.product_id != null ? String(first.product_id) : undefined,
                        sections: addResponseJson && addResponseJson.sections
                    }
                };
                document.dispatchEvent(ev);
                return true;
            })
            .catch(function () { return false; });
    } catch (e) {
        return false;
    }
}
function HB_cartSectionsToRender() {
    try {
        var a = HB_cartAdapter();
        if (a && a.kind === "app") return "";
        if (a && a.kind === "render" && a.el && typeof a.el.getSectionsToRender === "function") {
            return a.el.getSectionsToRender().map(function (s) { return s.id; }).join(",");
        }
        if (a && (a.kind === "events" || a.kind === "themeEvents")) {
            var ids = [];
            document.querySelectorAll("cart-items-component[data-section-id]").forEach(function (c) { if (ids.indexOf(c.dataset.sectionId) < 0) ids.push(c.dataset.sectionId); });
            if (ids.length) return ids.join(",");
        }
        if (a && a.kind === "own") {
            return [a.el, document.querySelector('header a[href$="/cart"]')].map(function (e) {
                var s = e && e.closest(".shopify-section");
                return s ? s.id.replace("shopify-section-", "") : "";
            }).filter(Boolean).join(",");
        }
        var drawer = document.querySelector("cart-drawer");
        var declared = drawer && drawer.dataset ? drawer.dataset.sectionId : null;
        if (declared) return declared;
    } catch (e) { }
    return "cart-drawer,cart-icon-bubble";
}
function HB_ff(name) {
    if (typeof document === "undefined") { return false; }
    if (HB_ff.list === undefined) {
        var ids = ["hb-data", "hb-cart"], seen = false, list = null;
        for (var i = 0; i < ids.length && list === null; i++) {
            var el = document.getElementById(ids[i]);
            if (!el) { continue; }
            seen = true;
            try {
                var d = (function (d) { return typeof d === 'string' ? JSON.parse(d.replace(/<!--[\s\S]*?-->/g, '')) : d; })(JSON.parse((el.textContent || "").replace(/<!--[\s\S]*?-->/g, "")));
                var ff = d && (ids[i] === "hb-data" ? (d.cfg || {}).ff : d.ff);
                if (Array.isArray(ff)) { list = ff; }
            } catch (e) { }
        }
        if (!seen) { return false; }
        HB_ff.list = list;
    }
    return !!(HB_ff.list && HB_ff.list.indexOf(String(name)) !== -1);
}
function HB_lazyLocale() {
    var B = window.HB_BOOT || {}, S = window.Shopify || {};
    return String(S.locale || (B.locales && B.locales[0]) || 'en');
}
function HB_lazyTextCached(key) {
    try { var v = window.sessionStorage.getItem('hb:lazy:' + HB_lazyLocale() + ':' + key); return v !== null && v !== '' ? v : null; } catch (e) { return null; }
}
var HB_lazyAsked = {};
function HB_lazyText(key) {
    var cached = HB_lazyTextCached(key);
    if (cached !== null) { return Promise.resolve(cached); }
    var B = window.HB_BOOT || {}, locale = HB_lazyLocale(), ask = locale + ':' + key;
    if (HB_lazyAsked[ask]) { return HB_lazyAsked[ask]; }
    if (!window.appUrl || !B.shopDomain || typeof fetch !== 'function') { return Promise.resolve(null); }
    HB_lazyAsked[ask] = fetch(window.appUrl + '/api/store_get_translations', { method: 'POST', body: JSON.stringify({ shop_id: B.shopId, shop_permanent_domain: B.shopDomain, locales: [locale] }) })
        .then(function (r) { return r && r.ok ? r.json() : null; })
        .then(function (j) {
            var t = j && j.translations && j.translations[locale] && j.translations[locale][key];
            if (typeof t !== 'string' || t.trim() === '') { return null; }
            try { window.sessionStorage.setItem('hb:lazy:' + ask, t); } catch (e) { }
            return t;
        })
        .catch(function () { return null; })
        .then(function (t) { if (t === null) { delete HB_lazyAsked[ask]; } return t; });
    return HB_lazyAsked[ask];
}
if (typeof window !== "undefined") {
    window.HB_ff = HB_ff;
    window.HB_cartSectionsToRender = HB_cartSectionsToRender;
    window.HB_themeSupportsCartEvents = HB_themeSupportsCartEvents;
    window.HB_shouldUseCartEvents = HB_shouldUseCartEvents;
    window.HB_notifyThemeCartUpdated = HB_notifyThemeCartUpdated;
    window.HB_cartAdapter = HB_cartAdapter;
    window.HB_cartConfirmSnapshot = HB_cartConfirmSnapshot;
    window.HB_awaitThemeConfirmation = HB_awaitThemeConfirmation;
    window.HB_themeConfirmationShown = HB_themeConfirmationShown;
    window.HB_builderConfirm = HB_builderConfirm;
    window.HB_cartDrawerApp = HB_cartDrawerApp;
    window.HB_productForms = HB_productForms;
    window.HB_pageHasProductForm = HB_pageHasProductForm;
    window.HB_ownProductForm = HB_ownProductForm;
    window.HB_ownFormFetchLabel = HB_ownFormFetchLabel;
    window.HB_lazyText = HB_lazyText;
    window.HB_lazyTextCached = HB_lazyTextCached;
    window.HB_builderAddButton = HB_builderAddButton;
    window.HB_otherAppBuilder = HB_otherAppBuilder;
    window.HB_shownSubmit = HB_shownSubmit;
    window.HB_isOtherProductForm = HB_isOtherProductForm;
    window.HB_isStandInAddButton = HB_isStandInAddButton;
    window.HB_CART_APPS = HB_CART_APPS;
    window.HB_pubSubEvents = HB_pubSubEvents;
    window.HB_hasStandardEvents = HB_hasStandardEvents;
}
function HB_settle() {
    try {
        if (typeof window === "undefined" || !window.document) { return; }
        if (window.HB_EARLY_TIMER) { clearTimeout(window.HB_EARLY_TIMER); window.HB_EARLY_TIMER = null; }
        window.document.documentElement.classList.remove("hb-early");
        window.document.querySelectorAll("[data-hb-reserved]").forEach(function (el) { el.remove(); });
    } catch (e) { }
}
function HB_cssFailed(l) {
    try {
        var e = performance.getEntriesByName(l.href);
        for (var i = 0; i < e.length; i++) { if (e[i].responseEnd > 0) { return true; } }
    } catch (x) { }
    return false;
}
function HB_cssPending(doc) {
    var out = [];
    try {
        var ls = (doc || document).querySelectorAll('link[rel="stylesheet"][href*="/theme-happybundle-"]');
        for (var i = 0; i < ls.length; i++) {
            var l = ls[i];
            if (l.getAttribute("data-hb-css-failed")) { continue; }
            if (l.sheet) { if (l.media === "print") { l.media = "all"; } continue; }
            if (HB_cssFailed(l)) { l.setAttribute("data-hb-css-failed", "1"); continue; }
            out.push(l);
        }
    } catch (e) { return []; }
    return out;
}
function HB_claimReserved(el) {
    if (!el) { return; }
    if (el.hasAttribute("data-hb-reserved")) {
        el.removeAttribute("data-hb-reserved");
        el.style.display = "";
        var doc = el.ownerDocument;
        var wait = el.style.minHeight ? HB_cssPending(doc) : [];
        if (!wait.length) { el.style.minHeight = ""; return; }
        el.style.height = el.style.minHeight;
        el.setAttribute("data-hb-lock", "1");
        var left = wait.length, done = false;
        var release = function () {
            if (done) { return; }
            done = true;
            HB_releaseLocks(doc, el);
        };
        wait.forEach(function (l) {
            var one = function (ev) {
                if (ev && ev.type === "error") { l.setAttribute("data-hb-css-failed", "1"); }
                left--;
                if (left <= 0) { release(); }
            };
            l.addEventListener("load", one, { once: true });
            l.addEventListener("error", one, { once: true });
        });
        setTimeout(release, 3000);
        HB_lockSweep(doc);
    }
}
function HB_releaseLocks(doc, el) {
    try {
        var all = Array.prototype.slice.call((doc || document).querySelectorAll("[data-hb-lock]"));
        if (el && all.indexOf(el) < 0) { all.push(el); }
        all.forEach(function (x) { x.removeAttribute("data-hb-lock"); x.style.height = ""; x.style.minHeight = ""; });
    } catch (e) { }
}
function HB_lockSweep(doc) {
    var d = doc || document, w = d.defaultView;
    if (!w || w.__hbLockSweep) { return; }
    w.__hbLockSweep = true;
    var tries = 0;
    var sweep = function () {
        if (HB_cssPending(d).length && ++tries < 6) { setTimeout(sweep, 500); return; }
        HB_releaseLocks(d);
    };
    if (d.readyState === "complete") { setTimeout(sweep, 3000); } else { w.addEventListener("load", function () { setTimeout(sweep, 0); }, { once: true }); }
}
function HB_setting(name) {
    return (typeof window !== "undefined" && window.offers && window.offers[name] !== undefined)
        ? window.offers[name]
        : null;
}
function HB_withMerchantSelectors(defaults, configured) {
    if (typeof configured !== "string" || configured.trim() === "") {
        return defaults;
    }
    const extra = configured.split(",").map(s => s.trim()).filter(s => s !== "");
    return defaults.concat(extra.filter(s => !defaults.includes(s)));
}
function HB_isVisible(element) {
    if (!element || !element.isConnected) {
        return false;
    }
    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) {
        return false;
    }
    const clip = (style.clip || "").replace(/\s|px/g, "");
    if (clip === "rect(0,0,0,0)" || clip === "rect(0000)") {
        return false;
    }
    if ((style.clipPath || "").replace(/\s/g, "") === "inset(50%)") {
        return false;
    }
    const rect = element.getBoundingClientRect();
    return rect.width >= 4 && rect.height >= 4;
}
let HB_clickHookAttached = false;
function HB_matchThemeAddToCartButton(target) {
    if (!target || typeof target.closest !== "function") {
        return null;
    }
    const configured = HB_setting("atcButtonElements");
    if (typeof configured === "string" && configured.trim() !== "") {
        return target.closest(configured.trim());
    }
    const btn = target.closest('form[action$="/cart/add"] button');
    if (!btn || !HB_isVisible(btn)) {
        return null;
    }
    if (HB_isOtherProductForm(btn.closest('form[action$="/cart/add"]'))) {
        return null;
    }
    if (btn.closest(".shopify-payment-button, shopify-accelerated-checkout, shopify-paypal-button")) {
        return null;
    }
    if (btn.hasAttribute("type") && btn.getAttribute("type") !== "submit" && btn.getAttribute("name") !== "add") {
        return null;
    }
    return btn;
}
var HB_OPTIONS_APP_ADD_BUTTONS = "#tcustomizer-add, button[name=tcustomizer-add]";
function HB_isStandInAddButton(b) {
    try {
        if (!b || b.tagName !== "BUTTON" || (b.getAttribute("type") || "submit") === "submit") return false;
        if (b.closest('[id^="moose-"], .moose-fbtr, .happybundle-sticky, .shopify-payment-button')) return false;
        if (!b.getClientRects || !b.getClientRects().length) return false;
        if (b.matches(HB_OPTIONS_APP_ADD_BUTTONS)) return true;
        var form = b.form || b.closest("form");
        if (!form || !/\/cart\/add/.test(form.getAttribute("action") || "")) return false;
        if (/quantity|qty|minus|plus|increase|decrease|arrow|slider|swatch|wishlist/i.test((b.className || "") + " " + (b.getAttribute("name") || "") + " " + (b.id || ""))) return false;
        var words = function (x) { return String(x.className || "").split(/\s+/).filter(function (c) { return c && !/^(button|btn|button--.*|btn--.*)$/.test(c); }); };
        var text = function (x) { return String(x.textContent || "").replace(/\s+/g, " ").trim().toLowerCase(); };
        var mine = words(b), label = text(b);
        var hidden = [].slice.call(form.querySelectorAll('button[type="submit"], button[name="add"], input[type="submit"], button:not([type])')).filter(function (h) {
            return h !== b && (!h.getClientRects || !h.getClientRects().length);
        });
        return hidden.some(function (h) { return words(h).some(function (c) { return mine.indexOf(c) !== -1; }) || (label && text(h) === label); });
    } catch (e) { return false; }
}
function HB_isBuilderPage() {
    try {
        return !!document.querySelector('form[action*="/cart/add"] [data-pf-type], form.pf-product-form, gp-product, gp-product-button, [data-gp-type], [data-replo-id], .shg-product-form');
    } catch (e) {
        return false;
    }
}
function HB_hookThemeAddToCartButton(hookedBtn, handler) {
    if (HB_clickHookAttached) {
        return;
    }
    const configured = HB_setting("atcButtonElements");
    const merchantConfigured = typeof configured === "string" && configured.trim() !== "";
    const neverSubmits = !!hookedBtn && hookedBtn.tagName === "BUTTON" && hookedBtn.getAttribute("type") === "button";
    const builderPage = HB_isBuilderPage();
    const drawerApp = HB_cartDrawerApp();
    const clickAddWrapper = !!hookedBtn && typeof hookedBtn.closest === "function" && !!hookedBtn.closest("buy-button");
    const clickAddAlpine = !!hookedBtn && typeof hookedBtn.closest === "function" && typeof hookedBtn.hasAttribute === "function"
        && hookedBtn.hasAttribute("data-add-to-cart") && !!hookedBtn.closest('[x-data^="productForm"]');
    const productForm = !!hookedBtn && typeof hookedBtn.closest === "function" && hookedBtn.closest("product-form");
    const clickAddForm = () => !!productForm && !!productForm.cartAddEvents && hookedBtn.hasAttribute("data-add-to-cart");
    const drawerTakesClick = !!drawerApp && drawerApp.takesClick !== false;
    if (!merchantConfigured && !neverSubmits && !builderPage && !drawerTakesClick && !clickAddWrapper && !clickAddAlpine && HB_isVisible(hookedBtn) && !clickAddForm()) {
        if (productForm && !customElements.get("product-form")) {
            customElements.whenDefined("product-form").then(() => { if (clickAddForm()) { HB_hookThemeAddToCartButton(hookedBtn, handler); } });
        }
        return;
    }
    HB_clickHookAttached = true;
    consoleLog(
        "[happybundle] Add to Cart click interception ENABLED (" +
        (merchantConfigured ? "merchant selector: " + configured : neverSubmits ? "hooked button is type=button" : builderPage ? "page builder page" : drawerApp ? "cart drawer app: " + drawerApp.name : clickAddWrapper ? "theme adds on click (buy-button)" : clickAddAlpine ? "theme adds on click (productForm)" : "hooked button is not visible") + ")"
    );
    window.addEventListener("click", function (e) {
        const btn = HB_matchThemeAddToCartButton(e.target);
        if (!btn) {
            return;
        }
        consoleLog("[happybundle] Intercepted theme Add to Cart click:", btn);
        e.stopImmediatePropagation();
        handler(e, btn);
    }, true);
}
function consoleLog( ) {
    if (typeof shouldConsoleLog !== "undefined" && shouldConsoleLog == true) {
        console.log.apply(console, arguments);
    }
}
    window.HB_params = function () {
        var p = {
            shop_id: window.HB_BOOT.shopId,
            shop_permanent_domain: window.HB_BOOT.shopDomain
        };
        if (window.HB_BOOT.product) {
            p.product_id = window.HB_BOOT.product.id;
            p.product_gid = window.HB_BOOT.product.gid;
            p.product_collections = window.HB_BOOT.product.collections;
        }
        p.locale = window.Shopify.locale;
        p.country = window.Shopify.country;
        p.currency = window.Shopify.currency;
        p.theme = window.Shopify.theme;
        return p;
    };
var HB_INK_MIN = 4.5;
var HB_INK_AIM = 4.6;
var HB_INK_GREY_CHROMA = 0.1;
var HB_INK_FAR = 2.5;
var HB_inkRoots = [];
function HB_inkParse(v) {
    var m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/.exec(String(v || ''));
    if (!m) { return null; }
    var a = m[4] === undefined ? 1 : (/%$/.test(m[4]) ? parseFloat(m[4]) / 100 : Number(m[4]));
    return [Number(m[1]), Number(m[2]), Number(m[3]), isNaN(a) ? 1 : a];
}
function HB_inkLum(c) {
    var w = [0.2126, 0.7152, 0.0722], s = 0;
    for (var i = 0; i < 3; i++) { var v = c[i] / 255; s += w[i] * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }
    return s;
}
function HB_inkRatio(a, b) {
    var x = HB_inkLum(a), y = HB_inkLum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function HB_inkOver(top, under) {
    var a = top[3];
    return [0, 1, 2].map(function (i) { return Math.round(top[i] * a + under[i] * (1 - a)); });
}
var HB_inkCS = null;
function HB_inkStyle(x) {
    if (!HB_inkCS) { return window.getComputedStyle(x); }
    var c = HB_inkCS.get(x);
    if (!c) { c = window.getComputedStyle(x); c = { backgroundColor: c.backgroundColor, backgroundImage: c.backgroundImage, color: c.color }; HB_inkCS.set(x, c); }
    return c;
}
function HB_inkStops(img) {
    var out = [], re = /rgba?\([^)]*\)|#[0-9a-f]{3,8}\b/gi, m;
    while ((m = re.exec(img)) !== null) {
        var c = m[0].charAt(0) === '#' ? HB_inkHex(m[0]) : HB_inkParse(m[0]);
        if (c) { out.push(c); }
    }
    return out;
}
function HB_inkHex(h) {
    h = h.slice(1);
    if (h.length === 3 || h.length === 4) { h = h.split('').map(function (x) { return x + x; }).join(''); }
    if (h.length !== 6 && h.length !== 8) { return null; }
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16), h.length === 8 ? parseInt(h.substr(6, 2), 16) / 255 : 1];
}
function HB_inkMix(v) {
    var m = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/.exec(String(v || ''));
    return m ? [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : Number(m[4])] : null;
}
function HB_inkSurfaces(el) {
    var layers = [];
    for (var x = el; x && x.nodeType === 1; x = x.parentElement) {
        var cs = HB_inkStyle(x);
        var img = cs.backgroundImage && cs.backgroundImage !== 'none' ? String(cs.backgroundImage) : '';
        var done = false;
        if (img) {
            if (/url\(/i.test(img) || !/gradient/i.test(img)) { return null; }
            var stops = HB_inkStops(img);
            if (!stops.length) { return null; }
            layers.push({ stops: stops });
            done = stops.every(function (c) { return c[3] >= 1; });
        }
        if (!done) {
            var c = HB_inkParse(cs.backgroundColor) || (x === el && el.classList && el.classList.contains('moose-vd__perk') ? HB_inkMix(cs.backgroundColor) : null);
            if (c && c[3] > 0) { layers.push(c); done = c[3] >= 1; }
        }
        if (done) { break; }
    }
    var out = [[255, 255, 255]];
    for (var i = layers.length - 1; i >= 0; i--) {
        var L = layers[i], next = [];
        out.forEach(function (under) {
            (L.stops || [L]).forEach(function (c) {
                var v = HB_inkOver(c, under), key = v.join(',');
                if (!next.some(function (n) { return n.join(',') === key; })) { next.push(v); }
            });
        });
        out = next.slice(0, 12);
    }
    return out;
}
function HB_inkSurface(el) {
    var all = HB_inkSurfaces(el);
    return all && all.length === 1 ? all[0] : null;
}
function HB_inkWorst(ink, surfaces) {
    var w = Infinity;
    for (var i = 0; i < surfaces.length; i++) {
        var seen = ink[3] !== undefined && ink[3] < 1 ? HB_inkOver(ink, surfaces[i]) : ink.slice(0, 3);
        w = Math.min(w, HB_inkRatio(seen, surfaces[i]));
    }
    return w;
}
function HB_inkHsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d > 0) {
        s = d / (1 - Math.abs(2 * l - 1));
        if (mx === r) { h = ((g - b) / d) % 6; } else if (mx === g) { h = (b - r) / d + 2; } else { h = (r - g) / d + 4; }
        h /= 6; if (h < 0) { h += 1; }
    }
    return [h, Math.min(1, s), l];
}
function HB_inkRgb(hsl) {
    var h = hsl[0] * 6, s = hsl[1], l = hsl[2];
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h % 2 - 1)), m = l - c / 2;
    var t = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
    return t.map(function (v) { return Math.max(0, Math.min(255, Math.round((v + m) * 255))); });
}
function HB_inkShift(ink, surfaces, aim) {
    if (!ink || !surfaces || !surfaces.length) { return null; }
    aim = aim || HB_INK_AIM;
    var base = ink[3] !== undefined && ink[3] < 1 ? HB_inkOver(ink, surfaces[0]) : ink.slice(0, 3);
    var hsl = HB_inkHsl(base);
    var down = HB_inkWorst([0, 0, 0], surfaces) >= HB_inkWorst([255, 255, 255], surfaces);
    return HB_inkWalk(hsl, surfaces, aim, down) || HB_inkWalk(hsl, surfaces, aim, !down);
}
function HB_inkWalk(hsl, surfaces, aim, down) {
    for (var l = hsl[2]; ; ) {
        l = down ? Math.max(0, l - 0.002) : Math.min(1, l + 0.002);
        var c = HB_inkRgb([hsl[0], hsl[1], l]);
        if (HB_inkWorst(c, surfaces) >= aim) { return c; }
        if (l <= 0 || l >= 1) { return null; }
    }
}
function HB_inkAchromatic(ink, surface) {
    var c = ink[3] !== undefined && ink[3] < 1 && surface ? HB_inkOver(ink, surface) : ink;
    return (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255 < HB_INK_GREY_CHROMA;
}
function HB_inkTextEls(root) {
    var out = [];
    var all = root.querySelectorAll('*');
    for (var i = -1; i < all.length; i++) {
        var el = i < 0 ? root : all[i];
        var tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE' || tag === 'svg' || tag === 'SVG' || (el.closest && el.closest('svg'))) { continue; }
        for (var n = el.firstChild; n; n = n.nextSibling) {
            if (n.nodeType === 3 && /\S/.test(n.nodeValue)) { out.push(el); break; }
        }
    }
    return out;
}
function HB_inkThemeCandidates(root) {
    var out = [];
    try {
        var host = root.parentElement;
        while (host && host.closest && host.closest('[id^="moose-"], .moose-fbtr')) { host = host.parentElement; }
        var h = host && HB_inkParse(window.getComputedStyle(host).color);
        if (h) { out.push(h); }
        var t = document.querySelector('.product__title h1, .product__title, h1.product-title, .product-title h1, main h1, h1');
        var c = t && HB_inkParse(window.getComputedStyle(t).color);
        if (c) { out.push(c); }
    } catch (e) { }
    return out;
}
function HB_inkReset(root) {
    var els = root.querySelectorAll('[data-hb-inkfix]');
    for (var i = -1; i < els.length; i++) {
        var el = i < 0 ? root : els[i];
        if (!el.hasAttribute || !el.hasAttribute('data-hb-inkfix')) { continue; }
        if (el._hbInkPrev) { el.style.setProperty('color', el._hbInkPrev[0], el._hbInkPrev[1]); } else { el.style.removeProperty('color'); }
        el._hbInkPrev = null;
        el.removeAttribute('data-hb-inkfix');
    }
}
function HB_inkGuard(root) {
    if (!root || !root.querySelectorAll || typeof window === 'undefined' || !window.getComputedStyle) { return 0; }
    var fixed = 0;
    try {
        HB_inkReset(root);
        if (typeof HB_readable === 'function') { HB_readable(root); }
        var theme = null;
        HB_inkCS = typeof WeakMap === 'function' ? new WeakMap() : null;
        var els = HB_inkTextEls(root);
        var plan = [];
        for (var i = 0; i < els.length; i++) {
            var el = els[i];
            var ink = HB_inkParse(HB_inkStyle(el).color);
            if (!ink || ink[3] === 0) { continue; }
            var surfaces = HB_inkSurfaces(el);
            if (!surfaces) { continue; }
            var worst = HB_inkWorst(ink, surfaces);
            if (worst >= HB_INK_MIN) { continue; }
            var far = worst < HB_INK_FAR && HB_inkAchromatic(ink, surfaces[0]);
            var pick = far ? null : HB_inkShift(ink, surfaces), src = 'shift';
            if (pick) { plan.push([el, pick, src]); continue; }
            if (theme === null) { theme = HB_inkThemeCandidates(root); }
            src = 'contrast';
            for (var k = 0; k < theme.length && !pick; k++) {
                if ((theme[k][3] >= 1 || surfaces.length === 1) && HB_inkWorst(theme[k], surfaces) >= HB_INK_MIN) { pick = surfaces.length === 1 && theme[k][3] < 1 ? HB_inkOver(theme[k], surfaces[0]) : theme[k].slice(0, 3); src = 'theme'; }
            }
            if (!pick && far) { pick = HB_inkShift(ink, surfaces); src = pick ? 'shift' : src; }
            if (!pick) { pick = HB_inkWorst([17, 17, 17], surfaces) >= HB_inkWorst([255, 255, 255], surfaces) ? [17, 17, 17] : [255, 255, 255]; }
            plan.push([el, pick, src]);
        }
        HB_inkCS = null;
        for (var j = 0; j < plan.length; j++) {
            var e = plan[j][0];
            var prev = e.style.getPropertyValue('color');
            e._hbInkPrev = prev ? [prev, e.style.getPropertyPriority('color')] : null;
            e.style.setProperty('color', 'rgb(' + plan[j][1].join(', ') + ')', 'important');
            e.setAttribute('data-hb-inkfix', plan[j][2]);
            fixed++;
        }
    } catch (err) { }
    HB_inkCS = null;
    return fixed;
}
function HB_mutNet(recs) {
    if (!recs || !recs.length) { return false; }
    var seen = [];
    for (var i = 0; i < recs.length; i++) {
        var r = recs[i];
        if (r.type !== 'attributes' || !r.target || typeof r.target.getAttribute !== 'function') { return true; }
        var dup = false;
        for (var j = 0; j < seen.length; j++) { if (seen[j][0] === r.target && seen[j][1] === r.attributeName) { dup = true; break; } }
        if (dup) { continue; }
        seen.push([r.target, r.attributeName]);
        if (r.oldValue !== r.target.getAttribute(r.attributeName)) { return true; }
    }
    return false;
}
function HB_inkTextSwapsOnly(records) {
    if (!records || !records.length) { return false; }
    for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type !== 'childList' || !r.removedNodes || !r.removedNodes.length) { return false; }
        var lists = [r.addedNodes || [], r.removedNodes];
        for (var l = 0; l < 2; l++) {
            for (var j = 0; j < lists[l].length; j++) { if (!lists[l][j] || lists[l][j].nodeType !== 3) { return false; } }
        }
    }
    return true;
}
var HB_inkQueue = [];
function HB_inkSoon(root) {
    if (HB_inkQueue.indexOf(root) === -1) { HB_inkQueue.push(root); }
    if (HB_inkQueue.length > 1) { return; }
    var later = typeof queueMicrotask === 'function' ? queueMicrotask : function (f) { Promise.resolve().then(f); };
    later(HB_inkFlush);
}
function HB_inkFlush() {
    HB_inkQueue.splice(0).forEach(function (r) { if (r.isConnected !== false) { HB_inkGuard(r); } });
}
function HB_inkWatch(root) {
    if (!root || !root.querySelectorAll || typeof window === 'undefined') { return; }
    HB_inkSoon(root);
    if (root._hbInk) { return; }
    var st = root._hbInk = { queued: false, late: null };
    if (HB_inkRoots.indexOf(root) === -1) { HB_inkRoots.push(root); }
    var run = function () { st.queued = false; if (root.isConnected) { HB_inkGuard(root); } };
    var soon = function () {
        if (st.late) { clearTimeout(st.late); }
        st.late = setTimeout(function () { st.late = null; if (root.isConnected) { HB_inkGuard(root); } }, 450);
        if (st.queued) { return; }
        st.queued = true;
        (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : setTimeout)(run);
    };
    root.addEventListener('change', soon, true);
    root.addEventListener('click', soon, true);
    if (typeof MutationObserver === 'function') {
        new MutationObserver(function (records) { if (!HB_inkTextSwapsOnly(records) && HB_mutNet(records)) { soon(); } }).observe(root, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'checked', 'aria-checked', 'aria-pressed', 'data-selected', 'selected'] });
    }
    setTimeout(soon, 1500);
    if (document.readyState !== 'complete') { window.addEventListener('load', soon); }
}
var HB_INK_ROOTS = '#moose-fb__container, #moose-fb__container-default, #moose-vd__container, #moose-vd__container-default, #moose-addons__container, #moose-addons__container-default, .moose-fbtr';
function HB_inkScan() {
    try {
        document.querySelectorAll(HB_INK_ROOTS).forEach(function (el) { if (!el._hbInk && el.children.length) { HB_inkWatch(el); } });
    } catch (e) { }
}
if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof MutationObserver === 'function') {
    (function () {
        var queued = false;
        var later = function () { if (queued) { return; } queued = true; (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : setTimeout)(function () { queued = false; HB_inkScan(); }); };
        var mayHoldRoot = function (records) {
            for (var i = 0; i < records.length; i++) {
                var added = records[i].addedNodes;
                for (var j = 0; j < added.length; j++) {
                    var n = added[j];
                    if (n.nodeType === 1 && !(document.head && document.head.contains(n))) { return true; }
                }
            }
            return false;
        };
        new MutationObserver(function (records) { if (mayHoldRoot(records)) { later(); } }).observe(document.documentElement, { childList: true, subtree: true });
        document.addEventListener('DOMContentLoaded', later);
    })();
}
if (typeof window !== 'undefined') {
    window.HB_inkGuard = HB_inkGuard;
    window.HB_inkWatch = HB_inkWatch;
    window.HB_inkTextSwapsOnly = HB_inkTextSwapsOnly;
    window.HB_mutNet = HB_mutNet;
    window.HB_inkFlush = HB_inkFlush;
    window.HB_inkRatio = HB_inkRatio;
    window.HB_inkSurfaces = HB_inkSurfaces;
    window.HB_inkWorst = HB_inkWorst;
    window.HB_inkShift = HB_inkShift;
    window.HB_inkAchromatic = HB_inkAchromatic;
}
;(function () { var L = window.HB_LOADED = window.HB_LOADED || {}; L['theme'] = 1; if (typeof window.HB_onDep === 'function') { window.HB_onDep(); } })();
