class PriceCalculator {
        static toCents(amount) {
            const numAmount = typeof amount === 'number' ? amount : parseFloat(amount || 0);
            return Math.round(numAmount * 100);
        }
        static toDecimal(cents) {
            return (cents / 100).toFixed(2);
        }
        static percentOfCents(price_cents, pct, mode, step) {
            const unit = step || 1;
            const num = Math.round(price_cents) * Math.round(pct * 10000);
            const den = 1000000 * unit;
            const floorQ = (n) => (n - (n % den)) / den;
            const q = mode === 'floor' ? floorQ(num) : floorQ(num + den / 2);
            return q * unit;
        }
        static calculatePercentageDiscount(price, percentage) {
            const numPrice = typeof price === 'number' ? price : parseFloat(price || 0);
            const numPercentage = typeof percentage === 'number' ? percentage : parseFloat(percentage || 0);
            return this.toDecimal(this.percentOfCents(this.toCents(numPrice), numPercentage, 'half_up', 1));
        }
        static percentageLineSaving(price, qty, percentage, roundTotal) {
            const unit = this.toCents(typeof price === 'number' ? price : parseFloat(price || 0));
            if (roundTotal === 'floor') { return this.toDecimal(this.percentOfCents(unit, Number(percentage) || 0, 'floor', 1) * Math.max(0, Math.round(Number(qty) || 0))); }
            if (roundTotal) { return this.toDecimal(this.percentOfCents(unit * Math.max(0, Math.round(Number(qty) || 0)), Number(percentage) || 0, 'half_up', 1)); }
            const each = this.percentOfCents(unit, 100 - (Number(percentage) || 0), 'half_up', 1);
            return this.toDecimal(Math.max(0, unit - each) * Math.max(0, Math.round(Number(qty) || 0)));
        }
        static currencyDecimals(code) {
            return PriceCalculator.ZERO_DECIMAL_CURRENCIES.indexOf(String(code || '').toUpperCase()) >= 0 ? 0 : 2;
        }
        static calculateUnitPercentageDiscount(price, percentage, decimals) {
            const numPrice = typeof price === 'number' ? price : parseFloat(price || 0);
            const numPercentage = typeof percentage === 'number' ? percentage : parseFloat(percentage || 0);
            const d = decimals === 0 ? 0 : 2;
            return this.toDecimal(this.percentOfCents(this.toCents(numPrice), numPercentage, 'floor', d === 0 ? 100 : 1));
        }
        static calculateFixedDiscount(price, discountAmount) {
            const numDiscount = typeof discountAmount === 'number' ? discountAmount : parseFloat(discountAmount || 0);
            return numDiscount.toFixed(2);
        }
        static addAmounts(amount1, amount2) {
            const numAmount1 = typeof amount1 === 'number' ? amount1 : parseFloat(amount1 || 0);
            const numAmount2 = typeof amount2 === 'number' ? amount2 : parseFloat(amount2 || 0);
            const cents1 = this.toCents(numAmount1);
            const cents2 = this.toCents(numAmount2);
            return this.toDecimal(cents1 + cents2);
        }
        static subtractAmounts(amount1, amount2) {
            const numAmount1 = typeof amount1 === 'number' ? amount1 : parseFloat(amount1 || 0);
            const numAmount2 = typeof amount2 === 'number' ? amount2 : parseFloat(amount2 || 0);
            const cents1 = this.toCents(numAmount1);
            const cents2 = this.toCents(numAmount2);
            return this.toDecimal(cents1 - cents2);
        }
        static multiplyAmount(amount, quantity) {
            const numAmount = typeof amount === 'number' ? amount : parseFloat(amount || 0);
            const numQuantity = typeof quantity === 'number' ? Math.floor(quantity) : parseInt(quantity || 0);
            const cents = this.toCents(numAmount);
            return this.toDecimal(cents * numQuantity);
        }
        static calculateProportionalDiscount(price, totalPrice, discountAmount) {
            const priceCents = this.toCents(price);
            const totalCents = this.toCents(totalPrice);
            const discountCents = this.toCents(discountAmount);
            if (totalCents === 0) return "0.00";
            const proportionalDiscountCents = Math.round((priceCents * discountCents) / totalCents);
            return this.toDecimal(proportionalDiscountCents);
        }
        static shareFixedDiscount(prices, amount) {
            const cents = (prices || []).map((p) => this.toCents(p));
            const total = cents.reduce((a, b) => a + b, 0);
            const cap = Math.max(0, Math.min(this.toCents(amount), total));
            let left = cap;
            return cents.map((c, i) => {
                const share = i === cents.length - 1 ? left : Math.min(left, total ? Math.round((c * cap) / total) : 0);
                left -= share;
                return this.toDecimal(share);
            });
        }
        static marketBundleTotal(now, was, market, units) {
            const d = this.toCents(now);
            if (market === null || market === undefined || market === '') { return this.toDecimal(d); }
            const t = this.toCents(market), u = this.toCents(was);
            const slack = 100 * (1 + Math.max(1, parseInt(units, 10) || 1));
            if (!(t > 0) || t > u || Math.abs(t - d) >= slack) { return this.toDecimal(d); }
            return this.toDecimal(t);
        }
        static marketLineIndex(amounts, delta) {
            let best = -1;
            (amounts || []).forEach((a, i) => {
                const c = this.toCents(a);
                if (c + this.toCents(delta) >= 0 && (best < 0 || c > this.toCents(amounts[best]))) { best = i; }
            });
            return best;
        }
    }
    PriceCalculator.ZERO_DECIMAL_CURRENCIES = ['BIF','CLP','DJF','GNF','ISK','JPY','KMF','KRW','PYG','RWF','UGX','VND','VUV','XAF','XOF','XPF'];
