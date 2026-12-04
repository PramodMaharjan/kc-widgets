/*!
 * Kick Culture product carousel widget
 * Built with Shopify Storefront Web Components.
 * Shows products from the Kick Culture root store on any website.
 *
 * Embed on any site:
 *   <div data-kc-carousel
 *        data-collection="new-arrivals"
 *        data-count="8"
 *        data-heading="Kick Culture New Arrivals"
 *        data-button="Add to cart"
 *        data-country="NP"></div>
 *   <script src="https://YOUR-HOST/kc-carousel.js" defer></script>
 */
(function () {
  // ------------------------------------------------------------------
  // Root store settings: change these in one place
  // ------------------------------------------------------------------
  var ROOT_STORE = 'https://kick-culture-0ywrgyzr.myshopify.com';
  var PUBLIC_TOKEN = 'f205616bd45427a5df5f3a447dc735f3'; // from the Headless sales channel (public token only)

  // ------------------------------------------------------------------
  // Load Shopify Storefront Web Components once per page
  // ------------------------------------------------------------------
  if (!document.querySelector('script[data-kc-swc]')) {
    var s = document.createElement('script');
    s.src = 'https://cdn.shopify.com/storefront/web-components.js';
    s.setAttribute('data-kc-swc', '');
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------
  // Styles, added once (kc- prefix avoids clashes with the host site's CSS)
  // ------------------------------------------------------------------
  if (!document.getElementById('kc-carousel-css')) {
    var css = document.createElement('style');
    css.id = 'kc-carousel-css';
    css.textContent = [
      '.kc{padding:40px 0;font-family:inherit}',
      '.kc__head{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px}',
      '.kc__title{margin:0}',
      '.kc__arrows{display:flex;gap:8px}',
      '.kc__arrow{width:44px;height:44px;border-radius:50%;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer;font-size:18px}',
      '.kc__track{display:flex;gap:20px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:12px}',
      '.kc__track shopify-list-context{display:contents}',
      '.kc__card{flex:0 0 280px;scroll-snap-align:start;display:flex;flex-direction:column;gap:10px}',
      '.kc__media{aspect-ratio:1;overflow:hidden;border-radius:12px;background:#f3f3f3}',
      '.kc__media img{width:100%;height:100%;object-fit:cover}',
      '.kc__name{font-size:16px;margin:4px 0 0}',
      '.kc__price{font-weight:600}',
      '.kc__btn{margin-top:auto;padding:12px 16px;border:0;border-radius:8px;background:#111;color:#fff;cursor:pointer}',
      '.kc__btn[disabled]{opacity:.4;cursor:not-allowed}',
      '@media (max-width:749px){.kc__card{flex-basis:75%}.kc__arrows{display:none}}'
    ].join('');
    document.head.appendChild(css);
  }

  // ------------------------------------------------------------------
  // Build every widget placeholder on the page
  // ------------------------------------------------------------------
  function build(el, i) {
    if (el.getAttribute('data-kc-ready')) return;
    el.setAttribute('data-kc-ready', 'true');

    // Sanitise values coming from data attributes
    var collection = (el.dataset.collection || 'new-arrivals').replace(/[^a-z0-9-]/gi, '');
    var count = Math.min(Math.max(parseInt(el.dataset.count, 10) || 8, 1), 24);
    var country = (el.dataset.country || 'NP').replace(/[^A-Z]/gi, '').toUpperCase().slice(0, 2);
    var label = el.dataset.button || 'Add to cart';
    var id = 'kc' + i;

    el.innerHTML =
      '<div class="kc">' +
        '<div class="kc__head"><h2 class="kc__title"></h2>' +
          '<div class="kc__arrows">' +
            '<button type="button" class="kc__arrow" aria-label="Previous products" data-dir="-1">&larr;</button>' +
            '<button type="button" class="kc__arrow" aria-label="Next products" data-dir="1">&rarr;</button>' +
          '</div>' +
        '</div>' +
        '<shopify-store id="' + id + '-store" store-domain="' + ROOT_STORE + '"' +
          (PUBLIC_TOKEN && PUBLIC_TOKEN.indexOf('YOUR_') !== 0 ? ' public-access-token="' + PUBLIC_TOKEN + '"' : '') +
          ' country="' + country + '"></shopify-store>' +
        '<shopify-context type="collection" handle="' + collection + '"><template>' +
          '<div class="kc__track" id="' + id + '-track">' +
            '<shopify-list-context type="product" query="collection.products" first="' + count + '"><template>' +
              '<div class="kc__card">' +
                '<div class="kc__media"><shopify-media query="product.selectedOrFirstAvailableVariant.image" width="600" height="600"></shopify-media></div>' +
                '<h3 class="kc__name"><shopify-data query="product.title"></shopify-data></h3>' +
                '<div class="kc__price"><shopify-money query="product.selectedOrFirstAvailableVariant.price"></shopify-money></div>' +
                '<shopify-variant-selector></shopify-variant-selector>' +
                '<button type="button" class="kc__btn" ' +
                  'onclick="document.getElementById(\'' + id + '-cart\').addLine(event).showModal();" ' +
                  'shopify-attr--disabled="!product.selectedOrFirstAvailableVariant.availableForSale"></button>' +
              '</div>' +
            '</template></shopify-list-context>' +
          '</div>' +
        '</template></shopify-context>' +
        '<shopify-cart id="' + id + '-cart"></shopify-cart>' +
      '</div>';

    // Text set safely (no HTML injection from data attributes)
    el.querySelector('.kc__title').textContent = el.dataset.heading || '';

    // The button sits inside a <template>, so set its label in the template content
    var tpl = el.querySelector('shopify-list-context template');
    if (tpl && tpl.content) {
      var btn = tpl.content.querySelector('.kc__btn');
      if (btn) btn.textContent = label;
    }

    // Arrow buttons scroll the track
    el.querySelectorAll('.kc__arrow').forEach(function (arrow) {
      arrow.addEventListener('click', function () {
        var track = document.getElementById(id + '-track');
        if (track) track.scrollBy({ left: 320 * Number(arrow.dataset.dir), behavior: 'smooth' });
      });
    });
  }

  function init() {
    document.querySelectorAll('[data-kc-carousel]').forEach(build);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
