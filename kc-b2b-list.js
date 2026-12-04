/*!
 * Kick Culture: product list with B2B (wholesale) prices
 *
 * Retail visitors see normal prices.
 * A B2B buyer who logs in sees their company's catalog prices, and the cart
 * and checkout use those prices too.
 *
 * HOW TO USE
 *   <div data-kc-b2b-list data-collection="best-sellers" data-heading="Best Sellers" data-count="8"></div>
 *   <script src="https://pramodmaharjan.github.io/kc-widgets/kc-b2b-list.js" defer></script>
 *
 * The page URL must be added in Shopify:
 *   Headless > Kick Culture Headless > Customer Account API > Application setup
 *   - Callback URL:       the exact page URL, e.g. https://pramodmaharjan.github.io/kc-widgets/b2b-demo.html
 *   - JavaScript origin:  https://pramodmaharjan.github.io
 *   - Logout URL:         the same page URL
 */
(function () {
  'use strict';

  // ------------------------------------------------------------------
  // 1. Settings
  // ------------------------------------------------------------------
  var CONFIG = {
    store: 'https://kick-culture-0ywrgyzr.myshopify.com',
    storefrontToken: 'f205616bd45427a5df5f3a447dc735f3', // public Headless token
    clientId: 'e732087c-bc47-4dfc-80b9-e96a7714129f',     // Customer Account API client ID (public client)
    shopId: '77179453605',
    apiVersion: '2026-10',
    country: 'NP'
  };

  var AUTH_BASE = 'https://shopify.com/authentication/' + CONFIG.shopId;
  var ENDPOINTS = {
    authorize: AUTH_BASE + '/oauth/authorize',
    token: AUTH_BASE + '/oauth/token',
    logout: AUTH_BASE + '/logout',
    customerApi: 'https://shopify.com/' + CONFIG.shopId + '/account/customer/api/' + CONFIG.apiVersion + '/graphql',
    storefrontApi: CONFIG.store + '/api/' + CONFIG.apiVersion + '/graphql.json'
  };

  var KEYS = { session: 'kcb_session', pkce: 'kcb_pkce', cart: 'kcb_cart', idToken: 'kcb_id_token' };

  // ------------------------------------------------------------------
  // 2. Small helpers
  // ------------------------------------------------------------------
  function store(key, value) {
    try {
      if (value === undefined) return JSON.parse(sessionStorage.getItem(key) || 'null');
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(value));
    } catch (e) { return null; }
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function money(m) {
    if (!m) return '';
    try {
      return new Intl.NumberFormat('en', { style: 'currency', currency: m.currencyCode }).format(Number(m.amount));
    } catch (e) { return m.currencyCode + ' ' + m.amount; }
  }

  function pageUrl() { return location.origin + location.pathname; }

  function session() { return store(KEYS.session); }

  function buyerIdentity() {
    var s = session();
    return s ? { customerAccessToken: s.customerAccessToken, companyLocationId: s.companyLocationId } : null;
  }

  // ------------------------------------------------------------------
  // 3. API calls
  // ------------------------------------------------------------------
  function storefront(query, variables) {
    return fetch(ENDPOINTS.storefrontApi, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': CONFIG.storefrontToken },
      body: JSON.stringify({ query: query, variables: variables || {} })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.errors) throw new Error('Storefront API: ' + j.errors.map(function (e) { return e.message; }).join('; '));
      return j.data;
    });
  }

  function customerApi(accessToken, query) {
    return fetch(ENDPOINTS.customerApi, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: accessToken },
      body: JSON.stringify({ query: query })
    }).then(function (r) {
      if (!r.ok) throw new Error('Customer Account API returned ' + r.status);
      return r.json();
    }).then(function (j) {
      if (j.errors) throw new Error('Customer Account API: ' + j.errors.map(function (e) { return e.message; }).join('; '));
      return j.data;
    });
  }

  // ------------------------------------------------------------------
  // 4. B2B login (Customer Account API, public client with PKCE)
  // ------------------------------------------------------------------
  function randomString(bytes) {
    var a = new Uint8Array(bytes);
    crypto.getRandomValues(a);
    return base64url(a);
  }

  function base64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function login() {
    var verifier = randomString(32);
    var state = randomString(16);
    var nonce = randomString(16);
    store(KEYS.pkce, { verifier: verifier, state: state });

    crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)).then(function (hash) {
      var params = new URLSearchParams({
        client_id: CONFIG.clientId,
        scope: 'openid email customer-account-api:full',
        response_type: 'code',
        redirect_uri: pageUrl(),
        state: state,
        nonce: nonce,
        code_challenge: base64url(new Uint8Array(hash)),
        code_challenge_method: 'S256'
      });
      location.href = ENDPOINTS.authorize + '?' + params.toString();
    });
  }

  function logout() {
    var s = session();
    var idToken = (s && s.idToken) || store(KEYS.idToken);
    store(KEYS.session, null);
    store(KEYS.cart, null);
    store(KEYS.idToken, null);
    if (idToken) {
      location.href = ENDPOINTS.logout + '?' + new URLSearchParams({
        id_token_hint: idToken,
        post_logout_redirect_uri: pageUrl()
      }).toString();
    } else {
      location.reload();
    }
  }

  // Runs when Shopify sends the buyer back with ?code=...&state=...
  function handleLoginReturn() {
    var q = new URLSearchParams(location.search);
    var code = q.get('code');
    if (!code) return Promise.resolve();

    var pkce = store(KEYS.pkce);
    store(KEYS.pkce, null);
    history.replaceState(null, '', pageUrl() + location.hash); // remove ?code from the address bar
    if (!pkce || pkce.state !== q.get('state')) return Promise.reject(new Error('Login could not be verified. Please try again.'));

    var tokens;
    // a) Exchange the one-time code for tokens
    return fetch(ENDPOINTS.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: CONFIG.clientId,
        redirect_uri: pageUrl(),
        code: code,
        code_verifier: pkce.verifier
      }).toString()
    }).then(function (r) {
      if (!r.ok) throw new Error('Login token request failed (' + r.status + ')');
      return r.json();
    }).then(function (t) {
      tokens = t;
      store(KEYS.idToken, tokens.id_token || null); // lets the buyer sign out even if the company check fails
      // b) Find the buyer's company location
      return customerApi(tokens.access_token,
        '{ customer { emailAddress { emailAddress } companyContacts(first: 5) { nodes { company { name locations(first: 5) { nodes { id name } } } locations(first: 5) { nodes { id name } } } } } }');
    }).then(function (data) {
      var email = data.customer.emailAddress ? data.customer.emailAddress.emailAddress : 'unknown email';
      var contacts = data.customer.companyContacts.nodes;
      var contact = contacts[0];
      // Locations the buyer has a role in: from the company, or from the contact itself
      var location0 = contact && (contact.company.locations.nodes[0] || contact.locations.nodes[0]);
      if (!contact) throw new Error('Logged in as ' + email + ', but this account is not a contact of any B2B company. Log out and sign in with the buyer email linked to the company.');
      if (!location0) throw new Error('Logged in as ' + email + ' (' + contact.company.name + '), but no company location with a role was found for this buyer.');

      // c) Get a Storefront customer token for wholesale prices and carts
      return customerApi(tokens.access_token,
        'mutation { storefrontCustomerAccessTokenCreate { customerAccessToken userErrors { field message } } }')
        .then(function (d) {
          var res = d.storefrontCustomerAccessTokenCreate;
          if (res.userErrors && res.userErrors.length) throw new Error(res.userErrors[0].message);
          store(KEYS.session, {
            customerAccessToken: res.customerAccessToken,
            companyLocationId: location0.id,
            companyName: contact.company.name,
            locationName: location0.name,
            email: data.customer.emailAddress ? data.customer.emailAddress.emailAddress : '',
            idToken: tokens.id_token
          });
          store(KEYS.cart, null); // start a fresh wholesale cart
        });
    });
  }

  // ------------------------------------------------------------------
  // 5. Products (prices depend on who is logged in)
  // ------------------------------------------------------------------
  var PRODUCT_FIELDS =
    'id title onlineStoreUrl availableForSale featuredImage { url altText } ' +
    'options { name optionValues { name } } ' +
    'variants(first: 100) { nodes { id availableForSale price { amount currencyCode } selectedOptions { name value } image { url altText } } }';

  function loadProducts(handle, count, asBuyer) {
    var b = asBuyer ? buyerIdentity() : null;
    var query =
      'query ($handle: String!, $count: Int!, $country: CountryCode' + (b ? ', $buyer: BuyerInput!' : '') + ') ' +
      '@inContext(country: $country' + (b ? ', buyer: $buyer' : '') + ') { ' +
      'collection(handle: $handle) { products(first: $count) { nodes { ' + PRODUCT_FIELDS + ' } } } }';
    var vars = { handle: handle, count: count, country: CONFIG.country };
    if (b) vars.buyer = b;
    return storefront(query, vars).then(function (d) {
      if (!d.collection) throw new Error('Collection "' + handle + '" was not found.');
      return d.collection.products.nodes;
    });
  }

  function lowestPrice(product) {
    var prices = product.variants.nodes.map(function (v) { return v.price; });
    prices.sort(function (a, b) { return Number(a.amount) - Number(b.amount); });
    return prices[0];
  }

  // ------------------------------------------------------------------
  // 6. Cart (created with the buyer's identity when logged in)
  // ------------------------------------------------------------------
  var CART_FIELDS =
    'id checkoutUrl totalQuantity cost { subtotalAmount { amount currencyCode } } ' +
    'lines(first: 50) { nodes { id quantity cost { totalAmount { amount currencyCode } } ' +
    'merchandise { ... on ProductVariant { title image { url } product { title } } } } }';

  function cartRequest(query, vars, field) {
    return storefront(query, vars).then(function (d) {
      var res = d[field];
      if (res.userErrors && res.userErrors.length) throw new Error(res.userErrors[0].message);
      store(KEYS.cart, res.cart.id);
      return res.cart;
    });
  }

  function addToCart(variantId, quantity) {
    var line = { merchandiseId: variantId, quantity: quantity };
    var cartId = store(KEYS.cart);
    if (cartId) {
      return cartRequest(
        'mutation ($id: ID!, $lines: [CartLineInput!]!) { cartLinesAdd(cartId: $id, lines: $lines) { cart { ' + CART_FIELDS + ' } userErrors { message } } }',
        { id: cartId, lines: [line] }, 'cartLinesAdd'
      ).catch(function () { store(KEYS.cart, null); return addToCart(variantId, quantity); });
    }
    var input = { lines: [line] };
    var b = buyerIdentity();
    if (b) input.buyerIdentity = b;
    return cartRequest(
      'mutation ($input: CartInput!) { cartCreate(input: $input) { cart { ' + CART_FIELDS + ' } userErrors { message } } }',
      { input: input }, 'cartCreate'
    );
  }

  function updateLine(lineId, quantity) {
    var cartId = store(KEYS.cart);
    if (quantity < 1) {
      return cartRequest(
        'mutation ($id: ID!, $ids: [ID!]!) { cartLinesRemove(cartId: $id, lineIds: $ids) { cart { ' + CART_FIELDS + ' } userErrors { message } } }',
        { id: cartId, ids: [lineId] }, 'cartLinesRemove');
    }
    return cartRequest(
      'mutation ($id: ID!, $lines: [CartLineUpdateInput!]!) { cartLinesUpdate(cartId: $id, lines: $lines) { cart { ' + CART_FIELDS + ' } userErrors { message } } }',
      { id: cartId, lines: [{ id: lineId, quantity: quantity }] }, 'cartLinesUpdate');
  }

  function loadCart() {
    var cartId = store(KEYS.cart);
    if (!cartId) return Promise.resolve(null);
    return storefront('query ($id: ID!) { cart(id: $id) { ' + CART_FIELDS + ' } }', { id: cartId })
      .then(function (d) { if (!d.cart) store(KEYS.cart, null); return d.cart; });
  }

  // ------------------------------------------------------------------
  // 7. Shared page parts: product popup, cart panel, cart button
  // ------------------------------------------------------------------
  var ui = {};
  var loginError = '';

  function addSharedParts() {
    var wrap = document.createElement('div');
    wrap.innerHTML =
      '<dialog class="kcb-dialog" id="kcb-popup"><div class="kcb-popup"></div></dialog>' +
      '<dialog class="kcb-dialog kcb-cart" id="kcb-cart"><div class="kcb-cart-body"></div></dialog>' +
      '<button type="button" class="kcb-cart-btn" hidden>Cart (<span>0</span>)</button>';
    document.body.appendChild(wrap);
    ui.popup = wrap.querySelector('#kcb-popup');
    ui.cart = wrap.querySelector('#kcb-cart');
    ui.cartBtn = wrap.querySelector('.kcb-cart-btn');
    ui.cartBtn.addEventListener('click', function () { renderCart(); ui.cart.showModal(); });
    [ui.popup, ui.cart].forEach(function (d) {
      d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    });
  }

  function updateCartButton(cart) {
    var n = cart ? cart.totalQuantity : 0;
    ui.cartBtn.hidden = n === 0;
    ui.cartBtn.querySelector('span').textContent = n;
  }

  // Product popup: choose options and quantity, then add to cart
  function openProduct(product, retailPrices) {
    var chosen = {};
    var first = product.variants.nodes.filter(function (v) { return v.availableForSale; })[0] || product.variants.nodes[0];
    first.selectedOptions.forEach(function (o) { chosen[o.name] = o.value; });

    function current() {
      return product.variants.nodes.filter(function (v) {
        return v.selectedOptions.every(function (o) { return chosen[o.name] === o.value; });
      })[0];
    }

    function draw() {
      var v = current();
      var img = (v && v.image) || product.featuredImage;
      var retail = v && retailPrices[v.id];
      var b2b = !!session();
      var html =
        '<button type="button" class="kcb-close" data-close>Close</button>' +
        '<div class="kcb-popup-grid">' +
          '<div class="kcb-popup-img">' + (img ? '<img src="' + esc(img.url) + '" alt="' + esc(img.altText || product.title) + '">' : '') + '</div>' +
          '<div class="kcb-popup-info">' +
            '<h3>' + esc(product.title) + '</h3>' +
            '<p class="kcb-price">' + (v ? esc(money(v.price)) : 'Unavailable') +
              (b2b ? ' <span class="kcb-badge">Wholesale</span>' : '') +
              (b2b && retail && retail.amount !== v.price.amount ? ' <s class="kcb-retail">' + esc(money(retail)) + '</s>' : '') +
            '</p>';
      product.options.forEach(function (opt) {
        html += '<div class="kcb-option"><span class="kcb-option-name">' + esc(opt.name) + '</span><div class="kcb-values">';
        opt.optionValues.forEach(function (val) {
          html += '<button type="button" class="kcb-value' + (chosen[opt.name] === val.name ? ' is-on' : '') +
            '" data-opt="' + esc(opt.name) + '" data-val="' + esc(val.name) + '">' + esc(val.name) + '</button>';
        });
        html += '</div></div>';
      });
      html +=
            '<label class="kcb-qty">Quantity <input type="number" min="1" value="1"></label>' +
            '<button type="button" class="kcb-btn kcb-btn-solid" data-add' + (v && v.availableForSale ? '' : ' disabled') + '>' +
              (v && v.availableForSale ? 'Add to cart' : 'Sold out') + '</button>' +
            '<p class="kcb-msg" role="status"></p>' +
            (product.onlineStoreUrl ? '<a class="kcb-link" href="' + esc(product.onlineStoreUrl) + '">View full details</a>' : '') +
          '</div>' +
        '</div>';
      ui.popup.querySelector('.kcb-popup').innerHTML = html;
    }

    ui.popup.querySelector('.kcb-popup').onclick = function (e) {
      var t = e.target;
      if (t.hasAttribute('data-close')) return ui.popup.close();
      if (t.hasAttribute('data-opt')) { chosen[t.getAttribute('data-opt')] = t.getAttribute('data-val'); return draw(); }
      if (t.hasAttribute('data-add')) {
        var v = current();
        var qty = Math.max(1, parseInt(ui.popup.querySelector('.kcb-qty input').value, 10) || 1);
        var msg = ui.popup.querySelector('.kcb-msg');
        t.disabled = true;
        msg.textContent = 'Adding…';
        addToCart(v.id, qty).then(function (cart) {
          updateCartButton(cart);
          ui.popup.close();
          renderCart(cart);
          ui.cart.showModal();
        }).catch(function (err) {
          msg.textContent = err.message;
          t.disabled = false;
        });
      }
    };

    draw();
    ui.popup.showModal();
  }

  // Cart panel
  function renderCart(cart) {
    var body = ui.cart.querySelector('.kcb-cart-body');
    if (cart === undefined) {
      body.innerHTML = '<p>Loading cart…</p>';
      return loadCart().then(renderCart).catch(function (e) { body.textContent = e.message; });
    }
    updateCartButton(cart);
    var s = session();
    var html = '<button type="button" class="kcb-close" data-close>Close</button><h3>Your cart</h3>' +
      (s ? '<p class="kcb-note">Wholesale prices for ' + esc(s.companyName) + '</p>' : '');
    if (!cart || !cart.lines.nodes.length) {
      html += '<p>Your cart is empty.</p>';
    } else {
      cart.lines.nodes.forEach(function (l) {
        var m = l.merchandise;
        html += '<div class="kcb-line">' +
          (m.image ? '<img src="' + esc(m.image.url) + '" alt="">' : '<span></span>') +
          '<div><strong>' + esc(m.product.title) + '</strong><br><small>' + esc(m.title) + '</small>' +
            '<div class="kcb-line-qty">' +
              '<button type="button" data-line="' + esc(l.id) + '" data-q="' + (l.quantity - 1) + '" aria-label="Decrease">−</button>' +
              '<span>' + l.quantity + '</span>' +
              '<button type="button" data-line="' + esc(l.id) + '" data-q="' + (l.quantity + 1) + '" aria-label="Increase">+</button>' +
            '</div></div>' +
          '<span>' + esc(money(l.cost.totalAmount)) + '</span>' +
        '</div>';
      });
      html += '<p class="kcb-subtotal"><span>Subtotal</span><strong>' + esc(money(cart.cost.subtotalAmount)) + '</strong></p>' +
        '<a class="kcb-btn kcb-btn-solid kcb-checkout" href="' + esc(cart.checkoutUrl) + '">Checkout</a>';
    }
    body.innerHTML = html;
    body.onclick = function (e) {
      var t = e.target;
      if (t.hasAttribute('data-close')) return ui.cart.close();
      if (t.hasAttribute('data-line')) {
        t.disabled = true;
        updateLine(t.getAttribute('data-line'), parseInt(t.getAttribute('data-q'), 10))
          .then(renderCart).catch(function (err) { alertInline(body, err.message); });
      }
    };
  }

  function alertInline(el, text) {
    var p = document.createElement('p');
    p.className = 'kcb-error';
    p.textContent = text;
    el.appendChild(p);
  }

  // ------------------------------------------------------------------
  // 8. Build one list
  // ------------------------------------------------------------------
  function buildList(el) {
    var handle = (el.getAttribute('data-collection') || 'best-sellers').replace(/[^a-z0-9-]/gi, '');
    var count = Math.min(Math.max(parseInt(el.getAttribute('data-count'), 10) || 8, 1), 50);
    var s = session();

    el.innerHTML =
      '<section class="kcb">' +
        '<div class="kcb-head">' +
          '<h2 class="kcb-heading"></h2>' +
          '<div class="kcb-account">' +
            (s
              ? '<span class="kcb-who">Wholesale: <strong></strong></span><button type="button" class="kcb-link-btn" data-logout>Log out</button>'
              : '<button type="button" class="kcb-btn" data-login>Business login</button>') +
          '</div>' +
        '</div>' +
        '<div class="kcb-grid"><p class="kcb-note">Loading products…</p></div>' +
      '</section>';

    el.querySelector('.kcb-heading').textContent = el.getAttribute('data-heading') || '';
    if (s) el.querySelector('.kcb-who strong').textContent = s.companyName + ' (' + s.locationName + ')';
    el.querySelector('.kcb-account').onclick = function (e) {
      if (e.target.hasAttribute('data-login')) login();
      if (e.target.hasAttribute('data-logout')) logout();
    };

    if (loginError) {
      var head = el.querySelector('.kcb-head');
      alertInline(head, 'Login problem: ' + loginError);
      var retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'kcb-link-btn';
      retry.textContent = 'Sign in with a different email';
      retry.onclick = logout;
      head.appendChild(retry);
    }
    var grid = el.querySelector('.kcb-grid');

    // Always load retail prices; when logged in, also load wholesale prices
    Promise.all([loadProducts(handle, count, false), s ? loadProducts(handle, count, true) : null])
      .then(function (res) {
        var retail = res[0];
        var products = res[1] || retail;
        var retailPrices = {};
        retail.forEach(function (p) { p.variants.nodes.forEach(function (v) { retailPrices[v.id] = v.price; }); });

        if (!products.length) { grid.innerHTML = '<p class="kcb-note">No products found.</p>'; return; }
        grid.innerHTML = '';
        products.forEach(function (p) {
          var price = lowestPrice(p);
          var retailLow = lowestPrice(retail.filter(function (r) { return r.id === p.id; })[0] || p);
          var card = document.createElement('div');
          card.className = 'kcb-card';
          card.innerHTML =
            '<a class="kcb-img"' + (p.onlineStoreUrl ? ' href="' + esc(p.onlineStoreUrl) + '"' : '') + '>' +
              (p.featuredImage ? '<img src="' + esc(p.featuredImage.url) + '" alt="' + esc(p.featuredImage.altText || p.title) + '" loading="lazy">' : '') +
            '</a>' +
            '<a class="kcb-title"' + (p.onlineStoreUrl ? ' href="' + esc(p.onlineStoreUrl) + '"' : '') + '>' + esc(p.title) + '</a>' +
            '<p class="kcb-price">' + esc(money(price)) +
              (s ? ' <span class="kcb-badge">Wholesale</span>' : '') +
              (s && retailLow && retailLow.amount !== price.amount ? ' <s class="kcb-retail">' + esc(money(retailLow)) + '</s>' : '') +
            '</p>' +
            '<button type="button" class="kcb-btn"' + (p.availableForSale ? '' : ' disabled') + '>' +
              (p.availableForSale ? 'Choose size' : 'Sold out') + '</button>';
          card.querySelector('button').onclick = function () { openProduct(p, retailPrices); };
          grid.appendChild(card);
        });
      })
      .catch(function (err) {
        grid.innerHTML = '';
        alertInline(grid, 'Could not load products: ' + err.message);
      });
  }

  // ------------------------------------------------------------------
  // 9. Styles
  // ------------------------------------------------------------------
  function addStyles() {
    var css = document.createElement('style');
    css.textContent =
      '.kcb{max-width:1200px;margin:0 auto;padding:40px 16px;color:#111;font-family:inherit;box-sizing:border-box}' +
      '.kcb *,.kcb-dialog *{box-sizing:border-box}' +
      '.kcb-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:0 0 24px}' +
      '.kcb-heading{margin:0;font-size:28px;line-height:1.2}' +
      '.kcb-account{display:flex;align-items:center;gap:12px;font-size:14px}' +
      '.kcb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:24px}' +
      '.kcb-card{display:flex;flex-direction:column;gap:8px}' +
      '.kcb-img{display:block;aspect-ratio:1/1;overflow:hidden;border-radius:12px;background:#f4f4f4}' +
      '.kcb-img img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.kcb-title{font-size:15px;font-weight:600;color:#111;text-decoration:none}' +
      '.kcb-title:hover{text-decoration:underline}' +
      '.kcb-price{margin:0;font-size:14px;color:#333;display:flex;flex-wrap:wrap;align-items:center;gap:6px}' +
      '.kcb-badge{font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:#e8f3ec;color:#1d6b3a}' +
      '.kcb-retail{color:#888;font-size:13px}' +
      '.kcb-btn{margin-top:auto;padding:11px 14px;border:1px solid #111;border-radius:8px;background:#fff;color:#111;font:inherit;font-weight:600;cursor:pointer;text-align:center;text-decoration:none;display:inline-block}' +
      '.kcb-btn:hover,.kcb-btn-solid{background:#111;color:#fff}' +
      '.kcb-btn[disabled]{opacity:.4;cursor:not-allowed}' +
      '.kcb-link-btn{background:none;border:0;padding:0;font:inherit;text-decoration:underline;cursor:pointer;color:#111}' +
      '.kcb-note{color:#666;font-size:14px}' +
      '.kcb-error{color:#b42318;font-size:14px}' +
      '.kcb-dialog{width:min(820px,calc(100% - 32px));max-height:calc(100dvh - 32px);padding:24px;border:0;border-radius:16px;color:#111;font-family:inherit}' +
      '.kcb-dialog::backdrop{background:rgba(0,0,0,.5)}' +
      '.kcb-close{float:right;padding:6px 12px;border:1px solid #ddd;border-radius:8px;background:#fff;color:#111;cursor:pointer;font:inherit}' +
      '.kcb-popup-grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;clear:both;padding-top:12px}' +
      '.kcb-popup-img img{width:100%;border-radius:12px;display:block}' +
      '.kcb-popup-info{display:flex;flex-direction:column;gap:14px}' +
      '.kcb-popup-info h3{margin:0;font-size:22px}' +
      '.kcb-option-name{display:block;font-size:13px;font-weight:700;margin-bottom:6px}' +
      '.kcb-values{display:flex;flex-wrap:wrap;gap:6px}' +
      '.kcb-value{min-width:44px;min-height:40px;padding:6px 12px;border:1px solid #ccc;border-radius:999px;background:#fff;color:#111;font:inherit;font-size:14px;cursor:pointer}' +
      '.kcb-value.is-on{background:#111;color:#fff;border-color:#111}' +
      '.kcb-qty{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:600}' +
      '.kcb-qty input{width:80px;padding:8px;font:inherit;font-size:16px;border:1px solid #ccc;border-radius:8px}' +
      '.kcb-msg{margin:0;font-size:14px;color:#b42318;min-height:1em}' +
      '.kcb-link{font-size:14px;color:#111}' +
      '.kcb-cart{width:min(480px,calc(100% - 32px));margin-right:16px}' +
      '.kcb-cart h3{margin:0 0 8px;font-size:20px}' +
      '.kcb-line{display:grid;grid-template-columns:56px 1fr auto;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid #eee;font-size:14px}' +
      '.kcb-line img{width:56px;height:56px;object-fit:cover;border-radius:8px}' +
      '.kcb-line-qty{display:flex;align-items:center;gap:8px;margin-top:6px}' +
      '.kcb-line-qty button{width:30px;height:30px;border:1px solid #ccc;border-radius:6px;background:#fff;cursor:pointer;font:inherit}' +
      '.kcb-subtotal{display:flex;justify-content:space-between;margin:16px 0;font-size:16px}' +
      '.kcb-checkout{display:block;width:100%}' +
      '.kcb-cart-btn{position:fixed;right:16px;bottom:16px;z-index:999;padding:12px 18px;border:0;border-radius:999px;background:#111;color:#fff;font:inherit;font-weight:700;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.2)}' +
      '.kcb-cart-btn[hidden]{display:none}' +
      '@media (max-width:640px){.kcb-popup-grid{grid-template-columns:1fr}}';
    document.head.appendChild(css);
  }

  // ------------------------------------------------------------------
  // 10. Start
  // ------------------------------------------------------------------
  function start() {
    var lists = document.querySelectorAll('[data-kc-b2b-list]');
    if (!lists.length) return;
    addStyles();
    addSharedParts();

    handleLoginReturn()
      .catch(function (err) { loginError = err.message; })
      .then(function () {
        lists.forEach(buildList);
        return loadCart();
      })
      .then(updateCartButton)
      .catch(function () { /* cart is optional on load */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