class MoneyPattern {
    static derive(samples) {
        if (!Array.isArray(samples) || samples.length === 0) { return null; }
        const usable = samples.filter(s =>
            s && Number.isFinite(Number(s.amount)) && typeof s.rendered === 'string' && s.rendered.length);
        if (!usable.length) { return null; }
        const teacher = usable.reduce((a, b) => Math.abs(Number(b.amount)) > Math.abs(Number(a.amount)) ? b : a);
        const pattern = this._readOne(teacher);
        if (!pattern) { return null; }
        for (const s of usable) {
            if (this.format(pattern, Number(s.amount)) !== s.rendered) { return null; }
        }
        return pattern;
    }
    static _readOne(sample) {
        const rendered = sample.rendered;
        const amount = Math.abs(Number(sample.amount));
        const m = rendered.match(/[\d][\d.,    '’]*\d|\d/);
        if (!m) { return null; }
        const numeric = m[0];
        const prefix = rendered.slice(0, m.index);
        const suffix = rendered.slice(m.index + numeric.length);
        const digits = numeric.replace(/\D/g, '');
        let decimals = -1;
        for (let d = 0; d <= 4; d++) {
            if (String(Math.round(amount * Math.pow(10, d))) === digits) { decimals = d; break; }
        }
        if (decimals < 0) { return null; }
        let decimalSep = '';
        let groupingPart = numeric;
        if (decimals > 0) {
            const cut = numeric.length - decimals - 1;
            decimalSep = numeric[cut];
            if (/\d/.test(decimalSep)) { return null; }
            groupingPart = numeric.slice(0, cut);
        }
        const groupingSeps = groupingPart.replace(/\d/g, '');
        const thousandsSep = groupingSeps.length ? groupingSeps[0] : '';
        if (thousandsSep && [...groupingSeps].some(c => c !== thousandsSep)) { return null; }
        return { prefix, suffix, thousandsSep, decimalSep, decimals };
    }
    static format(pattern, amount) {
        if (!pattern) { return null; }
        const n = Number(amount);
        if (!Number.isFinite(n)) { return null; }
        const negative = n < 0;
        const abs = Math.abs(n);
        const scaled = Math.round(abs * Math.pow(10, pattern.decimals));
        const asString = String(scaled).padStart(pattern.decimals + 1, '0');
        const whole = pattern.decimals ? asString.slice(0, -pattern.decimals) : asString;
        const frac = pattern.decimals ? asString.slice(-pattern.decimals) : '';
        const grouped = pattern.thousandsSep
            ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, pattern.thousandsSep)
            : whole;
        const body = frac ? grouped + pattern.decimalSep + frac : grouped;
        return (negative ? '-' : '') + pattern.prefix + body + pattern.suffix;
    }
}
function hbHtmlToText(s) {
    try {
        if (typeof DOMParser === "function") {
            const doc = new DOMParser().parseFromString("<!doctype html><body>" + s, "text/html");
            if (doc && doc.body) { return doc.body.textContent; }
        }
    } catch (e) { }
    const named = { nbsp: "\u00a0", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", euro: "\u20ac", pound: "\u00a3", yen: "\u00a5", cent: "\u00a2" };
    return s.replace(/<[^>]*>/g, "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (m, e) {
        if (e.charAt(0) === "#") {
            const code = e.charAt(1).toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
            return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
        }
        const k = e.toLowerCase();
        return Object.prototype.hasOwnProperty.call(named, k) ? named[k] : m;
    });
}
function hbEscHtml(s) {
    return String(s === null || s === undefined ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
function HB_moneyOn() {
    try {
        var b = typeof window !== 'undefined' && window.HB_BOOT, c = b && b.currency;
        if (!c || b.shopDomain === 'preview.myshopify.com') { return false; }
        return !!(c.active && c.shop && String(c.active).toUpperCase() === String(c.shop).toUpperCase());
    } catch (e) { return false; }
}
var HB_ccTimer = null;
function HB_reConvert() {
    try {
        if (typeof window === 'undefined' || !window.bucksCC || !HB_moneyOn()) { return; }
        if (HB_ccTimer !== null) { clearTimeout(HB_ccTimer); }
        HB_ccTimer = setTimeout(function () {
            HB_ccTimer = null;
            try { var b = (window || {}).bucksCC || {}; if (b.reConvert) { b.reConvert(); } } catch (e) { }
        }, 120);
    } catch (e) { }
}
function HB_moneyCls(cls) {
    if (!HB_moneyOn()) { return cls; }
    HB_reConvert();
    return /(^|\s)money(\s|$)/.test(cls) ? cls : (cls ? cls + ' money' : 'money');
}
function HB_moneyHtml(text) {
    var h = hbEscHtml(text);
    return h !== '' && HB_moneyOn() ? '<span class="' + HB_moneyCls('money') + '">' + h + '</span>' : h;
}
function HB_moneyIn(html, token, text) {
    var m = HB_moneyHtml(text);
    return String(html).split(token).join(m);
}
function HB_moneyFill(el, tpl, token, text) {
    if (!el) { return; }
    tpl = String(tpl); text = String(text);
    var plain = tpl.split(token).join(text);
    if (!HB_moneyOn() || tpl.indexOf(token) === -1) { if (el.textContent !== plain) { el.textContent = plain; } return; }
    var want = tpl + '\u0000' + text;
    if (el._hbMoney === want && el._hbMoneyEl && el._hbMoneyEl.parentNode === el) { return; }
    el.textContent = '';
    tpl.split(token).forEach(function (part, i) {
        if (i > 0) { var s = el.ownerDocument.createElement('span'); s.className = HB_moneyCls('money'); s.textContent = text; el.appendChild(s); el._hbMoneyEl = s; }
        if (part !== '') { el.appendChild(el.ownerDocument.createTextNode(part)); }
    });
    el._hbMoney = want;
}
function HB_moneySet(el, text, notAmount) {
    if (!el) { return; }
    if (el.textContent !== text || el._hbMoney) { el.textContent = text; el._hbMoney = null; }
    if (notAmount || !/\d/.test(text) || !HB_moneyOn()) { if (el.classList && el.classList.contains('money')) { el.classList.remove('money'); } return; }
    el.className = HB_moneyCls(String(el.className || '').trim());
}
if (typeof document !== 'undefined' && document.addEventListener && !window.HB_ccBound) {
    window.HB_ccBound = true;
    document.addEventListener('BUCKS_SELECTED_CURRENCY', function () { HB_reConvert(); });
}
function HB_moneyTpl(el) {
    var c = el && el.closest && (HB_moneyOn() ? el.querySelector('.money') : document.querySelector('.moose-fb__choice:not([data-hb-picked])')) ? el.closest('[data-hb-from]') : null;
    var t = c && c.getAttribute('data-hb-from');
    return t && t.indexOf('{amount}') !== -1 ? t : '{amount}';
}
function hbPut(el, text, notAmount) { HB_moneySet(el, String(text), notAmount); }
const hbMoneyTextSeen = new Map();
function hbMoneyText(s) {
    if (typeof s !== "string" || (s.indexOf("<") === -1 && s.indexOf("&") === -1)) { return s; }
    if (hbMoneyTextSeen.has(s)) { return hbMoneyTextSeen.get(s); }
    let out = s;
    for (let i = 0; i < 3 && (out.indexOf("<") !== -1 || out.indexOf("&") !== -1); i++) {
        const next = hbHtmlToText(out);
        if (next === out) { break; }
        out = next;
    }
    if (hbMoneyTextSeen.size < 32) { hbMoneyTextSeen.set(s, out); }
    return out;
}
let hbPatternCache;
function hbMarketPattern() {
    if (hbPatternCache !== undefined) { return hbPatternCache; }
    hbPatternCache = null;
    try {
        const boot = window.HB_BOOT;
        const samples = boot && boot.moneyFormatSamples;
        if (!Array.isArray(samples) || !samples.length) { return hbPatternCache; }
        hbPatternCache = MoneyPattern.derive(samples.map(x =>
            (x && typeof x.rendered === "string") ? { amount: x.amount, rendered: hbMoneyText(x.rendered) } : x));
    } catch (e) { }
    return hbPatternCache;
}
let hbFormatReported = false;
function hbReportUnreadableFormat() {
    if (hbFormatReported) { return; }
    hbFormatReported = true;
    try {
        const samples = (window.HB_BOOT && window.HB_BOOT.moneyFormatSamples) || null;
        if (!samples) { return; }
        consoleLog("[happybundle] could not read this market's money format; using the shop format", samples);
    } catch (e) { }
}
function hbLocalisePrices(root) {
    if (!root || typeof root.querySelectorAll !== "function") { return root; }
    const pattern = hbMarketPattern();
    if (!pattern) { return root; }
    const nodes = root.querySelectorAll("[data-hb-amount]");
    for (const node of nodes) {
        const amount = parseFloat(node.getAttribute("data-hb-amount"));
        if (!Number.isFinite(amount)) { continue; }
        const rendered = node.hasAttribute("data-hb-short") ? hbMoneyShort(amount) : MoneyPattern.format(pattern, amount);
        if (rendered !== null && rendered !== "") { node.textContent = hbBidiMoney(rendered); }
    }
    return root;
}
function hbLocalisePriceHtml(html) {
    if (typeof html !== "string" || html.indexOf("data-hb-amount") === -1) { return html; }
    if (!hbMarketPattern()) { return html; }
    try {
        const holder = document.createElement("div");
        holder.innerHTML = html;
        hbLocalisePrices(holder);
        return holder.innerHTML;
    } catch (e) {
        return html;
    }
}
function hbBidiMoney(text) {
    if (typeof text !== "string" || text === "" || typeof document === "undefined" || !document.documentElement) { return text; }
    const h = document.documentElement;
    const rtl = (h.getAttribute("dir") || "").toLowerCase() === "rtl" || h.hasAttribute("data-hb-rtl")
        || !!(document.body && (document.body.getAttribute("dir") || "").toLowerCase() === "rtl");
    return rtl && text.charAt(0) !== "\u2068" ? "\u2068" + text + "\u2069" : text;
}
function hbDropCurrencyCode(text) {
    if (typeof text !== "string") { return text; }
    const m = text.match(/(^|[\s\u00a0\u2068])([A-Z]{3})(?=$|[\s\u00a0\u2069])/);
    if (!m) { return text; }
    const out = (text.slice(0, m.index + m[1].length) + text.slice(m.index + m[0].length))
        .replace(/[\s\u00a0]+(?=$|\u2069)/, "").replace(/(^|\u2068)[\s\u00a0]+/, "$1");
    return /[^\d.,\s\u00a0'\u2019\u2068\u2069-]/.test(out) ? out : text;
}
function hbMoneyShort(amount, fallbackFormat) {
    const n = Number(amount);
    if (!Number.isFinite(n)) { return ""; }
    const whole = Math.abs(n - Math.round(n)) < 0.0005;
    const pattern = hbMarketPattern();
    let text = pattern ? MoneyPattern.format(whole ? Object.assign({}, pattern, { decimals: 0 }) : pattern, whole ? Math.round(n) : n) : null;
    if (text === null) { text = shopFormatCurrency(whole ? Math.round(n) : n, fallbackFormat || "${{amount}}", whole, ""); }
    return hbBidiMoney(hbDropCurrencyCode(String(text).replace(/^\u2068|\u2069$/g, "")));
}
function shopFormatCurrency(
    amount,
    shop_currency_format = "${{amount}}",
    removeDecimalsIfZero = false,
    freeString = ""
) {
    const marketPattern = hbMarketPattern();
    if (marketPattern) {
        const rendered = MoneyPattern.format(
            marketPattern,
            (removeDecimalsIfZero && Math.floor(amount) === Number(amount)) ? Math.floor(amount) : amount
        );
        if (rendered !== null) {
            return (freeString !== "" && Number(amount) === 0) ? freeString : hbBidiMoney(rendered);
        }
    }
    hbReportUnreadableFormat();
    if (typeof shop_currency_format === "string") { shop_currency_format = hbMoneyText(shop_currency_format); }
    const amountInCents = PriceCalculator.toCents(amount);
    const formattedAmount = PriceCalculator.toDecimal(amountInCents);
    function formatWithSeparators(number, decimals, decPoint, thousandsSep) {
        const parts = number.toString().split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSep);
        return decimals > 0 ? parts.join(decPoint) : parts[0];
    }
    let formatted = "";
    formatted = String(formattedAmount);
    if (shop_currency_format.indexOf("{{amount}}") !== -1) {
        formatted = shop_currency_format.replace(
            "{{amount}}",
            removeDecimalsIfZero
                ? formatWithSeparators(Math.floor(formattedAmount), 0, ".", ",")
                : formatWithSeparators(formattedAmount, 2, ".", ",")
        );
    } else if (shop_currency_format.indexOf("{{amount_no_decimals}}") !== -1) {
        formatted = shop_currency_format.replace(
            "{{amount_no_decimals}}",
            formatWithSeparators(Math.floor(formattedAmount), 0, ".", ",")
        );
    } else if (shop_currency_format.indexOf("{{amount_with_comma_separator}}") !== -1) {
        formatted = shop_currency_format.replace(
            "{{amount_with_comma_separator}}",
            formatWithSeparators(
                removeDecimalsIfZero ? Math.floor(formattedAmount) : formattedAmount,
                2,
                ",",
                "."
            )
        );
    } else if (shop_currency_format.indexOf("{{amount_no_decimals_with_comma_separator}}") !== -1) {
        formatted = shop_currency_format.replace(
            "{{amount_no_decimals_with_comma_separator}}",
            formatWithSeparators(Math.floor(formattedAmount), 0, ",", ".")
        );
    } else if (shop_currency_format.indexOf("{{amount_with_apostrophe_separator}}") !== -1) {
        formatted = shop_currency_format.replace(
            "{{amount_with_apostrophe_separator}}",
            formatWithSeparators(
                removeDecimalsIfZero ? Math.floor(formattedAmount) : formattedAmount,
                2,
                ".",
                "'"
            )
        );
    } else if (shop_currency_format.indexOf("{{amount_no_decimals_with_space_separator}}") !== -1) {
        formatted = shop_currency_format.replace(
            "{{amount_no_decimals_with_space_separator}}",
            formatWithSeparators(Math.floor(formattedAmount), 0, ".", " ")
        );
    } else if (shop_currency_format.indexOf("{{amount_with_space_separator}}") !== -1) {
        formatted = shop_currency_format.replace(
            "{{amount_with_space_separator}}",
            formatWithSeparators(
                removeDecimalsIfZero ? Math.floor(formattedAmount) : formattedAmount,
                2,
                ",",
                " "
            )
        );
    } else if (shop_currency_format.indexOf("{{amount_with_period_and_space_separator}}") !== -1) {
        formatted = shop_currency_format.replace(
            "{{amount_with_period_and_space_separator}}",
            formatWithSeparators(
                removeDecimalsIfZero ? Math.floor(formattedAmount) : formattedAmount,
                2,
                ".",
                " "
            )
        );
    }
    if (freeString !== "" && Number(amount) === 0) {
        return freeString;
    }
    return hbBidiMoney(formatted);
}
function VD_freeUnitsSaving(unit_prices, free) {
    var n = Math.max(0, parseInt(free, 10) || 0);
    var sorted = unit_prices.map(function (p) { return Number(p) || 0; }).sort(function (a, b) { return a - b; });
    var saving = 0;
    for (var i = 0; i < Math.min(n, sorted.length); i++) { saving = PriceCalculator.addAmounts(saving, sorted[i]); }
    return Number(saving);
}
function VD_percentageSaving(units, percentage, roundTotal) {
    var saving = 0;
    if (HB_wholeOnly()) {
        return HB_wholeLines(units, function (price, qty) { return PriceCalculator.percentageLineSaving(price, qty, percentage, roundTotal); });
    }
    if (roundTotal && roundTotal !== 'floor') {
        var lines = {}, order = [];
        (units || []).forEach(function (u) {
            var price = Number(u && u.price) || 0;
            var key = HB_lineKey(u, price);
            if (!(key in lines)) { lines[key] = 0; order.push(key); }
            lines[key] = Number(PriceCalculator.addAmounts(lines[key], price));
        });
        order.forEach(function (key) {
            saving = Number(PriceCalculator.addAmounts(saving, PriceCalculator.calculatePercentageDiscount(lines[key], percentage)));
        });
        return saving;
    }
    (units || []).forEach(function (u) {
        saving = Number(PriceCalculator.addAmounts(saving, PriceCalculator.percentageLineSaving(Number(u && u.price) || 0, 1, percentage, roundTotal === 'floor' ? 'floor' : false)));
    });
    return saving;
}
function HB_wholeOnly(data) {
    var d = data || (typeof window !== 'undefined' ? window.HB_DATA : null);
    var cur = d && d.market && d.market.currency;
    if (!cur && typeof window !== 'undefined' && window.Shopify && window.Shopify.currency) { cur = window.Shopify.currency.active; }
    return PriceCalculator.currencyDecimals(cur) === 0;
}
function HB_wholeSaving(saving, data) {
    return HB_wholeOnly(data) ? PriceCalculator.toDecimal(Math.floor((PriceCalculator.toCents(saving) + 50) / 100) * 100) : saving;
}
function HB_lineKey(u, price) {
    if (u && u.line) { return 'l' + u.line; }
    return (u && u.id) ? 'v' + String(u.id).replace(/^gid:\/\/shopify\/ProductVariant\//, '') : 'p' + price;
}
function HB_unitLines(units) {
    var at = {}, lines = [];
    (units || []).forEach(function (u) {
        var price = Number(u && typeof u === 'object' ? u.price : u) || 0, key = HB_lineKey(u, price);
        if (!(key in at)) { at[key] = lines.length; lines.push({ price: price, qty: 0 }); }
        lines[at[key]].qty++;
    });
    return lines;
}
function HB_wholeLines(units, f, lines) {
    var sum = 0;
    (lines || HB_unitLines(units)).forEach(function (l) { sum = Number(PriceCalculator.addAmounts(sum, HB_wholeSaving(f(l.price, l.qty)))); });
    return sum;
}
function HB_wholeExtraEach(units, type, value, roundTotal, xe) {
    var cents = PriceCalculator.toCents, lines = HB_unitLines(units), n = (units || []).length - xe[0], xc = cents(Number(xe[1])), sum = 0;
    var extra = HB_pastTopExtras(lines.map(function (l) { return { unit: l.price, qty: l.qty }; }), n);
    var off = lines.map(function (l, i) { return Math.max(0, cents(l.price) - xc) * extra[i]; });
    if (type === 'percentage_discount') {
        lines.forEach(function (l, i) { off[i] += cents(PriceCalculator.percentageLineSaving(l.price, l.qty - extra[i], value, roundTotal === undefined ? HB_pctMode() : roundTotal)); });
    } else {
        var kept = 0;
        lines.forEach(function (l, i) { kept += cents(l.price) * (l.qty - extra[i]); });
        var pool = type === 'set_price' ? Math.max(0, kept - cents(Number(value) || 0)) : Math.min(kept, Math.max(0, cents(Number(value) || 0)));
        lines.map(function (_, i) { return i; }).sort(function (a, b) { return (lines[b].price - lines[a].price) || (lines[b].qty - lines[a].qty) || (a - b); }).forEach(function (i) {
            var take = Math.min(pool, Math.max(0, cents(lines[i].price) * lines[i].qty - off[i]));
            pool -= take; off[i] += take;
        });
    }
    off.forEach(function (o) { sum = Number(PriceCalculator.addAmounts(sum, HB_wholeSaving(PriceCalculator.toDecimal(o)))); });
    return sum;
}
function HB_packUnits(units) {
    return HB_wholeOnly() ? HB_unitLines(units).map(function (l) { return { unit: l.price, qty: l.qty }; }) : (units || []).map(function (u) { return { unit: Number(u && u.price) || 0, qty: 1 }; });
}
function HB_packsSaving(plan, data) {
    if (!HB_wholeOnly(data)) { return Number(PriceCalculator.toDecimal(plan.saving)); }
    var sum = 0;
    plan.lines.forEach(function (l) { sum = Number(PriceCalculator.addAmounts(sum, HB_wholeSaving(PriceCalculator.toDecimal(l.saving), data))); });
    return sum;
}
function HB_pctMode(data, offer) {
    var d = data || (typeof window !== 'undefined' ? window.HB_DATA : null);
    var o = offer || (d && d.offers && d.offers.vd && d.offers.vd[0]);
    if (!o) { return HB_roundsTotal(data) ? 'total' : false; }
    if (o.rounding === 'total') { return 'total'; }
    if (o.rounding !== 'floor') { return false; }
    var cur = d && d.market && d.market.currency;
    if (!cur && typeof window !== 'undefined' && window.Shopify && window.Shopify.currency) { cur = window.Shopify.currency.active; }
    return HB_PCT_NO_CENTS.indexOf(String(cur || '').toUpperCase()) >= 0 ? false : 'floor';
}
var HB_PCT_NO_CENTS = ['BIF', 'CLP', 'DJF', 'GNF', 'HUF', 'IDR', 'ISK', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'TWD', 'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF', 'KWD', 'BHD', 'OMR', 'JOD', 'TND'];
function HB_pctModeOf(id, data) {
    var d = data || (typeof window !== 'undefined' ? window.HB_DATA : null);
    var list = (d && d.offers && d.offers.vd) || [];
    for (var i = 0; i < list.length; i++) { if (list[i] && String(list[i].id) === String(id)) { return HB_pctMode(d, list[i]); } }
    return false;
}
function HB_roundsTotal(data) {
    var d = data || (typeof window !== 'undefined' ? window.HB_DATA : null);
    var o = d && d.offers && d.offers.vd && d.offers.vd[0];
    if (o) { return o.rounding === 'total'; }
    var v1 = typeof window !== 'undefined' ? window.HappyBundleOffers : null;
    var j = v1 && v1.volume_discounts && v1.volume_discounts.dataJson;
    return !!(j && j.rounding === 'total');
}
function VD_setPriceSaving(unit_prices, tierQty, value) {
    var prices = (unit_prices || []).map(function (p) { return Number(p) || 0; });
    var without = 0;
    prices.forEach(function (p) { without = Number(PriceCalculator.addAmounts(without, p)); });
    var n = parseInt(tierQty, 10);
    var extras = n > 0 && prices.length > n ? VD_freeUnitsSaving(prices, prices.length - n) : 0;
    return Math.max(0, Number(PriceCalculator.subtractAmounts(PriceCalculator.subtractAmounts(without, extras), Number(value) || 0)));
}
function HB_pastTopQty(offer) {
    if (!offer || offer.pastTop !== true || !Array.isArray(offer.tiers)) { return 0; }
    var top = 0;
    offer.tiers.forEach(function (t) { top = Math.max(top, Math.max(1, parseInt(t && t.requiredItems, 10) || 1)); });
    return top;
}
function HB_pastTopExtras(lines, n) {
    var out = (lines || []).map(function () { return 0; });
    var order = out.map(function (_, i) { return i; }).sort(function (a, b) { return ((Number(lines[a].unit) || 0) - (Number(lines[b].unit) || 0)) || (a - b); });
    var left = Math.max(0, parseInt(n, 10) || 0);
    order.forEach(function (i) { var take = Math.min(left, Math.max(0, parseInt(lines[i].qty, 10) || 0)); out[i] = take; left -= take; });
    return out;
}
var HB_XE_TYPES = ['set_price', 'fixed_discount', 'percentage_discount'];
function HB_extraEach(offer, data) {
    if (!offer || offer.repeat === true || offer.perItem || !Array.isArray(offer.tiers) || !offer.tiers.length) { return null; }
    var v = Number(offer.extraEach);
    if (!(v > 0)) { return null; }
    var top = 0;
    offer.tiers.forEach(function (t) { top = Math.max(top, Math.max(1, parseInt(t && t.requiredItems, 10) || 1)); });
    var local = typeof HB_localAmount === 'function' ? HB_localAmount(v, data) : v;
    var lv = Number(local);
    if (!(lv >= 0)) { lv = v; }
    if (PriceCalculator.toCents(lv) < 1) { lv = 0.01; }
    return [top, lv];
}
function HB_extraEachSplit(units, n) {
    var prices = (units || []).map(function (u) { return Number(u && typeof u === 'object' ? u.price : u) || 0; });
    var order = prices.map(function (_, i) { return i; }).sort(function (a, b) { return (prices[a] - prices[b]) || (a - b); });
    var take = {}, k = Math.max(0, parseInt(n, 10) || 0);
    order.slice(0, k).forEach(function (i) { take[i] = true; });
    var out = { extras: [], kept: [] };
    (units || []).forEach(function (u, i) { (take[i] ? out.extras : out.kept).push(u); });
    return out;
}
function VD_afterFirstSaving(units, pct, mode) {
    var prices = (units || []).map(function (u) { return Number(u && typeof u === 'object' ? u.price : u) || 0; });
    if (prices.length < 2) { return 0; }
    var top = 0;
    prices.forEach(function (p, i) { if (p > prices[top]) { top = i; } });
    var saving = 0;
    if (HB_wholeOnly()) {
        var lines = HB_unitLines(units), full = lines[0];
        lines.forEach(function (l) { if (l.price > full.price || (l.price === full.price && l.qty > full.qty)) { full = l; } });
        full.qty--;
        return HB_wholeLines(null, function (price, qty) { return PriceCalculator.percentageLineSaving(price, qty, pct, mode === 'floor' ? 'floor' : false); }, lines);
    }
    prices.forEach(function (p, i) {
        if (i !== top) { saving = Number(PriceCalculator.addAmounts(saving, PriceCalculator.percentageLineSaving(p, 1, pct, mode === 'floor' ? 'floor' : false))); }
    });
    return saving;
}
function VD_afterFirstWithCart(af, units, tierPrice, inCart) {
    var cart = (inCart || []).map(function (p) { return Number(p && typeof p === 'object' ? p.price : p) || 0; });
    if (!af || !Array.isArray(af.t) || !cart.length || !(units || []).length) { return tierPrice; }
    var at = function (m) {
        var best = null;
        af.t.forEach(function (t) { if (t[0] <= m && (!best || t[0] > best[0])) { best = t; } });
        return best;
    };
    var groupSaving = function (prices) {
        var t = at(prices.length);
        if (!t || t[1] === 'no_discount') { return 0; }
        if (t[1] !== 'percent_after_first') { return null; }
        return VD_afterFirstSaving(prices, t[2], HB_pctModeOf(af.o));
    };
    var before = groupSaving(cart);
    var after = groupSaving(cart.concat(units.map(function (u) { return Number(u && u.price) || 0; })));
    if (before === null || after === null) { return tierPrice; }
    var saving = Math.max(0, PriceCalculator.toCents(after) - PriceCalculator.toCents(before)) / 100;
    var withD = Number(PriceCalculator.subtractAmounts(tierPrice.without, saving));
    return { without: tierPrice.without, with: withD, saving: Number(PriceCalculator.toDecimal(PriceCalculator.toCents(saving))) };
}
var VD_CART_TYPES = ['no_discount', 'percentage_discount', 'fixed_discount', 'set_price', 'free_units', 'percent_after_first'];
function VD_groupTier(af, n, gifts) {
    var q = 0;
    (af.t || []).forEach(function (t) { var c = Math.max(1, parseInt(t && t[0], 10) || 1); if (c <= n && c > q) { q = c; } });
    if (!q) { return null; }
    var chosen = -1, most = 0, plain = -1, first = -1;
    (af.t || []).forEach(function (t, i) {
        if (Math.max(1, parseInt(t && t[0], 10) || 1) !== q) { return; }
        if (first < 0) { first = i; }
        var g = Array.isArray(t[3]) ? t[3] : [];
        if (!g.length) { if (plain < 0) { plain = i; } return; }
        var k = g.filter(function (pid) { return Array.isArray(pid) ? pid.some(function (c) { return (gifts || []).indexOf(String(c)) !== -1; }) : (gifts || []).indexOf(String(pid)) !== -1; }).length;
        if (k > 0 && k > most) { chosen = i; most = k; }
    });
    var at = chosen >= 0 ? chosen : (plain >= 0 ? plain : first);
    var t = af.t[at];
    return { i: at, q: q, type: String((t && t[1]) || 'no_discount'), value: Number(t && t[2]) || 0 };
}
function HB_tierGiftPids(t) {
    var pid = function (g) { return String(g.pid); }, ok = function (g) { return g && g.pid; };
    var out = (t && Array.isArray(t.gifts) ? t.gifts : [t && t.gift]).filter(ok).map(pid);
    var c = t && t.giftChoice && Array.isArray(t.giftChoice.items) ? t.giftChoice.items.filter(ok).map(pid) : [];
    if (c.length) { out.push(c); }
    return out;
}
function HB_tiersFor(tiers, gifts) {
    var list = (tiers || []).filter(Boolean);
    var rows = list.map(function (t) { return [Math.max(1, parseInt(t.requiredItems, 10) || 1), t.discountType, t.discountValue, HB_tierGiftPids(t)]; });
    return list.filter(function (t, i) { return VD_groupTier({ t: rows }, rows[i][0], gifts).i === i; });
}
function HB_packTiersOf(tiers, reached) {
    var n = function (t) { return Math.max(1, parseInt(t && t.requiredItems, 10) || 1); };
    var same = function (t) { return t && t.discountType === reached.discountType && Number(t.discountValue) === Number(reached.discountValue); };
    return (tiers || []).filter(function (t) { return n(t) !== n(reached) || same(t); });
}
function VD_groupPayCents(af, units, pastTop, roundEnd, gifts, mode) {
    var n = (units || []).length;
    var without = 0;
    (units || []).forEach(function (u) { without = Number(PriceCalculator.addAmounts(without, Number(u && u.price) || 0)); });
    var best = VD_groupTier(af, n, gifts);
    if (!best) { return PriceCalculator.toCents(without); }
    if (VD_CART_TYPES.indexOf(best.type) === -1) { return null; }
    if (af.rp && best.type !== 'percentage_discount' && best.type !== 'percent_after_first') {
        var packTiers = [];
        af.t.forEach(function (r, ti) {
            if (String(r[1] || 'no_discount') !== best.type) { return; }
            if (ti !== best.i && Math.max(1, parseInt(r[0], 10) || 1) === best.q) { return; }
            packTiers.push({ ti: ti, q: Math.max(1, parseInt(r[0], 10) || 1), type: best.type, value: Number(r[2]) || 0 });
        });
        var plan = HB_packPlan(HB_packUnits(units), packTiers);
        if (plan) { return PriceCalculator.toCents(without) - PriceCalculator.toCents(HB_packsSaving(plan)); }
    }
    return PriceCalculator.toCents(VD_tierPrice(units, best.type, best.value, mode, best.q, pastTop, roundEnd, Array.isArray(af.xe) ? af.xe : null).with);
}
function VD_quoteWithCart(af, units, tierPrice, inCart, pastTop, roundEnd, row, sends) {
    var unit = function (u) { return (u && typeof u === 'object') ? { id: String(u.id || ''), price: Number(u.price) || 0, line: u.line || '' } : { id: '', price: Number(u) || 0 }; };
    var cart = (inCart || []).map(unit);
    if (!af || !Array.isArray(af.t) || !(units || []).length || !tierPrice) { return tierPrice; }
    var list = PriceCalculator.toCents(tierPrice.without);
    var priced = function (pay) { return { without: tierPrice.without, with: Number(PriceCalculator.toDecimal(pay)), saving: Number(PriceCalculator.toDecimal(Math.max(0, list - pay))) }; };
    var rowT = af.t[parseInt(row, 10)];
    var own = Array.isArray(sends) && sends.length ? sends : (rowT && Array.isArray(rowT[3]) ? [].concat.apply([], rowT[3]).map(String) : []);
    var counts = af.t.map(function (r) { return Math.max(1, parseInt(r && r[0], 10) || 1); });
    var twin = counts.some(function (q, i) { return counts.indexOf(q) !== i; });
    var full = tierPrice;
    if (twin) {
        var alone = VD_groupPayCents(af, units.map(unit), pastTop, roundEnd, own);
        if (alone !== null && alone !== PriceCalculator.toCents(tierPrice.with)) { full = priced(alone); }
    }
    if (!cart.length) { return full; }
    var held = Array.isArray(inCart && inCart.gifts) ? inCart.gifts.map(String) : [];
    var before = VD_groupPayCents(af, cart, pastTop, roundEnd, held);
    var after = VD_groupPayCents(af, cart.concat(units.map(unit)), pastTop, roundEnd, held.concat(own));
    if (before === null || after === null) { return full; }
    var pay = after - before;
    if (pay <= PriceCalculator.toCents(full.with)) { return full; }
    if ((!af.rp || pastTop) && !Array.isArray(af.xe)) {
        var free = {};
        Object.keys(af).forEach(function (k) { free[k] = af[k]; });
        free.rp = 1;
        var b2 = VD_groupPayCents(free, cart, 0, roundEnd, held);
        var a2 = VD_groupPayCents(free, cart.concat(units.map(unit)), 0, roundEnd, held.concat(own));
        if (b2 !== null && a2 !== null && a2 - b2 <= PriceCalculator.toCents(full.with)) {
            return { without: full.without, with: full.with, saving: full.saving, limit: true, real: priced(pay) };
        }
    }
    return priced(pay);
}
function HB_plainOwn(doc) {
    var w = typeof window !== 'undefined' ? window : {};
    if (w.__HB_PLAIN_OWN) { return w.__HB_PLAIN_OWN; }
    var own = {};
    try {
        var el = (doc || (typeof document !== 'undefined' ? document : null));
        el = el && el.getElementById ? el.getElementById('hb-plain-own') : null;
        if (el) { own = JSON.parse(el.textContent || '{}') || {}; if (typeof own === 'string') { own = JSON.parse('{' + own + '}') || {}; } }
    } catch (e) { own = {}; }
    w.__HB_PLAIN_OWN = own;
    return own;
}
function HB_pageOwner(own, pid, vid) {
    var l = own && own['p' + String(pid)];
    if (!Array.isArray(l)) { return ''; }
    for (var i = 0; i < l.length; i++) {
        var e = l[i];
        if (!Array.isArray(e)) { continue; }
        var vv = Array.isArray(e[1]) ? e[1].map(String) : [];
        if (!vv.length || vv.indexOf(String(vid)) !== -1) { return String(e[0] || ''); }
    }
    return '';
}
function HB_vdCartUnits(cart, af, own) {
    var out = [];
    out.gifts = [];
    out.lines = [];
    var autoOff = af.a === 0 || (typeof window !== 'undefined' && window.HB_BOOT && window.HB_BOOT.vdAuto === false);
    ((cart && cart.items) || []).forEach(function (it) {
        var props = (it && it.properties) || {};
        var claim = String(props.__happybundle_id || '');
        if (claim === String(af.o) + '#gift') {
            if ((parseInt(it.quantity, 10) || 0) > 0 && out.gifts.indexOf(String(it.product_id)) === -1) { out.gifts.push(String(it.product_id)); }
            return;
        }
        if (/#gift$/.test(claim) || props.__happybundle_fixed_bundle !== undefined) { return; }
        if (af.pe && String(it.product_id) !== String(af.p)) { return; }
        if (!claim && (autoOff || af.u === 0)) { return; }
        if (!claim && String(it.product_id) !== String(af.p)) {
            own = own || HB_plainOwn();
            if (String(own[String(it.variant_id)] || '') !== String(af.o)) { return; }
        } else if (claim ? claim !== String(af.o) : HB_pageOwner(own || HB_plainOwn(), af.p, it.variant_id) !== String(af.o)) { return; }
        if (Array.isArray(af.v) && af.v.length && String(it.product_id) === String(af.p) && af.v.indexOf(Number(it.variant_id)) === -1) { return; }
        var q = Math.max(0, parseInt(it.quantity, 10) || 0);
        var price = Number(it.original_price !== undefined && it.original_price !== null ? it.original_price : it.price) / 100;
        var vid = String(it.variant_id || it.id || '');
        var line = typeof HB_cartLine === 'function' ? HB_cartLine(it) : null;
        if (line) { out.lines.push(line); }
        for (var i = 0; i < q; i++) { out.push({ id: vid, price: price, line: line ? line.key : '', pid: String(it.product_id) }); }
    });
    return out;
}
function HB_addPay(af, units, inCart, alone, o) {
    if (!inCart || !inCart.length || !units.length) { return alone; }
    var pids = {}, most = alone, held = (inCart.gifts || []).map(String);
    inCart.concat(units).forEach(function (u) { pids[u.id] = u.pid; });
    var pay = function (list, gifts) {
        var extra = 0, best = {};
        if (o.once) {
            list.forEach(function (u) { var k = pids[u.id]; if (!best[k] || u.price > best[k].price) { best[k] = u; } });
            list = list.filter(function (u) { if (best[pids[u.id]] === u) { return true; } extra += PriceCalculator.toCents(u.price); return false; });
        }
        var c = VD_groupPayCents(af, list, o.pastTop, o.roundEnd, gifts, o.mode);
        return c === null ? null : c + extra;
    };
    var before = pay(inCart.slice(), held);
    var ask = function (us) {
        var after = pay(inCart.concat(us), o.after || held.concat(o.gifts || []));
        if (before !== null && after !== null) { most = Math.max(most, after - before); }
        return { without: 0, with: 0, saving: 0 };
    };
    if (!o.plain && typeof VD_quoteOnLines === 'function') { VD_quoteOnLines(units, inCart, af.o, o.gifts, ask); } else { ask(units); }
    return most;
}
function HB_trueSaving(alone, real, isMoney, n, data) {
    if (real >= alone) { return alone; }
    if (isMoney) { return Math.max(0, real); }
    return real > 0 && alone - real <= n * (HB_wholeOnly(data) ? 100 : 1) ? alone : 0;
}
function HB_vdAf(offer, pid, data, local) {
    var only = offer.scope && offer.scope.variants && offer.scope.variants[pid];
    return { o: String(offer.id), p: String(pid || ''), rp: offer.repeat === true ? 1 : 0, a: data.cfg && data.cfg.vdAutoApply === false ? 0 : undefined,
        u: offer.abPlain === false ? 0 : undefined, pe: offer.eachProduct === true ? 1 : undefined, v: Array.isArray(only) && only.length ? only.map(Number) : undefined,
        t: (offer.tiers || []).map(function (t) {
            var type = t.discountType || 'no_discount', g = HB_tierGiftPids(t);
            var row = [Math.max(1, parseInt(t.requiredItems, 10) || 1), type, Number(type === 'fixed_discount' || type === 'set_price' ? local(t.discountValue) : t.discountValue) || 0];
            return g.length ? row.concat([g]) : row;
        }) };
}
function HB_roundPay(payCents, listCents, end) {
    var e = parseInt(end, 10);
    if (end === null || end === undefined || !(e >= 0 && e <= 99) || !(listCents > 0)) { return payCents; }
    var r = Math.max(0, Math.ceil(payCents / 100) * 100 - (100 - e));
    return r > listCents ? listCents : r;
}
function HB_roundEnding(offer, data) {
    var e = offer && offer.round;
    if (typeof e !== 'number' || !(e >= 0 && e <= 99) || Math.floor(e) !== e) { return null; }
    var d = data || (typeof window !== 'undefined' && window.HB_DATA) || {};
    var shop = (d.cfg && d.cfg.shop_currency) || d.shop_currency, active = d.market && d.market.currency;
    if (shop && active && shop !== active) {
        var rate = (typeof window !== 'undefined' && window.Shopify && window.Shopify.currency) ? Number(window.Shopify.currency.rate) : NaN;
        if (rate !== 1) { return null; }
    }
    return e;
}
function HB_roundTierPrice(p, end) {
    if (end === null || end === undefined || !p) { return p; }
    var list = PriceCalculator.toCents(p.without), pay = HB_roundPay(PriceCalculator.toCents(p.with), list, end);
    return { without: p.without, with: Number(PriceCalculator.toDecimal(pay)), saving: Number(PriceCalculator.toDecimal(list - pay)) };
}
function VD_tierPrice(units, type, value, roundTotal, tierQty, pastTop, roundEnd, extraEach) {
    var xe = Array.isArray(extraEach) && HB_XE_TYPES.indexOf(type) !== -1 && (parseInt(tierQty, 10) || 0) === extraEach[0]
        && (units || []).length > extraEach[0] && Number(extraEach[1]) > 0 ? extraEach : null;
    if (roundEnd !== null && roundEnd !== undefined) {
        var plain = VD_tierPrice(units, type, value, roundTotal, tierQty, pastTop, null, xe);
        if (type !== 'percentage_discount' && type !== 'no_discount' && !(PriceCalculator.toCents(plain.saving) > 0)) { return plain; }
        return HB_roundTierPrice(plain, roundEnd);
    }
    var without = 0;
    (units || []).forEach(function (u) { without = Number(PriceCalculator.addAmounts(without, Number(u && u.price) || 0)); });
    var saving = 0;
    if (xe && HB_wholeOnly()) {
        saving = HB_wholeExtraEach(units, type, value, roundTotal, xe);
    } else if (xe) {
        var split = HB_extraEachSplit(units, units.length - xe[0]);
        var xc = PriceCalculator.toCents(Number(xe[1]));
        var xsC = 0;
        split.extras.forEach(function (u) { xsC += Math.max(0, PriceCalculator.toCents(Number(u && u.price) || 0) - xc); });
        var kept = VD_tierPrice(split.kept, type, value, roundTotal, xe[0], 0);
        var extrasFull = 0;
        split.extras.forEach(function (u) { extrasFull = Number(PriceCalculator.addAmounts(extrasFull, Number(u && u.price) || 0)); });
        var withX = Number(PriceCalculator.addAmounts(kept.with, PriceCalculator.subtractAmounts(extrasFull, PriceCalculator.toDecimal(xsC))));
        return { without: without, with: withX, saving: Number(PriceCalculator.toDecimal(PriceCalculator.toCents(without) - PriceCalculator.toCents(withX))) };
    } else if (type === 'percentage_discount') {
        var held = units || [];
        if (pastTop > 0 && held.length > pastTop) {
            var lines = [], at = {};
            held.forEach(function (u) {
                var price = Number(u && u.price) || 0, key = HB_lineKey(u, price);
                if (!(key in at)) { at[key] = lines.length; lines.push({ unit: price, qty: 0 }); }
                lines[at[key]].qty++;
            });
            var extra = HB_pastTopExtras(lines, held.length - pastTop);
            held = held.filter(function (u) {
                var i = at[HB_lineKey(u, Number(u && u.price) || 0)];
                if (extra[i] > 0) { extra[i]--; return false; }
                return true;
            });
        }
        saving = VD_percentageSaving(held, value, roundTotal === undefined ? HB_pctMode() : roundTotal);
    } else if (type === 'fixed_discount') {
        saving = Math.min(without, Math.max(0, Number(value) || 0));
    } else if (type === 'set_price') {
        saving = VD_setPriceSaving((units || []).map(function (u) { return u && u.price; }), tierQty, value);
    } else if (type === 'free_units') {
        saving = VD_freeUnitsSaving((units || []).map(function (u) { return u && u.price; }), value);
    } else if (type === 'percent_after_first') {
        saving = VD_afterFirstSaving(units, value, roundTotal === undefined ? HB_pctMode() : roundTotal);
    } else if (type === 'price_each') {
        var eachCents = PriceCalculator.toCents(Number(value) || 0);
        saving = HB_wholeLines(units, function (price, qty) { return PriceCalculator.toDecimal(Math.max(0, PriceCalculator.toCents(price) - eachCents) * qty); });
    }
    saving = Number(HB_wholeSaving(saving));
    var withD = Number(PriceCalculator.subtractAmounts(without, saving));
    return { without: without, with: withD, saving: Number(PriceCalculator.toDecimal(PriceCalculator.toCents(saving))) };
}
var HB_PACK_MAX = 400;
function HB_packPlan(lines, tiers) {
    var qty = [], c = [], n = 0, order = [], i, j, k;
    (lines || []).forEach(function (l, li) {
        qty.push(Math.max(0, parseInt(l && l.qty, 10) || 0));
        c.push(PriceCalculator.toCents(Number(l && l.unit) || 0));
        n += qty[li];
        order.push(li);
    });
    var P = [];
    (tiers || []).forEach(function (t, ti) {
        var q = parseInt(t && t.q, 10) || 0, type = t && t.type, v;
        if (q < 1) { return; }
        if (type === 'set_price') { v = PriceCalculator.toCents(Number(t.value) || 0); if (v < 0) { return; } P.push({ ti: t.ti !== undefined ? t.ti : ti, q: q, k: 0, v: v }); }
        else if (type === 'fixed_discount') { v = PriceCalculator.toCents(Number(t.value) || 0); if (v <= 0) { return; } P.push({ ti: t.ti !== undefined ? t.ti : ti, q: q, k: 1, v: v }); }
        else if (type === 'free_units') { v = Math.min(q, Math.floor(Number(t.value) || 0)); if (v <= 0) { return; } P.push({ ti: t.ti !== undefined ? t.ti : ti, q: q, k: 2, v: v }); }
    });
    if (!P.length || n < 1 || n > HB_PACK_MAX) { return null; }
    var before = function (a, b) { return c[a] > c[b] || (c[a] === c[b] && (qty[a] > qty[b] || (qty[a] === qty[b] && a < b))); };
    for (i = 1; i < order.length; i++) { for (j = i; j > 0 && before(order[j], order[j - 1]); j--) { var sw = order[j]; order[j] = order[j - 1]; order[j - 1] = sw; } }
    var u = [], owner = [];
    order.forEach(function (li) { for (var x = 0; x < qty[li]; x++) { u.push(c[li]); owner.push(li); } });
    var INF = Number.MAX_SAFE_INTEGER;
    var S = [0], Sc = [-1], F = [0], Fc = [-1], R = [0], Rc = [-1];
    for (k = 1; k <= n; k++) {
        S.push(INF); Sc.push(-1); F.push(-1); Fc.push(-1); R.push(-1); Rc.push(-1);
        for (i = 0; i < P.length; i++) {
            var p = P[i], from = k - p.q;
            if (from < 0) { continue; }
            if (p.k === 0) { if (S[from] !== INF && S[from] + p.v < S[k]) { S[k] = S[from] + p.v; Sc[k] = i; } }
            else if (p.k === 1) { if (F[from] >= 0 && F[from] + p.v > F[k]) { F[k] = F[from] + p.v; Fc[k] = i; } }
            else if (R[from] >= 0 && R[from] + p.v > R[k]) { R[k] = R[from] + p.v; Rc[k] = i; }
        }
    }
    var D = [0], C = [0];
    for (k = 0; k < n; k++) { D.push(D[k] + u[k]); C.push(C[k] + u[n - 1 - k]); }
    var E = [], Em = [], Eq = [];
    for (k = 0; k <= n; k++) { E.push(-1); Em.push(0); Eq.push(0); }
    for (var m = 0; m <= n; m++) {
        if (F[m] < 0) { continue; }
        for (var q = 0; m + q <= n; q++) {
            if (R[q] < 0) { continue; }
            var val = F[m] + C[R[q]];
            if (val > E[m + q]) { E[m + q] = val; Em[m + q] = m; Eq[m + q] = q; }
        }
    }
    var H = [E[0]], Hr = [0];
    for (k = 1; k <= n; k++) { if (E[k] > H[k - 1]) { H.push(E[k]); Hr.push(k); } else { H.push(H[k - 1]); Hr.push(Hr[k - 1]); } }
    var best = 0, bk = 0, br = 0;
    for (k = 0; k <= n; k++) {
        if (S[k] === INF) { continue; }
        var obj = D[k] - S[k] + H[n - k];
        if (obj > best) { best = obj; bk = k; br = Hr[n - k]; }
    }
    var out = { saving: 0, lines: (lines || []).map(function () { return { saving: 0, packs: [] }; }), packs: [], single: null };
    if (best <= 0) { return out; }
    var count = P.map(function () { return 0; });
    var walk = function (at, choice) { while (at > 0) { var ix = choice[at]; count[ix]++; at -= P[ix].q; } };
    walk(bk, Sc); walk(Em[br], Fc); walk(Eq[br], Rc);
    var kindPacks = function (kind) {
        var ids = [];
        P.forEach(function (p, ix) { if (p.k === kind) { ids.push(ix); } });
        for (var a = 1; a < ids.length; a++) { for (var b = a; b > 0 && P[ids[b]].q > P[ids[b - 1]].q; b--) { var t2 = ids[b]; ids[b] = ids[b - 1]; ids[b - 1] = t2; } }
        var list = [];
        ids.forEach(function (ix) { for (var r = 0; r < count[ix]; r++) { list.push(ix); } });
        return list;
    };
    var save = u.map(function () { return 0; });
    var packsAt = [];
    var spread = function (start, q, amount) {
        HB_packSpread(u.slice(start, start + q), amount).forEach(function (v, j) { save[start + j] += v; });
    };
    var used = kindPacks(0).concat(kindPacks(1)), free = kindPacks(2);
    if (used.length + free.length === 1) { out.single = P[used.length ? used[0] : free[0]].ti; }
    var pos = 0;
    used.forEach(function (ix) {
        var p = P[ix], sum = D[pos + p.q] - D[pos];
        spread(pos, p.q, p.k === 0 ? Math.max(0, sum - p.v) : Math.min(p.v, sum));
        packsAt.push([pos, p.q]);
        pos += p.q;
    });
    var freeUnits = 0, fpos = n;
    free.forEach(function (ix) { fpos -= P[ix].q; freeUnits += P[ix].v; });
    free.forEach(function (ix) { packsAt.push([fpos, P[ix].q]); fpos += P[ix].q; });
    for (k = n - freeUnits; k < n; k++) { save[k] = u[k]; }
    var tally = function (list, q) {
        for (var z = 0; z < list.length; z++) { if (list[z][0] === q) { list[z][1]++; return; } }
        list.push([q, 1]);
    };
    var byQ = function (a, b) { return b[0] - a[0]; };
    packsAt.forEach(function (pk) {
        tally(out.packs, pk[1]);
        var seen = {};
        for (var x = pk[0]; x < pk[0] + pk[1]; x++) {
            if (!seen[owner[x]]) { seen[owner[x]] = 1; tally(out.lines[owner[x]].packs, pk[1]); }
        }
    });
    for (k = 0; k < n; k++) { out.lines[owner[k]].saving += save[k]; out.saving += save[k]; }
    out.packs.sort(byQ);
    out.lines.forEach(function (l) { l.packs.sort(byQ); });
    return out;
}
function HB_packSpread(units, amount) {
    var out = units.map(function () { return 0; });
    var q = units.length;
    if (!q || amount <= 0) { return out; }
    var base = Math.floor(amount / q), rem = amount - base * q, left = amount, x, take;
    for (x = 0; x < q; x++) { take = Math.min(units[x], base + (x < rem ? 1 : 0)); out[x] = take; left -= take; }
    for (x = 0; x < q && left > 0; x++) { take = Math.min(left, units[x] - out[x]); out[x] += take; left -= take; }
    return out;
}
function HB_packsApply(on, tiers, total) {
    if (!on) { return false; }
    var reached = null, any = false;
    (tiers || []).forEach(function (t) {
        var r = Math.max(1, parseInt(t.requiredItems, 10) || 1);
        if (total >= r && (!reached || r > reached.r)) { reached = { r: r, type: t.discountType }; }
        if (t.discountType === 'set_price' || t.discountType === 'fixed_discount' || t.discountType === 'free_units') { any = true; }
    });
    return any && !!reached && reached.type !== 'percentage_discount' && reached.type !== 'percent_after_first';
}
function HB_packsPrice(block, units, tierPrice) {
    var raw = block && block.getAttribute ? block.getAttribute("data-hb-packs") : null;
    if (!raw) { return tierPrice; }
    var tiers;
    try { tiers = JSON.parse(raw).map(function (r) { return { requiredItems: r[0], discountType: r[1], discountValue: r[2] }; }); } catch (e) { return tierPrice; }
    if (!HB_packsApply(true, tiers, (units || []).length)) { return tierPrice; }
    var plan = HB_packPlan(HB_packUnits(units), HB_packTiers(tiers, null, (units || []).length));
    if (!plan) { return tierPrice; }
    var saving = HB_packsSaving(plan);
    return { without: tierPrice.without, with: Number(PriceCalculator.subtractAmounts(tierPrice.without, saving)), saving: saving, packs: plan.packs };
}
function HB_packTiers(tiers, local, total) {
    var reached = null;
    (tiers || []).forEach(function (t) {
        var r = Math.max(1, parseInt(t.requiredItems, 10) || 1);
        if (total >= r && (!reached || r > reached.r)) { reached = { r: r, type: t.discountType || 'no_discount' }; }
    });
    return (tiers || []).map(function (t, ti) { return { t: t, ti: ti }; }).filter(function (x) { return reached && (x.t.discountType || 'no_discount') === reached.type; }).map(function (x) {
        var t = x.t;
        var type = t.discountType || 'no_discount';
        var money = type === 'set_price' || type === 'fixed_discount';
        return { ti: x.ti, q: Math.max(1, parseInt(t.requiredItems, 10) || 1), type: type, value: money && local ? local(t.discountValue) : Number(t.discountValue) || 0 };
    });
}
function HB_packLabel(packs, template, nameOf) {
    var tpl = template || 'Pack of {count}';
    return (packs || []).map(function (p) {
        var own = typeof nameOf === 'function' ? nameOf(p[0]) : '';
        var one = own ? String(own) : tpl.split('{count}').join(String(p[0]));
        return p[1] > 1 ? p[1] + ' × ' + one : one;
    }).join(' + ');
}
function VD_buyMoreTier(up, qty) {
    var best = null;
    (Array.isArray(up) ? up : []).forEach(function (r) {
        var n = parseInt(r && r[0], 10) || 0;
        if (n > 0 && n <= qty && (!best || n > best[0])) { best = [n, String(r[1] || 'no_discount'), Number(r[2]) || 0, parseInt(r && r[3], 10)]; }
    });
    return best;
}
function HB_vdRaiseToTier(quantityAmount, upTier, qty) {
    var block = quantityAmount && quantityAmount.closest ? quantityAmount.closest(".moose-vd__option-block") : null;
    if (!block || !upTier || !isFinite(upTier[3]) || !block.parentElement) { return false; }
    var target = block.parentElement.querySelector('.moose-vd__option-block[data-hb-tier="' + upTier[3] + '"]');
    var radio = target ? target.querySelector('input[name="moose-vd__radio_button"]') : null;
    if (!target || target === block || !radio || radio.disabled || target.classList.contains("moose-vd__option-block--sold-out")) { return false; }
    var unitSel = ".moose-vd__item-container,.moose-vd__variant-block";
    var picks = Array.prototype.map.call(block.querySelectorAll(unitSel), function (unit) {
        return {
            selects: Array.prototype.map.call(unit.querySelectorAll("select"), function (s) { return s.value; }),
            radios: Array.prototype.map.call(unit.querySelectorAll('input[type="radio"]:checked'), function (r) { return r.value; }),
        };
    });
    var min = parseInt(quantityAmount.getAttribute("data-min"), 10) || 1;
    quantityAmount.textContent = String(min);
    quantityAmount.setAttribute("data-value", String(min));
    if (typeof manageVDOptionBlocks === "function") { manageVDOptionBlocks(quantityAmount, min); }
    if (!radio.checked) { radio.checked = true; radio.dispatchEvent(new Event("change", { bubbles: true })); }
    var own = target.querySelector(".moose-vd__product-quantity");
    var ownMin = own ? (parseInt(own.getAttribute("data-min"), 10) || 0) : 0;
    if (own && qty > ownMin) {
        own.textContent = String(qty);
        own.setAttribute("data-value", String(qty));
        if (typeof manageVDOptionBlocks === "function") { manageVDOptionBlocks(own, qty); }
    }
    Array.prototype.forEach.call(target.querySelectorAll(unitSel), function (unit, i) {
        var p = picks[i];
        if (!p) { return; }
        Array.prototype.forEach.call(unit.querySelectorAll("select"), function (s, j) {
            if (p.selects[j] !== undefined && s.value !== p.selects[j] && Array.prototype.some.call(s.options, function (o) { return o.value === p.selects[j] && !o.disabled; })) {
                s.value = p.selects[j];
                s.dispatchEvent(new Event("change", { bubbles: true }));
            }
        });
        p.radios.forEach(function (v) {
            var r = Array.prototype.filter.call(unit.querySelectorAll('input[type="radio"]'), function (x) { return x.value === v && !x.disabled; })[0];
            if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
        });
    });
    if (typeof VD_recalculateAllPrices === "function") { VD_recalculateAllPrices(); }
    return true;
}
function VD_noFigure(block) {
    block.querySelectorAll('.moose-vd__price-with-discount, .moose-vd__price-no-discount, .moose-vd__price-without-discount').forEach(function (el) { HB_moneySet(el, ''); el.removeAttribute('data-hb-amount'); });
    if (typeof HB_vdNoSaving === 'function') { HB_vdNoSaving(block, true); }
    block.removeAttribute('data-hb-saving');
    block.removeAttribute('data-hb-renew');
}
function HB_byLine() { return HB_wholeOnly() || HB_pctMode() === 'total'; }
function VD_blockQuote(optionBlock) {
    var total_price = 0.00;
    var discount_type = "";
    var discount_value = "";
    var currency_format = "";
    var unit_prices = [];
    var unit_ids = [];
    var tier_qty = 0;
    var vdProductInputs = optionBlock.querySelectorAll(".moose-vd_product_input");
    if (vdProductInputs.length > 0) {
        vdProductInputs.forEach((vdProductInput) => {
            discount_type = vdProductInput.dataset.discountType;
            discount_value = parseFloat(vdProductInput.dataset.discountValue);
            currency_format = vdProductInput.dataset.currencyFormat;
            const price = parseFloat(vdProductInput.dataset.price);
            total_price = PriceCalculator.addAmounts(total_price, price);
            unit_prices.push(price);
            unit_ids.push(vdProductInput.value || '');
        });
        const showVariants = optionBlock.getAttribute("data-show-variants");
        const shouldApplyMultiplier = (showVariants !== "1") || (vdProductInputs.length === 1);
        if (shouldApplyMultiplier) {
            var quantity = "1";
            const VD_quantitySelector = optionBlock.querySelector(".moose-vd__quantity-selector");
            if (!VD_quantitySelector && vdProductInputs.length === 1 && parseInt(vdProductInputs[0].dataset.quantity, 10) > 1) {
                quantity = String(parseInt(vdProductInputs[0].dataset.quantity, 10));
                total_price = PriceCalculator.multiplyAmount(total_price, quantity);
                var one = unit_prices.slice(), oneIds = unit_ids.slice();
                unit_prices = []; unit_ids = [];
                for (var qj = 0; qj < parseInt(quantity, 10); qj++) { unit_prices = unit_prices.concat(one); unit_ids = unit_ids.concat(oneIds); }
            }
            if (VD_quantitySelector) {
                var qEl = VD_quantitySelector.querySelector(".moose-vd__product-quantity");
                quantity = String((qEl.value || qEl.textContent || "1")).trim();
                tier_qty = parseInt(qEl.getAttribute("data-min") || qEl.getAttribute("min"), 10) || 0;
                total_price = PriceCalculator.multiplyAmount(total_price, quantity);
                var once = unit_prices.slice(), onceIds = unit_ids.slice();
                unit_prices = [];
                unit_ids = [];
                for (var qi = 0; qi < (parseInt(quantity, 10) || 1); qi++) { unit_prices = unit_prices.concat(once); unit_ids = unit_ids.concat(onceIds); }
            }
        }
    }
    else {
        const variantRadioElements = optionBlock.querySelectorAll(".moose-vd__variant-radio");
        if (variantRadioElements.length > 0) {
            variantRadioElements.forEach((radio) => {
                if (radio.value && radio.value !== '') {
                    discount_type = radio.dataset.discountType;
                    discount_value = parseFloat(radio.dataset.discountValue);
                    currency_format = radio.dataset.currencyFormat;
                    const price = parseFloat(radio.dataset.price);
                    total_price = PriceCalculator.addAmounts(total_price, price);
                    unit_prices.push(price);
                    unit_ids.push(radio.value);
                }
            });
        } else {
            optionBlock.querySelectorAll(".moose-vd__variant-select").forEach(select => {
                discount_type = select.dataset.discountType;
                discount_value = parseFloat(select.dataset.discountValue);
                currency_format = select.dataset.currencyFormat;
                const selectedOption = select.options[select.selectedIndex];
                const price = parseFloat(selectedOption.dataset.price);
                total_price = PriceCalculator.addAmounts(total_price, price);
                unit_prices.push(price);
                unit_ids.push(select.value || '');
            });
        }
    }
    if (!tier_qty) {
        var qSel = optionBlock.querySelector(".moose-vd__quantity-selector .moose-vd__product-quantity");
        if (qSel) tier_qty = parseInt(qSel.getAttribute("data-min") || qSel.getAttribute("min"), 10) || 0;
    }
    var upEl = optionBlock.querySelector(".moose-vd__product-quantity[data-hb-up]");
    var offRule = !!optionBlock.querySelector(".moose-vd_product_input[data-hb-off-rule]");
    if (offRule) { discount_type = "no_discount"; discount_value = 0; upEl = null; }
    if (upEl) {
        var upTier = null;
        try { upTier = VD_buyMoreTier(JSON.parse(upEl.getAttribute("data-hb-up")), parseInt(String(upEl.value || upEl.textContent || ""), 10) || 0); } catch (e) { upTier = null; }
        if (upTier) { tier_qty = upTier[0]; discount_type = upTier[1]; discount_value = upTier[2]; }
    }
    var units = unit_prices.map(function (p, i) { return { id: unit_ids[i] || '', price: p }; });
    var known = ["percentage_discount", "fixed_discount", "set_price", "free_units", "percent_after_first"].indexOf(discount_type) !== -1;
    var pastTop = parseInt(optionBlock.getAttribute("data-hb-past-top"), 10) || 0;
    var roundAttr = optionBlock.getAttribute("data-hb-round");
    var roundEnd = roundAttr !== null && roundAttr !== "" ? parseInt(roundAttr, 10) : null;
    var xeEach = null;
    try { xeEach = JSON.parse(optionBlock.getAttribute("data-hb-xe") || "null"); } catch (e) { xeEach = null; }
    var tierPrice = offRule ? VD_tierPrice(units, "no_discount", 0, undefined, tier_qty, 0)
        : HB_packsPrice(optionBlock, units, VD_tierPrice(units, known ? discount_type : "no_discount", discount_value, undefined, tier_qty, pastTop, roundEnd, Array.isArray(xeEach) ? xeEach : null));
    var afRaw = offRule ? null : optionBlock.getAttribute("data-hb-af");
    if (afRaw) {
        try {
            var af = JSON.parse(afRaw);
            var inCart = (window.__HB_VD_CART || {})[af.o], alone = tierPrice;
            var sends = Array.prototype.map.call(optionBlock.querySelectorAll(".moose-vd__gift[data-hb-gift-pid]"), function (g) { return g.getAttribute("data-hb-gift-pid"); });
            var ask = function (us) {
                var q = VD_quoteWithCart(af, us, alone, inCart, pastTop, roundEnd, optionBlock.getAttribute("data-hb-tier"), sends);
                return q && q.limit && q.real && optionBlock.getAttribute("data-hb-limit-real") === "1" ? q.real : q;
            };
            tierPrice = typeof VD_quoteOnLines === "function" ? VD_quoteOnLines(units, inCart, af.o, sends, ask) : ask(units);
            if (inCart && inCart.length && !(inCart.lines || []).length && !tierPrice.limit && HB_byLine()) { tierPrice.unsure = true; }
        } catch (e) { }
    }
    return { tierPrice: tierPrice, currency_format: currency_format, discount_type: discount_type, known: known, offRule: offRule, units: units, unit_prices: unit_prices };
}
function VD_recalculateAllPrices() {
    if (window.__HB_VD_BATCH) { window.__HB_VD_BATCH.n++; return; }
    var limitTop = !window.__HB_VD_PASS && typeof HB_vdLimitSelect === "function";
    if (!limitTop) { return VD_recalculatePass(); }
    window.__HB_VD_PASS = true;
    try {
        document.querySelectorAll('.moose-vd__option-block[data-hb-limit-real]').forEach(function (b) { b.removeAttribute('data-hb-limit-real'); });
        VD_recalculatePass();
        if (HB_vdLimitResolve(document)) { VD_recalculatePass(); }
        HB_vdLimitSelect(document);
    } finally { window.__HB_VD_PASS = false; }
}
function VD_recalculatePass() {
    if (typeof window.HB_vdFillChosen === 'function') { window.HB_vdFillChosen(); }
    if (typeof HB_vdCartInit === 'function' && !window.__HB_VD_CART_ON) { try { HB_vdCartInit(document); } catch (e) { } }
    if (typeof HB_vdFollowTheme === 'function') { try { HB_vdFollowTheme(document); } catch (e) { } }
    const allOptionBlocks = document.querySelectorAll(".moose-vd__option-block");
    const optionBlocks = Array.from(allOptionBlocks).filter(block => {
        const parentOptionBlock = block.parentElement?.closest('.moose-vd__option-block');
        if (parentOptionBlock) {
            return false;
        }
        const hasSelectedVariant = block.querySelector('.moose-vd__variant-radio[value]:not([value=""]), .moose-vd__variant-select');
        const showVariants = block.getAttribute("data-show-variants");
        const hasVdProductInput = block.querySelector(".moose-vd_product_input");
        return hasSelectedVariant !== null || (showVariants !== "1" && hasVdProductInput !== null);
    });
    optionBlocks.forEach(optionBlock => {
        const priceWithoutDiscount = optionBlock.querySelector(".moose-vd__price-without-discount");
        const priceWithDiscount = optionBlock.querySelector(".moose-vd__price-with-discount");
        const priceNoDiscount = optionBlock.querySelector(".moose-vd__price-no-discount");
        var q = VD_blockQuote(optionBlock);
        var tierPrice = q.tierPrice, currency_format = q.currency_format, discount_type = q.discount_type, known = q.known, offRule = q.offRule, units = q.units, unit_prices = q.unit_prices;
        var newPriceWithoutDiscount = "";
        var newPriceWithDiscount = "";
        if (typeof HB_vdLimitMark === "function") { HB_vdLimitMark(optionBlock, !!(tierPrice && tierPrice.limit)); }
        var new_amount_with_discount = tierPrice.with;
        var fmtVd = function (amount) {
            if (currency_format) { return shopFormatCurrency(amount, currency_format); }
            console.error("currency_format is undefined");
            return PriceCalculator.toDecimal(PriceCalculator.toCents(amount));
        };
        newPriceWithoutDiscount = fmtVd(tierPrice.without);
        newPriceWithDiscount = fmtVd(tierPrice.with);
        var setVd = function (el, text, amount) {
            if (!el) { return; }
            hbPut(el, text);
            el.setAttribute("data-hb-amount", String(Number(PriceCalculator.toDecimal(PriceCalculator.toCents(amount)))));
        };
        optionBlock.querySelectorAll("[data-hb-words]").forEach(function (el) { el.style.visibility = "hidden"; });
        setVd(priceNoDiscount, newPriceWithDiscount, tierPrice.with);
        var struck = tierPrice.without;
        var compareAttr = priceWithoutDiscount && priceWithoutDiscount.getAttribute("data-hb-compare");
        var cmpQty = compareAttr ? (parseInt(priceWithoutDiscount.getAttribute("data-hb-compare-qty"), 10) || 0) : 0;
        var qSel = optionBlock.querySelector(".moose-vd__quantity-selector .moose-vd__product-quantity");
        var qNow = qSel ? (parseInt(String(qSel.value || qSel.textContent || ""), 10) || 0) : cmpQty;
        if (compareAttr && typeof HB_vdStruck === "function" && qNow === cmpQty) {
            var capFull = typeof HB_vdCompareFull === "function" ? HB_vdCompareFull(units, window.HB_DATA) : 0;
            struck = HB_vdStruck(tierPrice.without, tierPrice.with, Number(compareAttr), capFull);
        }
        var shopCmp = !!(priceWithoutDiscount && priceWithoutDiscount.hasAttribute("data-hb-shop-compare") && typeof HB_vdShopStruck === "function");
        if (shopCmp && PriceCalculator.toCents(struck) === PriceCalculator.toCents(tierPrice.without)) {
            struck = HB_vdShopStruck(tierPrice.without, tierPrice.with, HB_vdCompareFull(units, window.HB_DATA));
        }
        if (shopCmp && !priceWithDiscount) { HB_vdShopShow(priceWithoutDiscount, struck, tierPrice.with, fmtVd); }
        else { setVd(priceWithoutDiscount, struck === tierPrice.without ? newPriceWithoutDiscount : fmtVd(struck), struck); }
        setVd(priceWithDiscount, newPriceWithDiscount, tierPrice.with);
        optionBlock.setAttribute("data-hb-saving", PriceCalculator.subtractAmounts(tierPrice.without, tierPrice.with));
        optionBlock.setAttribute("data-hb-renew", String(Number(PriceCalculator.toDecimal(PriceCalculator.toCents(tierPrice.without)))));
        var fsLine = optionBlock.querySelector(".moose-vd__free-ship");
        if (fsLine) {
            var fsOk = !offRule && (!fsLine.hasAttribute("data-hb-fs-money") || Number(PriceCalculator.subtractAmounts(tierPrice.without, tierPrice.with)) > 0);
            fsLine.style.display = fsOk ? "" : "none";
        }
        var giftCents = typeof HB_vdGiftCents === "function" ? HB_vdGiftCents(optionBlock) : 0;
        var shownSaving = (priceWithoutDiscount && typeof HB_vdStruckSaving === "function") ? HB_vdStruckSaving(struck, tierPrice.without, tierPrice.with) : null;
        var unitsSaving = shownSaving ? shownSaving[0] : tierPrice.saving;
        var roundOn = optionBlock.getAttribute("data-hb-round");
        var roundPctNow = (!shownSaving && known && discount_type === "percentage_discount" && roundOn !== null && roundOn !== "" && typeof HB_roundPct === "function")
            ? HB_roundPct(parseInt(roundOn, 10), tierPrice.without, tierPrice.with) : null;
        if (known && typeof HB_vdSetPct === "function") { HB_vdSetPct(optionBlock, shownSaving ? shownSaving[1] : roundPctNow, window.HB_DATA); }
        if (known || giftCents > 0) {
            optionBlock.querySelectorAll(".moose-vd__option-name .moose-vd__discount-amount").forEach(function (el) {
                var saving = el.hasAttribute("data-hb-with-gifts") ? PriceCalculator.toDecimal(PriceCalculator.toCents(known ? unitsSaving : 0) + giftCents) : unitsSaving;
                if (!known && !el.hasAttribute("data-hb-with-gifts")) { return; }
                setVd(el, el.hasAttribute("data-hb-short") ? hbMoneyShort(saving, currency_format) : fmtVd(saving), saving);
            });
            if (typeof HB_fitRefresh === "function") { HB_fitRefresh(optionBlock); }
        }
        if (!offRule && !(tierPrice && tierPrice.limit) && typeof HB_vdNoSaving === "function") {
            HB_vdNoSaving(optionBlock, known && !(giftCents > 0) && PriceCalculator.toCents(tierPrice.without) <= PriceCalculator.toCents(tierPrice.with));
            if (shopCmp && PriceCalculator.toCents(struck) > PriceCalculator.toCents(tierPrice.with)) { HB_vdOffHide(priceWithoutDiscount, false); }
        }
        if (tierPrice.unsure) { VD_noFigure(optionBlock); }
        if (typeof HB_vdTagRefresh === "function") { HB_vdTagRefresh(optionBlock, priceWithoutDiscount ? struck : tierPrice.without, tierPrice.without, tierPrice.with, window.HB_DATA); }
        if (typeof HB_vdWordsSync === "function") { HB_vdWordsSync(optionBlock, unit_prices); }
        var unitEls = optionBlock.querySelectorAll(".moose-vd__option-sub .moose-vd__unit-price");
        var unitEl = unitEls[0];
        if (unitEl) {
            var units = unit_prices.length || optionBlock.querySelectorAll(".moose-vd__item-container").length || 1;
            var withCents = PriceCalculator.toCents(new_amount_with_discount);
            var eachLine = unitEl.closest ? (unitEl.closest(".moose-vd__each") || unitEl) : unitEl;
            if (tierPrice.unsure || withCents % units !== 0 || (HB_wholeOnly() && (withCents / units) % 100 !== 0)) {
                eachLine.hidden = true;
            } else {
                var each = PriceCalculator.toDecimal(withCents / units);
                eachLine.hidden = false;
                Array.prototype.forEach.call(unitEls, function (el) {
                    hbPut(el, String(currency_format ? shopFormatCurrency(each, currency_format) : each));
                    el.setAttribute("data-hb-amount", String(Number(each)));
                });
            }
        }
    });
    if (typeof HB_vdPlanPricesRefresh === "function") { try { HB_vdPlanPricesRefresh(document); } catch (e) { } }
    if (typeof HB_vdSavingsRefresh === "function") { try { HB_vdSavingsRefresh(document); } catch (e) { } }
    if (typeof HB_addonsMatchSync === "function") { try { HB_addonsMatchSync(document); } catch (e) { } }
    if (typeof HB_vdRenewRefresh === "function") { try { HB_vdRenewRefresh(document); } catch (e) { } }
}
function FB_choiceUnpicked(container) {
    return !!(container && container.classList && container.classList.contains("moose-fb__choice") && !container.hasAttribute("data-hb-picked"));
}
function FB_variantsHolder(container, input) {
    var inner = input && input.closest ? input.closest(".moose-fb__product-container-multi-radio") : null;
    return inner && inner !== container ? inner : container;
}
function FB_choiceSpans(container, set) {
    if (!container || !container.classList || !container.classList.contains("moose-fb__choice")) { return; }
    var card = container.hasAttribute("data-hb-picked")
        ? container.querySelector('.moose-fb__choice-card[data-hb-choice-index="' + container.getAttribute("data-hb-picked") + '"]') : null;
    set(card ? card.querySelector(".moose-fb__choice-was") : null, card ? card.querySelector(".moose-fb__choice-now") : null, card ? card.querySelector(".moose-fb__choice-plain") : null);
}
function FB_lineInputPrice(container, input) {
    var price = parseFloat(input && input.dataset.price);
    if (Number.isFinite(price)) { return price; }
    try {
        var variants = JSON.parse(container.dataset.variants || '[]');
        var first = variants[0] && variants[0].multiRadioData;
        price = parseFloat(first && first.price);
    } catch (e) { price = NaN; }
    return Number.isFinite(price) ? price : 0;
}
function FB_lineCompareAt(container, el) {
    var c = parseFloat(el && el.dataset ? el.dataset.compareAt : NaN);
    if (Number.isFinite(c)) { return c; }
    try {
        var m = el && el.dataset && el.dataset.happybundleMultiRadioData ? JSON.parse(el.dataset.happybundleMultiRadioData) : null;
        if (!m && container && (!el || !el.value)) {
            var variants = JSON.parse(container.dataset.variants || '[]');
            m = variants[0] && variants[0].multiRadioData;
        }
        c = parseFloat(m && m.compare_at);
    } catch (e) { c = NaN; }
    return Number.isFinite(c) ? c : 0;
}
function FB_zeroLine(span, amount, compareAt, word, fmt) {
    if (!span || !span.classList) { return; }
    var zero = !!word && Number(amount) === 0;
    span.classList.toggle("moose-fb__price-free", zero);
    if (zero) { hbPut(span, word, true); }
    var prev = span.previousElementSibling;
    var was = prev && prev.classList.contains("moose-fb__price-free-was") ? prev : null;
    if (zero && Number(compareAt) > 0) {
        if (!was) {
            was = document.createElement("span");
            was.className = "moose-fb__price-free-was";
            span.parentNode.insertBefore(was, span);
        }
        hbPut(was, fmt(compareAt));
    } else if (was) {
        was.parentNode.removeChild(was);
    }
}
function FB_recalculateAllPrices() {
    consoleLog("Running FB_recalculateAllPrices");
    const fbContainer = document.getElementById("moose-fb__container");
    const fbContainerDefault = document.getElementById("moose-fb__container-default");
    var theContainer = null;
    if (fbContainer) {
        theContainer = fbContainer;
    } else if (fbContainerDefault) {
        theContainer = fbContainerDefault;
    }
    if (!theContainer) { return; }
    const fbTotalPrice = document.querySelector(".moose-fb__total-price-container");
    var price = parseFloat(0.00);
    var total_price = 0.00;
    var total_price_with_discount = 0.00;
    var total_price_without_discount = 0.00;
    var total_discount = 0.00;
    var discount_type = "";
    var discount_value = "";
    var currency_format = "";
    var newPriceWithoutDiscount = "";
    var newPriceWithDiscount = "";
    var fb_discount_type = "";
    var fbBuyContainer = theContainer.querySelector(".moose-fb__buy-container");
    var fbGetContainer = theContainer.querySelector(".moose-fb__get-container");
    var fbBuy_totalPrice = 0.00;
    var fbBuy_totalPriceWithoutDiscount;
    var fbGet_totalPrice = 0.00;
    var fbGet_totalPriceWithoutDiscount = 0.00;
    var fbGet_fixed_discount_left = 0.00;
    var hbShownLines = [];
    var priceWithoutDiscount = null;
    var priceWithDiscount = null;
    var priceNoDiscount = null;
    var hbFreeMarker = theContainer.querySelector(".hb-fb-free");
    var hbZeroWord = hbFreeMarker ? (hbFreeMarker.getAttribute("data-hb-free") || "") : "";
    var hbCompareAt = 0;
    var hbM = window.HB_fbPass ? window.HB_fbPass(theContainer) : null, hbTake = function (p) { return hbM ? hbM.take(p) : p; };
    var hbZeroFmt = function (a) { return currency_format ? shopFormatCurrency(a, currency_format) : PriceCalculator.toDecimal(PriceCalculator.toCents(a)); };
    const variantSelect = theContainer.querySelector(".moose-fb__variant-select");
    if (variantSelect) {
        fb_discount_type = variantSelect.dataset.discountType;
    } else {
        const productContainer = theContainer.querySelector(".moose-fb__product-container");
        if (productContainer) {
            fb_discount_type = productContainer.dataset.discountType;
        } else {
            console.warn("[happybundle] No product containers found");
            fb_discount_type = "no_discount";
        }
    }
    consoleLog("FB_recalculateAllPrices - fb_discount_type: " + fb_discount_type);
    if (fbBuyContainer) {
        fbBuyContainer.querySelectorAll(".moose-fb__product-container").forEach(fbProductBuy => {
            consoleLog("FB_recalculateAllPrices - fbBuyContainer loop");
            priceWithoutDiscount = null;
            priceWithDiscount = null;
            priceNoDiscount = null;
            price = parseFloat(0.00);
            hbCompareAt = 0;
            var fbProductInput = fbProductBuy.querySelector(".moose-fb_product_input");
            if (FB_choiceUnpicked(fbProductBuy)) {
                discount_type = fbProductBuy.dataset.discountType;
                discount_value = fbProductBuy.dataset.discountValue;
                currency_format = fbProductBuy.dataset.currencyFormat;
                price = hbTake(parseFloat(fbProductBuy.dataset.price) || 0);
                total_price = PriceCalculator.addAmounts(total_price, price);
                fbBuy_totalPrice = PriceCalculator.addAmounts(fbBuy_totalPrice, price);
            }
            else if (fbProductInput) {
                consoleLog("FB_recalculateAllPrices - fbProductInput found");
                discount_type = fbProductInput.dataset.discountType || fbProductBuy.dataset.discountType;
                discount_value = fbProductInput.dataset.discountValue || fbProductBuy.dataset.discountValue;
                currency_format = fbProductInput.dataset.currencyFormat || fbProductBuy.dataset.currencyFormat;
                price = hbTake(FB_lineInputPrice(FB_variantsHolder(fbProductBuy, fbProductInput), fbProductInput));
                hbCompareAt = FB_lineCompareAt(FB_variantsHolder(fbProductBuy, fbProductInput), fbProductInput);
                total_price = PriceCalculator.addAmounts(total_price, price);
                fbBuy_totalPrice = PriceCalculator.addAmounts(fbBuy_totalPrice, price);
                consoleLog("FB_recalculateAllPrices - fbProductInput loop - discount_type: " + discount_type);
                consoleLog("FB_recalculateAllPrices - fbProductInput loop - discount_value: " + discount_value);
                consoleLog("FB_recalculateAllPrices - fbProductInput loop - price: " + price);
                consoleLog("FB_recalculateAllPrices - fbProductInput loop - total_price: " + total_price);
                priceWithoutDiscount = fbProductBuy.querySelector(".moose-fb__price-without-discount");
                priceWithDiscount = fbProductBuy.querySelector(".moose-fb__price-with-discount");
                priceNoDiscount = fbProductBuy.querySelector(".moose-fb__price-no-discount");
            }
            else {
                fbProductBuy.querySelectorAll(".moose-fb__variant-select").forEach(select => {
                    discount_type = select.dataset.discountType;
                    discount_value = select.dataset.discountValue;
                    currency_format = select.dataset.currencyFormat;
                    const selectedOption = select.options[select.selectedIndex];
                    price = hbTake(parseFloat(selectedOption.dataset.price));
                    hbCompareAt = FB_lineCompareAt(null, selectedOption);
                    total_price = PriceCalculator.addAmounts(total_price, price);
                    fbBuy_totalPrice = PriceCalculator.addAmounts(fbBuy_totalPrice, price);
                    consoleLog("FB_recalculateAllPrices - select loop - discount_type: " + discount_type);
                    consoleLog("FB_recalculateAllPrices - select loop - discount_value: " + discount_value);
                    consoleLog("FB_recalculateAllPrices - select loop - price: " + price);
                    consoleLog("FB_recalculateAllPrices - select loop - total_price: " + total_price);
                    priceWithoutDiscount = fbProductBuy.querySelector(".moose-fb__price-without-discount");
                    priceWithDiscount = fbProductBuy.querySelector(".moose-fb__price-with-discount");
                    priceNoDiscount = fbProductBuy.querySelector(".moose-fb__price-no-discount");
                });
            }
            FB_choiceSpans(fbProductBuy, function (w, d, n) { priceWithoutDiscount = w; priceWithDiscount = d; priceNoDiscount = n; });
            if ((discount_type == "no_discount") || (discount_type == "free")) {
                consoleLog("FB_recalculateAllPrices - no_discount");
                total_price_with_discount = PriceCalculator.addAmounts(total_price_with_discount, price);
                consoleLog("total_price_with_discount: " + total_price_with_discount);
                if (currency_format) {
                    newPriceWithoutDiscount = shopFormatCurrency(price, currency_format);
                    newPriceWithDiscount = shopFormatCurrency(price, currency_format);
                } else {
                    console.error("currency_format is undefined");
                    newPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(price));
                    newPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(price));
                }
            }
            else if (discount_type == "percentage_discount") {
                consoleLog("FB_recalculateAllPrices - percentage_discount");
                var percentage_discount = PriceCalculator.calculatePercentageDiscount(price, discount_value);
                var new_price_with_discount = PriceCalculator.subtractAmounts(price, percentage_discount);
                total_price_with_discount = PriceCalculator.addAmounts(total_price_with_discount, new_price_with_discount);
                consoleLog("total_price_with_discount: " + total_price_with_discount);
                if (currency_format) {
                    newPriceWithoutDiscount = shopFormatCurrency(price, currency_format);
                    newPriceWithDiscount = shopFormatCurrency(new_price_with_discount, currency_format);
                } else {
                    console.error("currency_format is undefined");
                    newPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(price));
                    newPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(new_price_with_discount));
                }
            }
            else if (discount_type == "fixed_discount") {
                consoleLog("FB_recalculateAllPrices - fixed_discount");
                var new_price_with_discount = PriceCalculator.subtractAmounts(price, discount_value);
                total_price_with_discount = PriceCalculator.addAmounts(total_price_with_discount, new_price_with_discount);
                if (currency_format) {
                    newPriceWithoutDiscount = shopFormatCurrency(price, currency_format);
                    newPriceWithDiscount = shopFormatCurrency(new_price_with_discount, currency_format);
                } else {
                    console.error("currency_format is undefined");
                    newPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(price));
                    newPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(new_price_with_discount));
                }
            }
            else if (discount_type == "set_price") {
                consoleLog("FB_recalculateAllPrices - set_price");
                if (currency_format) {
                    newPriceWithoutDiscount = shopFormatCurrency(price, currency_format);
                    newPriceWithDiscount = shopFormatCurrency(discount_value, currency_format);
                } else {
                    console.error("currency_format is undefined");
                    newPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(price));
                    newPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(discount_value));
                }
            }
            if (priceNoDiscount) {
                consoleLog("FB_recalculateAllPrices - priceNoDiscount exists");
                if (hbM && !fbGetContainer && (discount_type == "set_price" || discount_type == "fixed_discount")) { price = parseFloat(hbM.was); newPriceWithoutDiscount = hbZeroFmt(price); }
                hbPut(priceNoDiscount, newPriceWithoutDiscount);
                if (!fbProductBuy.classList.contains("moose-fb__choice")) { FB_zeroLine(priceNoDiscount, price, hbCompareAt, hbZeroWord, hbZeroFmt); }
            }
            if (priceWithoutDiscount) {
                consoleLog("FB_recalculateAllPrices - priceWithoutDiscount exists");
                hbPut(priceWithoutDiscount, newPriceWithoutDiscount);
            }
            if (priceWithDiscount) {
                consoleLog("FB_recalculateAllPrices - priceWithDiscount exists");
                hbPut(priceWithDiscount, newPriceWithDiscount);
                hbShownLines.push([priceWithDiscount, discount_type == "free" ? "0.00" : new_price_with_discount, priceWithoutDiscount, hbM && hbM.was]);
            }
        });
    }
    if (fbGetContainer) {
        var fixed_discount_left = 0.00;
        var fbGet_fixedShares = null;
        var fbGet_lineCount = 0;
        consoleLog("FB_recalculateAllPrices - fbGetContainer found - fb_discount_type: " + fb_discount_type);
        consoleLog("FB_recalculateAllPrices - fbGetContainer found - discount_value: " + discount_value);
        fbGetContainer.querySelectorAll(".moose-fb__product-container").forEach(fbProductGet => {
            consoleLog("FB_recalculateAllPrices - fbGetContainer loop");
            priceWithoutDiscount = null;
            priceWithDiscount = null;
            priceNoDiscount = null;
            price = parseFloat(0.00);
            hbCompareAt = 0;
            var fbProductInput = fbProductGet.querySelector(".moose-fb_product_input");
            if (FB_choiceUnpicked(fbProductGet)) {
                discount_type = fbProductGet.dataset.discountType;
                discount_value = fbProductGet.dataset.discountValue;
                currency_format = fbProductGet.dataset.currencyFormat;
                price = hbTake(parseFloat(fbProductGet.dataset.price) || 0);
                total_price = PriceCalculator.addAmounts(total_price, price);
                if (discount_type !== "fixed_discount") {
                    fbGet_totalPrice = PriceCalculator.addAmounts(fbGet_totalPrice, price);
                }
            }
            else if (fbProductInput) {
                consoleLog("FB_recalculateAllPrices - fbProductInput found");
                discount_type = fbProductInput.dataset.discountType || fbProductGet.dataset.discountType;
                discount_value = fbProductInput.dataset.discountValue || fbProductGet.dataset.discountValue;
                currency_format = fbProductInput.dataset.currencyFormat || fbProductGet.dataset.currencyFormat;
                price = hbTake(FB_lineInputPrice(FB_variantsHolder(fbProductGet, fbProductInput), fbProductInput));
                hbCompareAt = FB_lineCompareAt(FB_variantsHolder(fbProductGet, fbProductInput), fbProductInput);
                total_price = PriceCalculator.addAmounts(total_price, price);
                if (discount_type !== "fixed_discount") {
                    fbGet_totalPrice = PriceCalculator.addAmounts(fbGet_totalPrice, price);
                }
                consoleLog("FB_recalculateAllPrices - fbProductInput loop - discount_type: " + discount_type);
                consoleLog("FB_recalculateAllPrices - fbProductInput loop - discount_value: " + discount_value);
                consoleLog("FB_recalculateAllPrices - fbProductInput loop - price: " + price);
                consoleLog("FB_recalculateAllPrices - fbProductInput loop - total_price: " + total_price);
                priceWithoutDiscount = fbProductGet.querySelector(".moose-fb__price-without-discount");
                priceWithDiscount = fbProductGet.querySelector(".moose-fb__price-with-discount");
                priceNoDiscount = fbProductGet.querySelector(".moose-fb__price-no-discount");
            }
            else {
                fbProductGet.querySelectorAll(".moose-fb__variant-select").forEach(select => {
                    discount_type = select.dataset.discountType;
                    discount_value = select.dataset.discountValue;
                    currency_format = select.dataset.currencyFormat;
                    const selectedOption = select.options[select.selectedIndex];
                    price = hbTake(parseFloat(selectedOption.dataset.price));
                    hbCompareAt = FB_lineCompareAt(null, selectedOption);
                    total_price = PriceCalculator.addAmounts(total_price, price);
                    if (discount_type !== "fixed_discount") {
                        fbGet_totalPrice = PriceCalculator.addAmounts(fbGet_totalPrice, price);
                    }
                    consoleLog("FB_recalculateAllPrices Get - select loop - discount_type: " + discount_type);
                    consoleLog("FB_recalculateAllPrices Get - select loop - discount_value: " + discount_value);
                    consoleLog("FB_recalculateAllPrices Get - select loop - price: " + price);
                    consoleLog("FB_recalculateAllPrices Get - select loop - total_price: " + total_price);
                    priceWithoutDiscount = fbProductGet.querySelector(".moose-fb__price-without-discount");
                    priceWithDiscount = fbProductGet.querySelector(".moose-fb__price-with-discount");
                    priceNoDiscount = fbProductGet.querySelector(".moose-fb__price-no-discount");
                });
            }
            if (discount_type == "fixed_discount" && fbGet_fixedShares === null) {
                var getPrices = [];
                fbGetContainer.querySelectorAll(".moose-fb__product-container").forEach(fbProductAny => {
                    var anyInput = fbProductAny.querySelector(".moose-fb_product_input");
                    if (FB_choiceUnpicked(fbProductAny)) {
                        getPrices.push(parseFloat(fbProductAny.dataset.price) || 0);
                    } else if (anyInput) {
                        getPrices.push(FB_lineInputPrice(fbProductAny, anyInput));
                    } else {
                        fbProductAny.querySelectorAll(".moose-fb__variant-select").forEach(select => {
                            const selectedOption = select.options[select.selectedIndex];
                            getPrices.push(parseFloat(selectedOption && selectedOption.dataset.price) || 0);
                        });
                    }
                });
                if (hbM) { getPrices = hbM.now.slice(-getPrices.length); }
                fbGet_fixedShares = PriceCalculator.shareFixedDiscount(getPrices, discount_value);
            }
            var fbGet_lineIndex = fbGet_lineCount++;
            FB_choiceSpans(fbProductGet, function (w, d, n) { priceWithoutDiscount = w; priceWithDiscount = d; priceNoDiscount = n; });
            if (discount_type == "percentage_discount") {
                consoleLog("fbGetContainer - FB_recalculateAllPrices - percentage_discount");
                var percentage_discount = PriceCalculator.calculatePercentageDiscount(price, discount_value);
                var new_price_with_discount = PriceCalculator.subtractAmounts(price, percentage_discount);
                total_price_with_discount = PriceCalculator.addAmounts(total_price_with_discount, new_price_with_discount);
                if (currency_format) {
                    newPriceWithoutDiscount = shopFormatCurrency(price, currency_format);
                    if (new_price_with_discount > 0) {
                        newPriceWithDiscount = shopFormatCurrency(new_price_with_discount, currency_format);
                    } else {
                        newPriceWithDiscount = freeString;
                    }
                } else {
                    console.error("currency_format is undefined");
                    newPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(price));
                    if (new_price_with_discount > 0) {
                        newPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(new_price_with_discount));
                    } else {
                        newPriceWithDiscount = freeString;
                    }
                }
                consoleLog("newPriceWithDiscount: " + newPriceWithDiscount);
            }
            else if (discount_type == "fixed_discount") {
                var discount_for_this = (fbGet_fixedShares && fbGet_fixedShares[fbGet_lineIndex]) || "0.00";
                consoleLog("FB_recalculateAllPrices - fixed_discount");
                var new_price_with_discount = PriceCalculator.subtractAmounts(price, discount_for_this);
                total_price_with_discount = PriceCalculator.addAmounts(total_price_with_discount, new_price_with_discount);
                if (currency_format) {
                    newPriceWithoutDiscount = shopFormatCurrency(price, currency_format);
                    newPriceWithDiscount = shopFormatCurrency(new_price_with_discount, currency_format);
                } else {
                    console.error("currency_format is undefined");
                    newPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(price));
                    newPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(new_price_with_discount));
                }
                consoleLog("FB_recalculateAllPrices - fixed_discount_left: " + fixed_discount_left);
            }
            else if (discount_type == "free") {
                consoleLog("FB_recalculateAllPrices - free");
                if (currency_format) {
                    newPriceWithoutDiscount = shopFormatCurrency(price, currency_format);
                    newPriceWithDiscount = freeString;
                } else {
                    console.error("currency_format is undefined");
                    newPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(price));
                    newPriceWithDiscount = freeString;
                }
            }
            else {
                total_price_with_discount = PriceCalculator.addAmounts(total_price_with_discount, price);
                newPriceWithoutDiscount = currency_format ? shopFormatCurrency(price, currency_format) : PriceCalculator.toDecimal(PriceCalculator.toCents(price));
                newPriceWithDiscount = newPriceWithoutDiscount;
            }
            if (priceNoDiscount) {
                consoleLog("FB_recalculateAllPrices - priceNoDiscount exists");
                hbPut(priceNoDiscount, newPriceWithoutDiscount);
                if (!fbProductGet.classList.contains("moose-fb__choice")) { FB_zeroLine(priceNoDiscount, price, hbCompareAt, hbZeroWord, hbZeroFmt); }
            }
            if (priceWithoutDiscount) {
                consoleLog("FB_recalculateAllPrices - priceWithoutDiscount exists");
                hbPut(priceWithoutDiscount, newPriceWithoutDiscount);
            }
            if (priceWithDiscount) {
                consoleLog("FB_recalculateAllPrices - priceWithDiscount exists");
                hbPut(priceWithDiscount, newPriceWithDiscount);
                hbShownLines.push([priceWithDiscount, discount_type == "free" ? "0.00" : new_price_with_discount, priceWithoutDiscount, hbM && hbM.was]);
            }
        });
    }
    if (theContainer && fbTotalPrice) {
        var lines_with_discount = total_price_with_discount;
        var total_discount = 0.00;
        var newTotalPriceWithoutDiscount = "";
        var newTotalPriceWithDiscount = "";
        var hbNowAmount = null;
        if (fbGetContainer) {
            var new_price_with_discount = PriceCalculator.addAmounts(0, lines_with_discount);
            total_discount = PriceCalculator.subtractAmounts(total_price, new_price_with_discount);
            if (typeof currency_format === "string" && currency_format) {
                newTotalPriceWithoutDiscount = shopFormatCurrency(total_price, currency_format);
                newTotalPriceWithDiscount = shopFormatCurrency(new_price_with_discount, currency_format); hbNowAmount = new_price_with_discount;
            } else {
                console.error("currency_format is undefined or not a string");
                newTotalPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(total_price));
                newTotalPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(new_price_with_discount)); hbNowAmount = new_price_with_discount;
            }
        }
        else {
            if (discount_type == "fixed_discount") {
                if (PriceCalculator.toCents(total_price) >= PriceCalculator.toCents(discount_value)) {
                    total_discount = discount_value;
                }
                else {
                    total_discount = total_price;
                }
                var new_price_with_discount = PriceCalculator.subtractAmounts(total_price, total_discount);
                total_price_with_discount = PriceCalculator.addAmounts(total_price_with_discount, new_price_with_discount);
                if (currency_format) {
                    newTotalPriceWithoutDiscount = shopFormatCurrency(total_price, currency_format);
                    newTotalPriceWithDiscount = shopFormatCurrency(new_price_with_discount, currency_format); hbNowAmount = new_price_with_discount;
                } else {
                    console.error("currency_format is undefined");
                    newTotalPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(total_price));
                    newTotalPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(new_price_with_discount)); hbNowAmount = new_price_with_discount;
                }
            }
            else if (discount_type == "percentage_discount") {
                var new_price_with_discount = PriceCalculator.addAmounts(0, lines_with_discount);
                total_discount = PriceCalculator.subtractAmounts(total_price, new_price_with_discount);
                total_price_with_discount = PriceCalculator.addAmounts(total_price_with_discount, new_price_with_discount);
                if (currency_format) {
                    newTotalPriceWithoutDiscount = shopFormatCurrency(total_price, currency_format);
                    newTotalPriceWithDiscount = shopFormatCurrency(new_price_with_discount, currency_format); hbNowAmount = new_price_with_discount;
                } else {
                    console.error("currency_format is undefined");
                    newTotalPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(total_price));
                    newTotalPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(new_price_with_discount)); hbNowAmount = new_price_with_discount;
                }
            }
            else if (discount_type == "set_price") {
                discount_value = PriceCalculator.toDecimal(Math.min(PriceCalculator.toCents(discount_value), PriceCalculator.toCents(total_price)));
                if (total_price > 0) {
                    total_discount = PriceCalculator.subtractAmounts(total_price, discount_value);
                }
                else {
                    total_discount = 0;
                }
                if (currency_format) {
                    newTotalPriceWithoutDiscount = shopFormatCurrency(total_price, currency_format);
                    newTotalPriceWithDiscount = shopFormatCurrency(discount_value, currency_format); hbNowAmount = discount_value;
                } else {
                    console.error("currency_format is undefined");
                    newTotalPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(total_price));
                    newTotalPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(discount_value)); hbNowAmount = discount_value;
                }
            }
            else if (discount_type == "no_discount") {
                total_discount = 0.00;
                if (currency_format) {
                    newTotalPriceWithoutDiscount = shopFormatCurrency(total_price, currency_format);
                    newTotalPriceWithDiscount = shopFormatCurrency(total_price, currency_format); hbNowAmount = total_price;
                } else {
                    console.error("currency_format is undefined");
                    newTotalPriceWithoutDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(total_price));
                    newTotalPriceWithDiscount = PriceCalculator.toDecimal(PriceCalculator.toCents(total_price)); hbNowAmount = total_price;
                }
            }
        }
        var hbMarket = theContainer.querySelector(".hb-fb-market");
        if (hbMarket) {
            var hbNow = (fbGetContainer || discount_type == "fixed_discount" || discount_type == "percentage_discount") ? new_price_with_discount
                : (discount_type == "set_price" ? discount_value : total_price);
            var hbOff = Number(hbMarket.getAttribute("data-off"));
            var hbFinal = hbM && hbM.paid ? hbM.paid.total : hbOff ? PriceCalculator.toDecimal(Math.max(0, PriceCalculator.toCents(hbNow) - hbOff))
                : PriceCalculator.marketBundleTotal(hbNow, total_price, hbMarket.getAttribute("data-market"), hbMarket.getAttribute("data-units"));
            var hbDelta = PriceCalculator.subtractAmounts(hbFinal, hbNow);
            if (Number(hbDelta) !== 0) {
                var hbFmt = function (a) { return currency_format ? shopFormatCurrency(a, currency_format) : PriceCalculator.toDecimal(PriceCalculator.toCents(a)); };
                newTotalPriceWithDiscount = hbFmt(hbFinal); hbNowAmount = hbFinal;
                if (fbTotalPrice.querySelector(".moose-fb__total-price-no-discount")) { newTotalPriceWithoutDiscount = hbFmt(hbFinal); }
                var hbLine = PriceCalculator.marketLineIndex(hbShownLines.map(function (l) { return l[1]; }), hbDelta);
                if (hbLine >= 0 && !(hbM && hbM.paid)) { hbShownLines[hbLine][1] = PriceCalculator.addAmounts(hbShownLines[hbLine][1], hbDelta); hbPut(hbShownLines[hbLine][0], hbFmt(hbShownLines[hbLine][1])); }
            }
        }
        consoleLog("FB_recalculateAllPrices - fbContainer & fbTotalPrice found");
        if (hbM) { hbShownLines.forEach(function (l) { hbM.cross(l[2], l[3], l[1], hbZeroFmt); }); hbM.lines(hbZeroFmt); }
        const totalPriceWithoutDiscount = fbTotalPrice.querySelector(".moose-fb__total-price-without-discount");
        const totalPriceWithDiscount = fbTotalPrice.querySelector(".moose-fb__total-price-with-discount");
        const totalPriceNoDiscount = fbTotalPrice.querySelector(".moose-fb__total-price-no-discount");
        if (totalPriceNoDiscount) {
            consoleLog("FB_recalculateAllPrices - totalPriceNoDiscount exists");
            hbPut(totalPriceNoDiscount, newTotalPriceWithoutDiscount);
        }
        if (totalPriceWithoutDiscount) {
            consoleLog("FB_recalculateAllPrices - totalPriceWithoutDiscount exists");
            if (hbM) { hbM.cross(totalPriceWithoutDiscount, total_price = hbM.all, hbNowAmount, hbZeroFmt); }
            else { hbPut(totalPriceWithoutDiscount, newTotalPriceWithoutDiscount); }
            totalPriceWithoutDiscount._hbAmount = Number(total_price);
            if (HB_moneyOn()) { totalPriceWithoutDiscount.setAttribute("data-hb-amount", String(Number(total_price))); }
        }
        if (totalPriceWithDiscount) {
            consoleLog("FB_recalculateAllPrices - totalPriceWithDiscount exists");
            hbPut(totalPriceWithDiscount, newTotalPriceWithDiscount);
        }
        [totalPriceWithDiscount, totalPriceNoDiscount].forEach(function (el) {
            if (!el) { return; }
            if (hbNowAmount === null || isNaN(Number(hbNowAmount))) { el.removeAttribute("data-hb-amount"); } else { el.setAttribute("data-hb-amount", String(Number(hbNowAmount))); }
        });
        var hbFrom = fbTotalPrice.getAttribute("data-hb-from");
        if (hbFrom && theContainer.querySelector(".moose-fb__choice:not([data-hb-picked])")) {
            [[totalPriceWithDiscount, newTotalPriceWithDiscount], [totalPriceNoDiscount, newTotalPriceWithoutDiscount]].forEach(function (p) {
                if (!p[0]) { return; }
                if (typeof HB_moneyFill === "function") { p[0].classList.remove("money"); HB_moneyFill(p[0], hbFrom, "{amount}", p[1]); }
                else { p[0].textContent = hbFrom.split("{amount}").join(p[1]); }
            });
        }
    }
}
function findAncestorWithClass(element, className) {
    while (element && !element.classList.contains(className)) {
        element = element.parentElement;
    }
    return element;
}
;(function () { var L = window.HB_LOADED = window.HB_LOADED || {}; L['pricing'] = 1; if (typeof window.HB_onDep === 'function') { window.HB_onDep(); } })();
