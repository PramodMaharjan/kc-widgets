/*!
 * Kick Culture product carousel widget  v2
 * Built with Shopify Storefront Web Components.
 * Shows products from the Kick Culture root store on any website.
 *
 * 1. Add the script ONCE per page (best: just before </body>):
 *    <script src="https://pramodmaharjan.github.io/kc-widgets/kc-carousel.js" defer></script>
 *
 * 2. Put a placeholder wherever a carousel should appear (as many as you like):
 *    <div data-kc-carousel
 *         data-collection="best-sellers"      collection handle            (default: new-arrivals)
 *         data-heading="Best Sellers"         heading text                 (optional)
 *         data-count="8"                      products to load, 1-24       (default: 8)
 *         data-view-all="/collections/best-sellers"   "View all" link URL  (optional)
 *         data-view-all-text="View all"       link text                    (default: View all)
 *         data-button="Choose size"           card button text             (default: Choose size)
 *         data-new-tab="true"                 open product pages in a new tab (default: false)
 *         data-accent="#111111"               button colour                (optional)
 *         data-country="NP"></div>            country for prices           (default: NP)
 */
(function () {
  'use strict';

  // ------------------------------------------------------------------
  // Root store settings: change these in one place
  // ------------------------------------------------------------------
  var ROOT_STORE = 'https://kick-culture-0ywrgyzr.myshopify.com';
  var PUBLIC_TOKEN = 'af205616bd45427a5df5f3a447dc735f3'; // Headless channel public token (leave as is to run without one)

  // Texts used in the quick-view popup (shared by all carousels on a page)
  var TEXT = {
    addToCart: 'Add to cart',
    viewDetails: 'View full details',
    close: 'Close',
    loading: 'Loading…'
  };

  var SWC_SRC = 'https://cdn.shopify.com/storefront/web-components.js';
  var counter = 0;

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    if (!url) return '';
    url = String(url).trim();
    return /^(https?:\/\/|\/)/i.test(url) ? url : '';
  }

  function hasToken() {
    return PUBLIC_TOKEN && PUBLIC_TOKEN.indexOf('YOUR_') !== 0;
  }

  // ------------------------------------------------------------------
  // Shopify Web Components library: loaded only when a carousel exists
  // ------------------------------------------------------------------
  function loadLibrary() {
    if (document.querySelector('script[data-kc-swc]')) return;
    var s = document.createElement('script');
    s.type = 'module';
    s.src = SWC_SRC;
    s.setAttribute('data-kc-swc', '');
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------
  // Styles (kc- prefix and explicit values so the host theme can't break them)
  // ------------------------------------------------------------------
  function addStyles() {
    if (document.getElementById('kc-carousel-css')) return;
    var css = document.createElement('style');
    css.id = 'kc-carousel-css';
    css.textContent = [
      '.kc{--kc-accent:#111;--kc-gap:20px;box-sizing:border-box;max-width:1440px;margin:0 auto;padding:48px clamp(16px,4vw,48px);color:#111;font-family:inherit;-webkit-font-smoothing:antialiased}',
      '.kc *,.kc *::before,.kc *::after{box-sizing:border-box}',

      /* header */
      '.kc .kc__head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin:0 0 24px}',
      '.kc .kc__title{margin:0;font-family:inherit;font-size:clamp(22px,2.2vw,30px);font-weight:700;line-height:1.15;letter-spacing:-0.01em;color:#111}',
      '.kc .kc__tools{display:flex;align-items:center;gap:16px;flex-shrink:0}',
      '.kc .kc__all{font-size:14px;font-weight:600;color:#111;text-decoration:underline;text-underline-offset:4px}',
      '.kc .kc__all[hidden]{display:none}',
      '.kc .kc__arrows{display:flex;gap:8px}',
      '.kc .kc__arrows[hidden]{display:none}',
      '.kc .kc__arrow{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;border:1px solid rgba(0,0,0,.18);background:#fff;color:#111;cursor:pointer;transition:border-color .2s,opacity .2s}',
      '.kc .kc__arrow svg{width:16px;height:16px}',
      '.kc .kc__arrow:hover{border-color:#111}',
      '.kc .kc__arrow:focus-visible{outline:2px solid #111;outline-offset:2px}',
      '.kc .kc__arrow[disabled]{opacity:.3;cursor:default;border-color:rgba(0,0,0,.18)}',

      /* track */
      '.kc .kc__track{display:flex;gap:var(--kc-gap);margin:0;padding:0 0 4px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;scrollbar-width:none;-webkit-overflow-scrolling:touch}',
      '.kc .kc__track::-webkit-scrollbar{display:none}',
      '.kc .kc__track shopify-list-context{display:contents}',

      /* card */
      '.kc .kc__card{flex:0 0 calc((100% - 3 * var(--kc-gap)) / 4);min-width:0;scroll-snap-align:start;display:flex;flex-direction:column;gap:12px;margin:0}',
      '.kc .kc__media{position:relative;display:block;aspect-ratio:1/1;overflow:hidden;border-radius:12px;background:#f4f4f4;text-decoration:none}',
      '.kc .kc__media shopify-media{display:block;width:100%;height:100%}',
      '.kc .kc__media img{display:block;width:100%;height:100%;object-fit:cover;transition:transform .5s ease}',
      '.kc .kc__card:hover .kc__media img{transform:scale(1.04)}',
      '.kc .kc__badge{position:absolute;top:12px;left:12px;padding:4px 10px;border-radius:999px;background:#fff;color:#111;font-size:12px;font-weight:600;line-height:1.4}',
      '.kc .kc__badge[hidden]{display:none}',
      '.kc .kc__info{display:flex;flex-direction:column;gap:4px}',
      '.kc .kc__name{margin:0;font-size:15px;font-weight:600;line-height:1.35;color:#111;text-decoration:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
      '.kc .kc__name:hover{text-decoration:underline;text-underline-offset:3px}',
      '.kc .kc__price{margin:0;font-size:14px;font-weight:500;color:#444}',
      '.kc .kc__btn{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin-top:auto;padding:10px 16px;border-radius:8px;border:1px solid var(--kc-accent);background:transparent;color:var(--kc-accent);font-family:inherit;font-size:14px;font-weight:600;line-height:1.2;text-align:center;cursor:pointer;transition:background .2s,color .2s}',
      '.kc .kc__btn:hover{background:var(--kc-accent);color:#fff}',
      '.kc .kc__btn:focus-visible{outline:2px solid var(--kc-accent);outline-offset:2px}',

      /* loading skeleton */
      '.kc .kc__skeleton{flex:0 0 calc((100% - 3 * var(--kc-gap)) / 4);display:flex;flex-direction:column;gap:12px}',
      '.kc .kc__skeleton i{display:block;border-radius:12px;background:linear-gradient(90deg,#f1f1f1 25%,#e7e7e7 50%,#f1f1f1 75%);background-size:200% 100%;animation:kc-shimmer 1.2s infinite}',
      '.kc .kc__skeleton i:nth-child(1){aspect-ratio:1/1}',
      '.kc .kc__skeleton i:nth-child(2){height:16px;width:70%;border-radius:4px}',
      '.kc .kc__skeleton i:nth-child(3){height:14px;width:40%;border-radius:4px}',
      '@keyframes kc-shimmer{to{background-position:-200% 0}}',

      /* responsive */
      '@media (max-width:989px){.kc .kc__card,.kc .kc__skeleton{flex-basis:calc((100% - 2 * var(--kc-gap)) / 2.5)}}',
      '@media (max-width:749px){.kc{--kc-gap:12px;padding:32px 16px}.kc .kc__card,.kc .kc__skeleton{flex-basis:72%}.kc .kc__arrows{display:none}.kc .kc__title{font-size:22px}}',

      /* quick view popup */
      '.kc-qv{box-sizing:border-box;width:min(880px,calc(100% - 32px));max-height:calc(100dvh - 32px);margin:auto;padding:0;border:0;border-radius:16px;background:#fff;color:#111;font-family:inherit;overflow:auto;box-shadow:0 24px 64px rgba(0,0,0,.2)}',
      '.kc-qv *,.kc-qv *::before,.kc-qv *::after{box-sizing:border-box}',
      '.kc-qv::backdrop{background:rgba(0,0,0,.45)}',
      '.kc-qv .kc-qv__close{all:unset;position:absolute;top:12px;right:12px;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:#fff;color:#111;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.15)}',
      '.kc-qv .kc-qv__close svg{width:16px;height:16px}',
      '.kc-qv .kc-qv__close:focus-visible{outline:2px solid #111;outline-offset:2px}',
      '.kc-qv .kc-qv__layout{display:grid;grid-template-columns:1fr 1fr}',
      '.kc-qv .kc-qv__media{background:#f4f4f4;aspect-ratio:1/1}',
      '.kc-qv .kc-qv__media shopify-media{display:block;width:100%;height:100%}',
      '.kc-qv .kc-qv__media img{display:block;width:100%;height:100%;object-fit:cover}',
      '.kc-qv .kc-qv__details{display:flex;flex-direction:column;gap:20px;padding:40px 32px 32px}',
      '.kc-qv .kc-qv__title{margin:0;font-family:inherit;font-size:24px;font-weight:700;line-height:1.2;color:#111}',
      '.kc-qv .kc-qv__price{margin:-8px 0 0;font-size:18px;font-weight:500;color:#111}',
      '.kc-qv shopify-variant-selector::part(form){display:flex;flex-direction:column;gap:20px}',
      '.kc-qv shopify-variant-selector::part(label){font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;margin-bottom:8px}',
      '.kc-qv .kc-qv__add{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;padding:12px 16px;border-radius:8px;background:var(--kc-accent,#111);color:#fff;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;transition:opacity .2s}',
      '.kc-qv .kc-qv__add:hover{opacity:.88}',
      '.kc-qv .kc-qv__add:focus-visible{outline:2px solid #111;outline-offset:2px}',
      '.kc-qv .kc-qv__add[disabled]{opacity:.35;cursor:not-allowed}',
      '.kc-qv .kc-qv__link{align-self:flex-start;font-size:14px;font-weight:600;color:#111;text-decoration:underline;text-underline-offset:4px}',
      '.kc-qv .kc-qv__loading{padding:80px 32px;text-align:center;color:#666;font-size:14px}',
      '@media (max-width:749px){.kc-qv .kc-qv__layout{grid-template-columns:1fr}.kc-qv .kc-qv__details{padding:24px 20px 24px}}'
    ].join('');
    document.head.appendChild(css);
  }

  // ------------------------------------------------------------------
  // Shared page elements: one store connection, one cart, one quick view
  // ------------------------------------------------------------------
  function addSharedElements(country, newTab) {
    if (!document.getElementById('kc-store')) {
      var store = document.createElement('shopify-store');
      store.id = 'kc-store';
      store.setAttribute('store-domain', ROOT_STORE);
      store.setAttribute('country', country);
      if (hasToken()) store.setAttribute('public-access-token', PUBLIC_TOKEN);
      document.body.insertBefore(store, document.body.firstChild);
    }

    if (!document.getElementById('kc-cart')) {
      var cart = document.createElement('shopify-cart');
      cart.id = 'kc-cart';
      document.body.appendChild(cart);
    }

    if (!document.getElementById('kc-quick')) {
      var target = newTab ? ' target="_blank" rel="noopener"' : '';
      var dialog = document.createElement('dialog');
      dialog.id = 'kc-quick';
      dialog.className = 'kc-qv';
      dialog.setAttribute('aria-label', 'Product options');
      dialog.innerHTML =
        '<button type="button" class="kc-qv__close" aria-label="' + esc(TEXT.close) + '" onclick="this.closest(\'dialog\').close()">' +
          '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>' +
        '</button>' +
        '<shopify-context id="kc-quick-context" type="product" wait-for-update>' +
          '<template>' +
            '<div class="kc-qv__layout">' +
              '<div class="kc-qv__media"><shopify-media query="product.selectedOrFirstAvailableVariant.image" width="800" height="800"></shopify-media></div>' +
              '<div class="kc-qv__details">' +
                '<h2 class="kc-qv__title"><shopify-data query="product.title"></shopify-data></h2>' +
                '<p class="kc-qv__price"><shopify-money query="product.selectedOrFirstAvailableVariant.price"></shopify-money></p>' +
                '<shopify-variant-selector></shopify-variant-selector>' +
                '<button type="button" class="kc-qv__add" ' +
                  'onclick="var c=document.getElementById(\'kc-cart\');c.addLine(event);document.getElementById(\'kc-quick\').close();c.showModal();" ' +
                  'shopify-attr--disabled="!product.selectedOrFirstAvailableVariant.availableForSale">' + esc(TEXT.addToCart) + '</button>' +
                '<a class="kc-qv__link" shopify-attr--href="product.onlineStoreUrl"' + target + '>' + esc(TEXT.viewDetails) + ' &rarr;</a>' +
              '</div>' +
            '</div>' +
          '</template>' +
          '<div shopify-loading-placeholder class="kc-qv__loading">' + esc(TEXT.loading) + '</div>' +
        '</shopify-context>';
      // Close when clicking the dark backdrop
      dialog.addEventListener('click', function (e) {
        if (e.target === dialog) dialog.close();
      });
      document.body.appendChild(dialog);
    }
  }

  // ------------------------------------------------------------------
  // Build one carousel
  // ------------------------------------------------------------------
  function build(el) {
    if (el.getAttribute('data-kc-ready')) return;
    el.setAttribute('data-kc-ready', 'true');

    var d = el.dataset;
    var collection = (d.collection || 'new-arrivals').replace(/[^a-z0-9-]/gi, '');
    var count = Math.min(Math.max(parseInt(d.count, 10) || 8, 1), 24);
    var country = (d.country || 'NP').replace(/[^a-z]/gi, '').toUpperCase().slice(0, 2) || 'NP';
    var newTab = d.newTab === 'true';
    var target = newTab ? ' target="_blank" rel="noopener"' : '';
    var buttonText = d.button || 'Choose size';
    var viewAll = safeUrl(d.viewAll);
    var accent = /^#[0-9a-f]{3,8}$/i.test(d.accent || '') ? d.accent : '';
    var id = 'kc' + (counter++);

    addSharedElements(country, newTab);

    var skeleton = '';
    for (var i = 0; i < 4; i++) skeleton += '<div class="kc__skeleton"><i></i><i></i><i></i></div>';

    el.innerHTML =
      '<section class="kc" id="' + id + '"' + (accent ? ' style="--kc-accent:' + accent + '"' : '') + ' aria-roledescription="carousel"' + (d.heading ? ' aria-label="' + esc(d.heading) + '"' : '') + '>' +
        '<div class="kc__head">' +
          '<h2 class="kc__title">' + esc(d.heading || '') + '</h2>' +
          '<div class="kc__tools">' +
            '<a class="kc__all"' + (viewAll ? ' href="' + esc(viewAll) + '"' + target : ' hidden') + '>' + esc(d.viewAllText || 'View all') + '</a>' +
            '<div class="kc__arrows" hidden>' +
              '<button type="button" class="kc__arrow" data-dir="-1" aria-label="Previous products" disabled>' +
                '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>' +
              '</button>' +
              '<button type="button" class="kc__arrow" data-dir="1" aria-label="Next products">' +
                '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<shopify-context type="collection" handle="' + collection + '">' +
          '<template>' +
            '<div class="kc__track">' +
              '<shopify-list-context type="product" query="collection.products" first="' + count + '">' +
                '<template>' +
                  '<article class="kc__card">' +
                    '<a class="kc__media" shopify-attr--href="product.onlineStoreUrl"' + target + ' tabindex="-1">' +
                      '<shopify-media query="product.selectedOrFirstAvailableVariant.image" width="600" height="600"></shopify-media>' +
                      '<span class="kc__badge" shopify-attr--hidden="product.availableForSale">Sold out</span>' +
                    '</a>' +
                    '<div class="kc__info">' +
                      '<a class="kc__name" shopify-attr--href="product.onlineStoreUrl"' + target + '><shopify-data query="product.title"></shopify-data></a>' +
                      '<p class="kc__price"><shopify-money query="product.priceRange.minVariantPrice"></shopify-money></p>' +
                    '</div>' +
                    '<button type="button" class="kc__btn" ' +
                      'onclick="document.getElementById(\'kc-quick-context\').update(event);document.getElementById(\'kc-quick\').showModal();">' +
                      esc(buttonText) +
                    '</button>' +
                  '</article>' +
                '</template>' +
              '</shopify-list-context>' +
            '</div>' +
          '</template>' +
          '<div shopify-loading-placeholder class="kc__track">' + skeleton + '</div>' +
        '</shopify-context>' +
      '</section>';

    // Apply the accent colour to the shared popup too
    if (accent) {
      var qv = document.getElementById('kc-quick');
      if (qv) qv.style.setProperty('--kc-accent', accent);
    }

    wireArrows(el);
  }

  // ------------------------------------------------------------------
  // Arrow buttons: scroll one "page", disable at the ends, hide if not needed
  // ------------------------------------------------------------------
  function wireArrows(el) {
    var wrap = el.querySelector('.kc__arrows');
    var prev = el.querySelector('.kc__arrow[data-dir="-1"]');
    var next = el.querySelector('.kc__arrow[data-dir="1"]');
    var bound = null;

    function track() { return el.querySelector('.kc__track:not([shopify-loading-placeholder])'); }

    function sync() {
      var t = track();
      if (!t) return;
      var max = t.scrollWidth - t.clientWidth;
      wrap.hidden = max <= 2;
      prev.disabled = t.scrollLeft <= 2;
      next.disabled = t.scrollLeft >= max - 2;
    }

    function bind() {
      var t = track();
      if (!t || t === bound) return;
      bound = t;
      t.addEventListener('scroll', sync, { passive: true });
      window.addEventListener('resize', sync);
      sync();
    }

    [prev, next].forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = track();
        if (t) t.scrollBy({ left: t.clientWidth * 0.9 * Number(btn.dataset.dir), behavior: 'smooth' });
      });
    });

    // Cards render asynchronously: watch for them, then bind and sync
    var mo = new MutationObserver(function () { bind(); sync(); });
    mo.observe(el, { childList: true, subtree: true });
    bind();
  }

  // ------------------------------------------------------------------
  // Start: build existing placeholders and any added later
  // ------------------------------------------------------------------
  function scan(root) {
    var nodes = (root || document).querySelectorAll('[data-kc-carousel]:not([data-kc-ready])');
    if (!nodes.length) return;
    loadLibrary();
    addStyles();
    Array.prototype.forEach.call(nodes, build);
  }

  function init() {
    scan(document);
    // Page builders and popups can add placeholders after load
    new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var n = added[j];
          if (n.nodeType !== 1) continue;
          if ((n.matches && n.matches('[data-kc-carousel]')) || (n.querySelector && n.querySelector('[data-kc-carousel]'))) {
            scan(document);
            return;
          }
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
