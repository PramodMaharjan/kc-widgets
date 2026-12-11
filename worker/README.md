# kc-widgets: Cloudflare Worker for the company product list and checkout

Returns Kick Culture items with each partner company's B2B prices, so `kc-company-list.js`
can show them on the partner's website without a login, and places checkout orders for the
company (unpaid, on its payment terms).

    GET  /products?site=harbour-lights
    POST /checkout?site=harbour-lights

## 1. Shopify app (Dev Dashboard)

1. Open https://dev.shopify.com and check that **Kick Culture** is listed under **Dev stores**.
   If it isn't, the token request below fails with `shop_not_permitted`.
2. **Apps → Create app**, e.g. "KC Widget API".
3. In the app's version, select these access scopes, leave "Allowed redirection URL(s)" empty,
   and release the version. When you add a scope later, approve it again on the store.
   - `read_products`        products, prices and collections
   - `read_publications`    which products are in each company's catalog
   - `write_draft_orders`   checkout: create the order as a draft and complete it
   - `write_payment_terms`  checkout: create it unpaid on the company's payment terms
4. Install the app on Kick Culture.
5. **Settings → Credentials**: copy the **Client ID** and **Client secret**.

## 2. Cloudflare Worker

1. Create a free Cloudflare account.
2. **Workers & Pages → Create → Import a repository** → `PramodMaharjan/kc-widgets`.
   - Root directory: `worker`
   - Deploy command: `npx wrangler deploy`
   - Worker name must be `kc-widgets` (matches `wrangler.toml`)
   Every push to the repo then deploys automatically.
3. Worker → **Settings → Variables and secrets**, add two **secrets**:
   - `SHOPIFY_CLIENT_ID`
   - `SHOPIFY_CLIENT_SECRET`
4. Note the Worker address, e.g. `https://kc-widgets.pramodmaharjan-online.workers.dev`, and set it as
   `API_URL` at the top of `kc-company-list.js` (or use `data-api="…"` on the snippet).

Test: open `https://kc-widgets.pramodmaharjan-online.workers.dev/products?site=harbour-lights` in a browser.
It answers "This website is not allowed…" (no allowed Origin from the address bar), which
shows the Worker is running. The demo page `company-demo.html` shows the real list.

## 3. Adding a partner site

Edit `src/sites.js`:

```js
'harbour-lights': {
  name: 'Harbour Lights Rooftop',
  origins: ['https://www.harbourlights.example'],   // exact website address(es)
  collection: 'best-sellers',
  events: { 'sunset-dinner': 'sunset-dinner' },     // optional: event in page address → collection
  company: { locationId: '…', companyId: '…', contactId: '…' },
  paymentTerms: 'gid://shopify/PaymentTermsTemplate/4'   // Net 30
}
```

Then give the partner this snippet:

```html
<div data-kc-list data-site="harbour-lights"></div>
<script src="https://pramodmaharjan.github.io/kc-widgets/kc-company-list.js" defer></script>
```

Which items and prices each company sees is set in Shopify admin, in the catalog assigned
to its company location (or the B2B market it belongs to). Changes show within 5 minutes.
