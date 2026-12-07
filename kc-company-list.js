/*!
 * Kick Culture: product list for a partner website
 *
 * Shows Kick Culture items with the prices of the company that owns the website
 * (its B2B catalog in Shopify), with no visitor login. Data comes from the kc-api Worker.
 *
 * HOW TO USE
 *   <div data-kc-list data-site="everest" data-heading="Shop Kick Culture"></div>
 *   <script src="https://pramodmaharjan.github.io/kc-widgets/kc-company-list.js" defer></script>
 *
 * Optional: data-api="https://kc-api.<account>.workers.dev" (defaults to API_URL below)
 */
(() => {
  'use strict';

  const API_URL = 'https://kc-api.REPLACE-ME.workers.dev'; // set after deploying the Worker

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  async function mount(el) {
    const base = (el.dataset.api || API_URL).replace(/\/+$/, '');
    el.innerHTML = '<section class="kcl"><p class="kcl-note">Loading…</p></section>';
    const root = el.firstElementChild;

    try {
      const r = await fetch(`${base}/products?site=${encodeURIComponent(el.dataset.site || '')}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);

      const fmt = new Intl.NumberFormat('en', { style: 'currency', currency: data.site.currency });
      root.innerHTML = `
        <div class="kcl-head">
          <h2>${esc(el.dataset.heading || '')}</h2>
          ${data.site.wholesale ? `<span class="kcl-badge">Prices for ${esc(data.site.name)}</span>` : ''}
        </div>
        <div class="kcl-grid">${data.products.map((p) => {
          const inStock = p.variants.filter((v) => v.available);
          const low = Math.min(...(inStock.length ? inStock : p.variants).map((v) => Number(v.price)));
          return `<div class="kcl-card">
            ${p.image ? `<img src="${esc(p.image.url)}" alt="${esc(p.image.alt)}" loading="lazy">` : '<div class="kcl-noimg"></div>'}
            <strong>${esc(p.title)}</strong>
            <span>${inStock.length ? `From ${esc(fmt.format(low))}` : 'Sold out'}</span>
          </div>`;
        }).join('') || '<p class="kcl-note">No items available.</p>'}</div>`;
    } catch (err) {
      root.innerHTML = `<p class="kcl-error">Could not load items: ${esc(err.message)}</p>`;
    }
  }

  function addStyles() {
    const css = document.createElement('style');
    css.textContent = `
      .kcl{max-width:1200px;margin:0 auto;padding:40px 16px;color:#111;font-family:inherit;box-sizing:border-box}
      .kcl *{box-sizing:border-box}
      .kcl-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:24px}
      .kcl-head h2{margin:0;font-size:28px}
      .kcl-badge{font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:#e8f3ec;color:#1d6b3a}
      .kcl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:24px}
      .kcl-card{display:flex;flex-direction:column;gap:6px;font-size:14px}
      .kcl-card img,.kcl-noimg{width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;background:#f4f4f4}
      .kcl-card strong{font-size:15px}
      .kcl-note{color:#666;font-size:14px}
      .kcl-error{color:#b42318;font-size:14px}`;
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
