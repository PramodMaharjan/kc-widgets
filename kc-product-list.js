/*!
 * Kick Culture: simple product list widget
 * Built with Shopify Storefront Web Components.
 *
 * HOW TO USE ON ANY WEBSITE
 * 1. Put a placeholder where the list should appear:
 *      <div data-kc-products data-collection="best-sellers" data-heading="Best Sellers" data-count="8"></div>
 * 2. Load this script once per page:
 *      <script src="https://pramodmaharjan.github.io/kc-widgets/kc-product-list.js" defer></script>
 *
 * Options on the <div>:
 *   data-collection  collection handle      (default: best-sellers)
 *   data-heading     heading text           (optional)
 *   data-count       number of products     (default: 8)
 */
(function () {
  // ---------------------------------------------------------------
  // 1. Settings: the root store and its public Headless token
  // ---------------------------------------------------------------
  var STORE = 'https://kick-culture-0ywrgyzr.myshopify.com';
  var TOKEN = 'f205616bd45427a5df5f3a447dc735f3';

  // Opening tag for our store. Each list, the popup and the cart are placed inside one,
  // so they always use Kick Culture's store, even on another Shopify store's website.
  function storeOpen() {
    return '<shopify-store store-domain="' + STORE + '" public-access-token="' + TOKEN + '" country="NP" language="en">';
  }

  // ---------------------------------------------------------------
  // 2. Load Shopify's Web Components library (once)
  // ---------------------------------------------------------------
  function loadShopifyLibrary() {
    var script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://cdn.shopify.com/storefront/web-components.js';
    document.head.appendChild(script);
  }

  // ---------------------------------------------------------------
  // 3. Add the parts every list shares (once per page):
  //    store connection, size popup and cart
  // ---------------------------------------------------------------
  function addSharedParts() {
    var html =
      // Everything sits inside our own <shopify-store>. If the host page is itself a
      // Shopify store, it has its own <shopify-store>, and un-nested parts would read from it.
      storeOpen() +

      // Size popup: empty until a "Choose size" button sends a product to it
      '<dialog id="kc-popup" class="kc-popup">' +
        '<button class="kc-close" onclick="this.closest(\'dialog\').close()">Close</button>' +
        '<shopify-context id="kc-product" type="product" wait-for-update>' +
          '<template>' +
            '<div class="kc-popup-body">' +
              '<shopify-media query="product.selectedOrFirstAvailableVariant.image" width="500" height="500"></shopify-media>' +
              '<div class="kc-popup-info">' +
                '<h3 class="kc-popup-title"><shopify-data query="product.title"></shopify-data></h3>' +
                '<p class="kc-price"><shopify-money query="product.selectedOrFirstAvailableVariant.price"></shopify-money></p>' +
                '<shopify-variant-selector></shopify-variant-selector>' +
                '<button class="kc-btn kc-btn-solid" ' +
                  'onclick="var cart = document.getElementById(\'kc-cart\'); cart.addLine(event); document.getElementById(\'kc-popup\').close(); cart.showModal();" ' +
                  'shopify-attr--disabled="!product.selectedOrFirstAvailableVariant.availableForSale">Add to cart</button>' +
                '<a class="kc-link" shopify-attr--href="product.onlineStoreUrl">View full details</a>' +
              '</div>' +
            '</div>' +
          '</template>' +
          '<p shopify-loading-placeholder class="kc-loading">Loading…</p>' +
        '</shopify-context>' +
      '</dialog>' +

      // Cart (Shopify draws it)
      '<shopify-cart id="kc-cart"></shopify-cart>' +
      '</shopify-store>';

    var wrapper = document.createElement('div');
    wrapper.innerHTML = html;
    document.body.appendChild(wrapper);
  }

  // ---------------------------------------------------------------
  // 4. Build one product list inside a placeholder <div>
  // ---------------------------------------------------------------
  function buildList(el) {
    // Read options (only safe characters allowed)
    var collection = (el.getAttribute('data-collection') || 'best-sellers').replace(/[^a-z0-9-]/gi, '');
    var count = parseInt(el.getAttribute('data-count'), 10) || 8;

    el.innerHTML =
      '<section class="kc-list">' +
        '<h2 class="kc-heading"></h2>' +
        storeOpen() +
        '<shopify-context type="collection" handle="' + collection + '">' +
          '<template>' +
            '<div class="kc-grid">' +
              '<shopify-list-context type="product" query="collection.products" first="' + count + '">' +
                '<template>' +
                  '<div class="kc-card">' +
                    '<a class="kc-image" shopify-attr--href="product.onlineStoreUrl">' +
                      '<shopify-media query="product.selectedOrFirstAvailableVariant.image" width="400" height="400"></shopify-media>' +
                    '</a>' +
                    '<a class="kc-title" shopify-attr--href="product.onlineStoreUrl"><shopify-data query="product.title"></shopify-data></a>' +
                    '<p class="kc-price"><shopify-money query="product.selectedOrFirstAvailableVariant.price"></shopify-money></p>' +
                    '<button class="kc-btn" ' +
                      'onclick="document.getElementById(\'kc-product\').update(event); document.getElementById(\'kc-popup\').showModal();">Choose size</button>' +
                  '</div>' +
                '</template>' +
              '</shopify-list-context>' +
            '</div>' +
          '</template>' +
          '<p shopify-loading-placeholder class="kc-loading">Loading products…</p>' +
        '</shopify-context>' +
        '</shopify-store>' +
      '</section>';

    // Heading set as plain text (safe), hidden if empty
    var heading = el.querySelector('.kc-heading');
    heading.textContent = el.getAttribute('data-heading') || '';
    if (!heading.textContent) heading.remove();
  }

  // ---------------------------------------------------------------
  // 5. Styles (all class names start with "kc-")
  // ---------------------------------------------------------------
  function addStyles() {
    var style = document.createElement('style');
    style.textContent =
      '.kc-list{max-width:1200px;margin:0 auto;padding:40px 16px;color:#111;font-family:inherit;box-sizing:border-box}' +
      '.kc-heading{margin:0 0 24px;font-size:28px;line-height:1.2}' +
      '.kc-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:24px}' +
      '.kc-grid shopify-list-context{display:contents}' +
      '.kc-card{display:flex;flex-direction:column;gap:8px}' +
      '.kc-image{display:block;aspect-ratio:1/1;overflow:hidden;border-radius:12px;background:#f4f4f4}' +
      '.kc-image img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.kc-title{font-size:15px;font-weight:600;color:#111;text-decoration:none}' +
      '.kc-title:hover{text-decoration:underline}' +
      '.kc-price{margin:0;font-size:14px;color:#555}' +
      '.kc-btn{margin-top:auto;padding:12px;border:1px solid #111;border-radius:8px;background:#fff;color:#111;font:inherit;font-weight:600;cursor:pointer}' +
      '.kc-btn:hover,.kc-btn-solid{background:#111;color:#fff}' +
      '.kc-btn[disabled]{opacity:.4;cursor:not-allowed}' +
      '.kc-loading{color:#777}' +
      '.kc-popup{width:min(800px,calc(100% - 32px));padding:24px;border:0;border-radius:16px;color:#111;box-sizing:border-box}' +
      '.kc-popup::backdrop{background:rgba(0,0,0,.5)}' +
      '.kc-close{float:right;padding:6px 12px;border:1px solid #ddd;border-radius:8px;background:#fff;color:#111;cursor:pointer}' +
      '.kc-popup-body{display:grid;grid-template-columns:1fr 1fr;gap:24px;clear:both;padding-top:12px}' +
      '.kc-popup-body img{width:100%;border-radius:12px;display:block}' +
      '.kc-popup-info{display:flex;flex-direction:column;gap:16px}' +
      '.kc-popup-title{margin:0;font-size:22px}' +
      '.kc-link{font-size:14px;color:#111}' +
      '@media (max-width:900px){.kc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
      '@media (max-width:600px){.kc-popup-body{grid-template-columns:1fr}}';
    document.head.appendChild(style);
  }

  // ---------------------------------------------------------------
  // 6. Start: find all placeholders and build them
  // ---------------------------------------------------------------
  function start() {
    var placeholders = document.querySelectorAll('[data-kc-products]');
    if (placeholders.length === 0) return;

    loadShopifyLibrary();
    addStyles();
    addSharedParts();
    placeholders.forEach(buildList);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
