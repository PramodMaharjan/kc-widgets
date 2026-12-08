/*!
 * Kick Culture item list for booking flows
 *
 * Shows a partner company's items for an event (e.g. dinner) at the company's B2B prices,
 * lets the guest pick sizes and quantities, and places the Shopify order after the booking.
 *
 * ON THE BOOKING PAGE
 *   <script src="https://pramodmaharjan.github.io/kc-widgets/kc-company-list.js"></script>
 *   <div data-kc-list data-site="everest" data-event="dinner"></div>
 *
 *   // after the booking is saved (no items picked → no order):
 *   KCWidget.placeOrder({ reservationId, event, date, time, guests });
 *   // → { orderNumber: '#1012', total, currency }  or  { skipped: true }  or  { error }
 *
 * Optional: data-accent="#a0700b" (header colour), data-api="https://..." (another Worker).
 * Also KCWidget.getSelection(), KCWidget.clear() and a 'kc:selection' event on document.
 */
(() => {
  'use strict';

  const API_URL = 'https://kc-widgets.pramodmaharjan-online.workers.dev';
  const MAX_QTY = 99;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  // Picks are kept outside the page, so they survive a booking pop-up redrawing its steps.
  // One selection per site + event: Map(variantId → quantity)
  const selections = new Map();
  let active = null; // the list shown most recently

  function selectionFor(site, event) {
    const key = `${site}|${event}`;
    if (!selections.has(key)) selections.set(key, new Map());
    return selections.get(key);
  }

  // ---- The list ----------------------------------------------------------------------
  async function mount(el) {
    const site = el.dataset.site || '';
    const event = el.dataset.event || '';
    const base = (el.dataset.api || API_URL).replace(/\/+$/, '');
    el.innerHTML = '<section class="kcx"><p class="kcx-note">Loading…</p></section>';
    const root = el.firstElementChild;
    if (el.dataset.accent) root.style.setProperty('--kcx-accent', el.dataset.accent);

    // 1. Items and prices from the Worker
    let data;
    try {
      const r = await fetch(`${base}/products?site=${encodeURIComponent(site)}&event=${encodeURIComponent(event)}`);
      data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
    } catch (err) {
      root.innerHTML = `<p class="kcx-error">Could not load items: ${esc(err.message)}</p>`;
      return;
    }

    const fmt = new Intl.NumberFormat('en', { style: 'currency', currency: data.site.currency });
    const money = (n) => fmt.format(Number(n));
    const products = data.products;
    const variants = new Map(); // variantId → size, with its product
    products.forEach((p) => p.variants.forEach((v) => variants.set(v.id, { ...v, product: p })));

    // 2. Earlier picks (e.g. after Back), minus anything no longer offered or sold out
    const sel = selectionFor(site, event);
    for (const id of [...sel.keys()]) if (!variants.get(id)?.available) sel.delete(id);

    // Size shown in each row: one already picked, else the first in stock
    const shown = products.map((p) =>
      (p.variants.find((v) => sel.has(v.id)) || p.variants.find((v) => v.available) || p.variants[0]).id);

    // 3. Drawing
    const row = (p, i) => {
      const v = variants.get(shown[i]);
      const qty = sel.get(v.id) || 0;
      const inStock = p.variants.some((x) => x.available);
      const sizes = p.variants.length > 1
        ? `<select aria-label="Size for ${esc(p.title)}">${p.variants.map((x) =>
            `<option value="${esc(x.id)}"${x.id === v.id ? ' selected' : ''}${x.available ? '' : ' disabled'}>` +
            `${esc(x.title)}${x.available ? '' : ' (sold out)'}${sel.get(x.id) ? ` · ${sel.get(x.id)} picked` : ''}</option>`).join('')}</select>`
        : '';
      return `<div class="kcx-item" data-i="${i}">
        <div>
          <strong class="kcx-title">${esc(p.title)}</strong>
          <span class="kcx-price">${inStock ? esc(money(v.price)) : 'Sold out'}</span>
          ${inStock ? `<div class="kcx-controls">${sizes}
            <div class="kcx-step">
              <button type="button" data-step="-1" aria-label="Remove one ${esc(p.title)}"${qty ? '' : ' disabled'}>−</button>
              <span aria-live="polite">${qty}</span>
              <button type="button" data-step="1" aria-label="Add one ${esc(p.title)}"${qty >= MAX_QTY ? ' disabled' : ''}>+</button>
            </div></div>` : ''}
          ${p.description ? `<p class="kcx-desc">${esc(p.description)}</p>` : ''}
        </div>
        ${p.image ? `<img src="${esc(p.image.url)}" alt="${esc(p.image.alt)}" loading="lazy">` : '<span></span>'}
      </div>`;
    };

    const footer = () => {
      const s = summarize(sel, variants, money);
      return s.count ? `${s.count} item${s.count === 1 ? '' : 's'} selected · ${esc(s.totalText)}` : 'No items selected';
    };

    function draw() {
      if (!products.length) { root.innerHTML = '<p class="kcx-note">No items available for this booking.</p>'; return; }
      let html = '';
      let group = null;
      products.forEach((p, i) => {
        if ((p.type || 'Items') !== group) { group = p.type || 'Items'; html += `<div class="kcx-group">${esc(group)}</div>`; }
        html += row(p, i);
      });
      root.innerHTML = `${html}<p class="kcx-footer" role="status">${footer()}</p>`;
    }

    function redrawRow(i, focus) {
      root.querySelector(`[data-i="${i}"]`).outerHTML = row(products[i], i);
      root.querySelector('.kcx-footer').innerHTML = footer();
      root.querySelector(`[data-i="${i}"] ${focus}`)?.focus();
      document.dispatchEvent(new CustomEvent('kc:selection', { detail: { site, event, ...summarize(sel, variants, money) } }));
    }

    // 4. Size and − / +
    root.addEventListener('change', (e) => {
      if (e.target.tagName !== 'SELECT') return;
      const i = Number(e.target.closest('[data-i]').dataset.i);
      shown[i] = e.target.value;
      redrawRow(i, 'select');
    });
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-step]');
      if (!btn) return;
      const i = Number(btn.closest('[data-i]').dataset.i);
      const id = shown[i];
      if (!variants.get(id)?.available) return;
      const qty = Math.min(MAX_QTY, (sel.get(id) || 0) + Number(btn.dataset.step));
      if (qty > 0) sel.set(id, qty); else sel.delete(id);
      redrawRow(i, `[data-step="${btn.dataset.step}"]`);
    });

    active = { site, event, base, variants, money, draw: () => root.isConnected && draw() };
    draw();
  }

  function summarize(sel, variants, money) {
    let count = 0;
    let total = 0;
    const items = [];
    for (const [variantId, quantity] of sel) {
      const v = variants.get(variantId);
      if (!v) continue;
      count += quantity;
      total += Number(v.price) * quantity;
      items.push({ variantId, quantity, title: v.product.title, size: v.title, price: v.price });
    }
    return { count, total: total.toFixed(2), totalText: money(total), items };
  }

  // ---- For the booking page ------------------------------------------------------------
  window.KCWidget = {
    // Send the picks to the Worker, which creates the Shopify order for the site's company
    async placeOrder(booking = {}) {
      if (!active) return { skipped: true, reason: 'The item list was not shown.' };
      const event = booking.event || active.event;
      const sel = selectionFor(active.site, event);
      const items = [...sel].map(([variantId, quantity]) => ({ variantId, quantity }));
      if (!items.length) return { skipped: true, reason: 'No items selected.' };
      try {
        const r = await fetch(`${active.base}/checkout?site=${encodeURIComponent(active.site)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...booking, event, items }) // IDs and quantities only, never prices
        });
        const res = await r.json().catch(() => ({}));
        if (!r.ok) return { error: res.error || `Request failed (${r.status})` };
        sel.clear();
        active.draw();
        return res;
      } catch (err) {
        return { error: err.message || 'Network error' };
      }
    },

    // What is picked in the list shown most recently
    getSelection() {
      if (!active) return { count: 0, total: '0.00', items: [] };
      return { site: active.site, event: active.event, ...summarize(selectionFor(active.site, active.event), active.variants, active.money) };
    },

    // Forget all picks
    clear() {
      selections.clear();
      active?.draw();
    }
  };

  // ---- Styles --------------------------------------------------------------------------
  const css = `
    .kcx{--kcx-accent:#a0700b;color:#111;font-family:inherit;font-size:15px;line-height:1.45;box-sizing:border-box}
    .kcx *{box-sizing:border-box}
    .kcx-group{background:var(--kcx-accent);color:#fff;font-weight:600;padding:9px 16px}
    .kcx-item{display:grid;grid-template-columns:1fr 150px;gap:16px;align-items:start;padding:16px;border-bottom:1px solid #eee;background:#fff}
    .kcx-item img,.kcx-item>span{width:150px;aspect-ratio:4/3;object-fit:cover;border-radius:6px;background:#f4f4f4}
    .kcx-title{display:block;font-size:17px}
    .kcx-price{display:block;color:#666;margin:2px 0 10px}
    .kcx-controls{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
    .kcx-controls select{padding:7px 8px;font:inherit;font-size:14px;border:1px solid #ccc;border-radius:8px;background:#fff;color:#111;max-width:100%}
    .kcx-step{display:flex;align-items:center;gap:14px}
    .kcx-step span{min-width:16px;text-align:center;font-weight:600}
    .kcx-step button{width:36px;height:36px;border:1px solid #111;border-radius:50%;background:#fff;color:#111;font-size:18px;line-height:1;cursor:pointer}
    .kcx-step button[disabled]{border-color:#bbb;color:#bbb;cursor:not-allowed}
    .kcx-desc{margin:10px 0 0;color:#555;font-size:14px}
    .kcx-footer{margin:0;padding:12px 16px;font-weight:600;background:#fafafa}
    .kcx-note{color:#666;padding:16px;margin:0}
    .kcx-error{color:#b42318;padding:16px;margin:0}
    @media (max-width:520px){.kcx-item{grid-template-columns:1fr 96px}.kcx-item img,.kcx-item>span{width:96px}}`;

  // ---- Start: every <div data-kc-list>, including ones a booking pop-up adds later ----
  function scan() {
    document.querySelectorAll('[data-kc-list]:not([data-kc-ready])').forEach((el) => {
      el.dataset.kcReady = '1';
      mount(el);
    });
  }

  function start() {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    scan();
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
