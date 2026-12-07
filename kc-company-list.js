/*!
 * Kick Culture: product list + cart for a partner website
 *
 * Shows Kick Culture items with the prices of the company that owns the website
 * (its B2B catalog in Shopify), with no visitor login. Data comes from the kc-widgets Worker.
 * Visitors pick a size, add items to a cart, and place the order: the Worker creates it in
 * Shopify for the site's company, unpaid, on the company's payment terms.
 *
 * HOW TO USE
 *   <div data-kc-list data-site="everest" data-heading="Shop Kick Culture"></div>
 *   <script src="https://pramodmaharjan.github.io/kc-widgets/kc-company-list.js" defer></script>
 *
 * Optional: data-api="https://..." to use a different Worker (defaults to API_URL below)
 */
(() => {
  'use strict';

  const API_URL = 'https://kc-widgets.pramodmaharjan-online.workers.dev';
  const MAX_QTY = 99;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  // ---- Cart storage: one cart per site, kept in this browser -----------------------
  // Saved as [[variantId, quantity], ...]. Prices are never stored: they always come
  // from the latest list the Worker sent.
  const cartKey = (site) => `kc-cart-${site}`;

  function loadCart(site) {
    try { return new Map(JSON.parse(localStorage.getItem(cartKey(site))) || []); } catch { return new Map(); }
  }

  function saveCart(site, cart) {
    try { localStorage.setItem(cartKey(site), JSON.stringify([...cart])); } catch { /* storage blocked: cart lasts for this visit */ }
  }

  // ---- One widget ------------------------------------------------------------------
  async function mount(el) {
    const site = el.dataset.site || '';
    const base = (el.dataset.api || API_URL).replace(/\/+$/, '');
    el.innerHTML = '<section class="kcl"><p class="kcl-note">Loading…</p></section>';
    const root = el.firstElementChild;

    let data;
    try {
      const r = await fetch(`${base}/products?site=${encodeURIComponent(site)}`);
      data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
    } catch (err) {
      root.innerHTML = `<p class="kcl-error">Could not load items: ${esc(err.message)}</p>`;
      return;
    }

    const money = new Intl.NumberFormat('en', { style: 'currency', currency: data.site.currency });
    const fmt = (n) => money.format(Number(n));

    // Every size of every product, by variant ID
    const variants = new Map();
    data.products.forEach((p) => p.variants.forEach((v) => variants.set(v.id, { ...v, product: p })));

    // Cart: drop anything that is no longer offered or is sold out
    const cart = loadCart(site);
    for (const [id, qty] of cart) {
      if (!variants.get(id)?.available || !(qty > 0)) cart.delete(id);
    }
    saveCart(site, cart);

    // ---- Product grid ----
    root.innerHTML = `
      <div class="kcl-head">
        <h2>${esc(el.dataset.heading || '')}</h2>
        ${data.site.wholesale ? `<span class="kcl-badge">Prices for ${esc(data.site.name)}</span>` : ''}
      </div>
      <div class="kcl-grid">${data.products.map((p, i) => {
        const inStock = p.variants.filter((v) => v.available);
        const low = Math.min(...(inStock.length ? inStock : p.variants).map((v) => Number(v.price)));
        return `<div class="kcl-card" data-index="${i}">
          ${p.image ? `<img src="${esc(p.image.url)}" alt="${esc(p.image.alt)}" loading="lazy">` : '<div class="kcl-noimg"></div>'}
          <strong>${esc(p.title)}</strong>
          <span>${inStock.length ? `From ${esc(fmt(low))}` : 'Sold out'}</span>
          ${inStock.length ? `
            <div class="kcl-row">
              <select aria-label="Size for ${esc(p.title)}">${p.variants.map((v) =>
                `<option value="${esc(v.id)}"${v.available ? '' : ' disabled'}>${esc(v.title)} · ${esc(fmt(v.price))}${v.available ? '' : ' (sold out)'}</option>`).join('')}
              </select>
              <input type="number" min="1" max="${MAX_QTY}" value="1" aria-label="Quantity">
            </div>
            <button type="button" class="kcl-btn" data-add>Add to cart</button>
            <p class="kcl-added" role="status"></p>` : ''}
        </div>`;
      }).join('') || '<p class="kcl-note">No items available.</p>'}</div>
      <button type="button" class="kcl-cart-btn" data-open-cart hidden>Cart (<span>0</span>)</button>`;

    // ---- Cart panel (one per widget, added to the page body) ----
    const panel = document.createElement('div');
    panel.className = 'kcl-overlay';
    panel.hidden = true;
    panel.innerHTML = '<div class="kcl-panel" role="dialog" aria-modal="true" aria-label="Cart"></div>';
    document.body.appendChild(panel);
    const box = panel.firstElementChild;
    const cartBtn = root.querySelector('[data-open-cart]');

    // What the panel shows: the cart, the details form, or the order confirmation
    let view = 'cart';
    let order = null;
    const details = { name: '', email: '', phone: '', notes: '' };

    const count = () => [...cart.values()].reduce((a, b) => a + b, 0);
    const total = () => [...cart].reduce((sum, [id, q]) => sum + Number(variants.get(id).price) * q, 0);

    function update() {
      saveCart(site, cart);
      cartBtn.hidden = count() === 0;
      cartBtn.querySelector('span').textContent = count();
      if (!panel.hidden && view === 'cart') drawCart();
    }

    function drawCart(error = '') {
      if (view === 'done') {
        box.innerHTML = `<button type="button" class="kcl-close" data-close aria-label="Close">×</button>
          <div class="kcl-done">
            <h3>Order placed</h3>
            <p>Your order number is <strong>${esc(order.orderNumber)}</strong>.</p>
            <p>Total: <strong>${esc(new Intl.NumberFormat('en', { style: 'currency', currency: order.currency }).format(Number(order.total)))}</strong></p>
            <p class="kcl-note">Nothing has been charged. Payment is due on ${data.site.wholesale ? `${esc(data.site.name)}'s` : 'the'} payment terms.</p>
            <button type="button" class="kcl-btn kcl-btn-solid" data-close>Done</button>
          </div>`;
        return;
      }
      if (view === 'details') {
        box.innerHTML = `<button type="button" class="kcl-close" data-close aria-label="Close">×</button>
          <h3>Your details</h3>
          <form class="kcl-form" novalidate>
            <label>Name <input name="name" autocomplete="name" maxlength="100" required value="${esc(details.name)}"></label>
            <label>Email <input name="email" type="email" autocomplete="email" maxlength="200" required value="${esc(details.email)}"></label>
            <label>Phone <span>(optional)</span> <input name="phone" type="tel" autocomplete="tel" maxlength="30" value="${esc(details.phone)}"></label>
            <label>Notes <span>(optional)</span> <textarea name="notes" rows="3" maxlength="1000">${esc(details.notes)}</textarea></label>
            <p class="kcl-total"><span>Estimated total (${count()} item${count() === 1 ? '' : 's'})</span><strong>${esc(fmt(total()))}</strong></p>
            <p class="kcl-note">No payment now. The order is placed ${data.site.wholesale ? `for ${esc(data.site.name)}` : ''} and paid later on the agreed terms.</p>
            <p class="kcl-error" role="alert">${esc(error)}</p>
            <button type="submit" class="kcl-btn kcl-btn-solid" data-place>Place order</button>
            <button type="button" class="kcl-link kcl-back" data-back>Back to cart</button>
          </form>`;
        return;
      }
      let html = '<button type="button" class="kcl-close" data-close aria-label="Close cart">×</button><h3>Your cart</h3>';
      if (data.site.wholesale) html += `<p class="kcl-note">Prices for ${esc(data.site.name)}</p>`;
      if (!cart.size) {
        html += '<p class="kcl-note">Your cart is empty.</p>';
      } else {
        for (const [id, q] of cart) {
          const v = variants.get(id);
          const img = v.product.image;
          html += `<div class="kcl-line">
            ${img ? `<img src="${esc(img.url)}" alt="">` : '<span></span>'}
            <div>
              <strong>${esc(v.product.title)}</strong>
              <small>${esc(v.title)} · ${esc(fmt(v.price))} each</small>
              <div class="kcl-qty">
                <button type="button" data-qty="${esc(id)}" data-change="-1" aria-label="Decrease quantity">−</button>
                <span>${q}</span>
                <button type="button" data-qty="${esc(id)}" data-change="1" aria-label="Increase quantity"${q >= MAX_QTY ? ' disabled' : ''}>+</button>
                <button type="button" class="kcl-link" data-remove="${esc(id)}">Remove</button>
              </div>
            </div>
            <span>${esc(fmt(Number(v.price) * q))}</span>
          </div>`;
        }
        html += `<p class="kcl-total"><span>Estimated total</span><strong>${esc(fmt(total()))}</strong></p>
          <button type="button" class="kcl-btn kcl-btn-solid" data-checkout>Checkout</button>`;
      }
      box.innerHTML = html;
    }

    const openCart = () => { view = 'cart'; panel.hidden = false; drawCart(); box.querySelector('[data-close]').focus(); };
    const closeCart = () => { panel.hidden = true; view = 'cart'; cartBtn.focus(); };

    function readDetails() {
      box.querySelectorAll('.kcl-form [name]').forEach((f) => { details[f.name] = f.value.trim(); });
    }

    async function placeOrder(btn) {
      readDetails();
      if (!details.name) return drawCart('Please enter your name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) return drawCart('Please enter a valid email address.');
      if (!cart.size) { view = 'cart'; return drawCart(); }
      btn.disabled = true;
      btn.textContent = 'Placing order…';
      try {
        const r = await fetch(`${base}/checkout?site=${encodeURIComponent(site)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...details, items: [...cart].map(([variantId, quantity]) => ({ variantId, quantity })) })
        });
        const res = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(res.error || `Request failed (${r.status})`);
        order = res;
        cart.clear();
        view = 'done';
        update();
        drawCart();
      } catch (err) {
        drawCart(err.message);
      }
    }

    // Add to cart (cards)
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-open-cart]')) return openCart();
      const btn = e.target.closest('[data-add]');
      if (!btn) return;
      const card = btn.closest('.kcl-card');
      const id = card.querySelector('select').value;
      if (!variants.get(id)?.available) return;
      const qty = Math.min(MAX_QTY, Math.max(1, parseInt(card.querySelector('input').value, 10) || 1));
      cart.set(id, Math.min(MAX_QTY, (cart.get(id) || 0) + qty));
      update();
      const msg = card.querySelector('.kcl-added');
      msg.textContent = `Added ${qty} × ${variants.get(id).title}`;
      setTimeout(() => { msg.textContent = ''; }, 2500);
    });

    // Cart panel: quantity, remove, close, checkout
    panel.addEventListener('click', (e) => {
      if (e.target === panel || e.target.closest('[data-close]')) return closeCart();
      const qtyBtn = e.target.closest('[data-qty]');
      if (qtyBtn) {
        const id = qtyBtn.dataset.qty;
        const q = (cart.get(id) || 0) + Number(qtyBtn.dataset.change);
        if (q < 1) cart.delete(id); else cart.set(id, Math.min(MAX_QTY, q));
        return update();
      }
      const removeBtn = e.target.closest('[data-remove]');
      if (removeBtn) { cart.delete(removeBtn.dataset.remove); return update(); }
      if (e.target.closest('[data-checkout]')) { view = 'details'; drawCart(); return box.querySelector('[name="name"]').focus(); }
      if (e.target.closest('[data-back]')) { readDetails(); view = 'cart'; return drawCart(); }
    });
    panel.addEventListener('submit', (e) => {
      e.preventDefault();
      const btn = box.querySelector('[data-place]');
      if (!btn.disabled) placeOrder(btn);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) closeCart(); });

    update();
  }

  // ---- Styles ------------------------------------------------------------------------
  function addStyles() {
    const css = document.createElement('style');
    css.textContent = `
      .kcl,.kcl-panel{color:#111;font-family:inherit;box-sizing:border-box}
      .kcl *,.kcl-panel *{box-sizing:border-box}
      .kcl{max-width:1200px;margin:0 auto;padding:40px 16px}
      .kcl-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:24px}
      .kcl-head h2{margin:0;font-size:28px}
      .kcl-badge{font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:#e8f3ec;color:#1d6b3a}
      .kcl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:24px}
      .kcl-card{display:flex;flex-direction:column;gap:8px;font-size:14px}
      .kcl-card img,.kcl-noimg{width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;background:#f4f4f4}
      .kcl-card strong{font-size:15px}
      .kcl-row{display:flex;gap:8px}
      .kcl-row select{flex:1;min-width:0}
      .kcl-row input{width:64px}
      .kcl-row select,.kcl-row input{padding:8px;font:inherit;font-size:14px;border:1px solid #ccc;border-radius:8px;background:#fff;color:#111}
      .kcl-btn{padding:10px 14px;border:1px solid #111;border-radius:8px;background:#fff;color:#111;font:inherit;font-weight:600;cursor:pointer}
      .kcl-btn:hover,.kcl-btn-solid{background:#111;color:#fff}
      .kcl-added{margin:0;min-height:1.2em;font-size:13px;color:#1d6b3a}
      .kcl-link{background:none;border:0;padding:0;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer;color:inherit}
      .kcl-note{margin:4px 0;color:#666;font-size:14px}
      .kcl-error{color:#b42318;font-size:14px}
      .kcl-cart-btn{position:fixed;right:16px;bottom:16px;z-index:2147482999;padding:12px 18px;border:0;border-radius:999px;background:#111;color:#fff;font:inherit;font-weight:700;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.2)}
      .kcl-cart-btn[hidden],.kcl-overlay[hidden]{display:none}
      .kcl-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.5);display:flex;justify-content:flex-end}
      .kcl-panel{position:relative;width:min(440px,100%);height:100%;overflow:auto;background:#fff;padding:24px;font-size:15px}
      .kcl-panel h3{margin:0 0 4px;font-size:22px}
      .kcl-close{position:absolute;top:14px;right:14px;width:36px;height:36px;border:0;border-radius:50%;background:#f1f1f1;font-size:22px;line-height:1;cursor:pointer;color:#111}
      .kcl-line{display:grid;grid-template-columns:56px 1fr auto;gap:12px;align-items:start;padding:14px 0;border-bottom:1px solid #eee;font-size:14px}
      .kcl-line img{width:56px;height:56px;object-fit:cover;border-radius:8px}
      .kcl-line small{display:block;color:#666;margin-top:2px}
      .kcl-qty{display:flex;align-items:center;gap:8px;margin-top:8px}
      .kcl-qty button[data-qty]{width:30px;height:30px;border:1px solid #ccc;border-radius:6px;background:#fff;color:#111;cursor:pointer;font:inherit}
      .kcl-qty button[disabled]{opacity:.4;cursor:not-allowed}
      .kcl-total{display:flex;justify-content:space-between;margin:16px 0;font-size:16px}
      .kcl-panel .kcl-btn{width:100%}
      .kcl-form{display:flex;flex-direction:column;gap:12px;margin-top:12px}
      .kcl-form label{display:flex;flex-direction:column;gap:4px;font-size:14px;font-weight:600}
      .kcl-form label span{font-weight:400;color:#666}
      .kcl-form input,.kcl-form textarea{padding:10px;font:inherit;font-size:16px;font-weight:400;border:1px solid #ccc;border-radius:8px;background:#fff;color:#111;width:100%}
      .kcl-form .kcl-error:empty{display:none}
      .kcl-back{align-self:center}
      .kcl-done{text-align:center;padding-top:24px}
      .kcl-btn[disabled]{opacity:.6;cursor:wait}`;
    document.head.appendChild(css);
  }

  function start() {
    const els = document.querySelectorAll('[data-kc-list]');
    if (!els.length) return;
    addStyles();
    els.forEach(mount);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
