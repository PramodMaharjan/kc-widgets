/**
 * Kick Culture widget API (Cloudflare Worker)
 *
 *   GET  /products?site=everest[&event=dinner]  →  that site's items and prices from Shopify
 *   POST /checkout?site=everest                 →  places the selection as an unpaid Shopify order
 *                                                  for the site's company (once per reservation)
 *
 * Cloudflare settings it uses:
 *   SHOP                                        store name (wrangler.toml)
 *   SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET    secrets from the Shopify Dev Dashboard app
 */
import { SITES, COUNTRY } from './sites.js';

const SHOPIFY_API = '2026-10';
const MAX_QTY = 99;
const MAX_LINES = 50;

// Products in the site's collection, with each product's catalog visibility and price
// for the given context (a company location, or a country for retail).
const PRODUCTS_QUERY = `query ($handle: String!, $pub: ContextualPublicationContext!, $price: ContextualPricingContext!) {
  collectionByIdentifier(identifier: { handle: $handle }) {
    products(first: 50) { nodes {
      title status productType
      description(truncateAt: 160)
      publishedInContext(context: $pub)
      featuredMedia { preview { image { url altText } } }
      variants(first: 100) { nodes {
        id title availableForSale
        contextualPricing(context: $price) { price { amount currencyCode } }
      } }
    } }
  }
}`;

const CREATE_DRAFT_ORDER = `mutation ($input: DraftOrderInput!) {
  draftOrderCreate(input: $input) { draftOrder { id } userErrors { field message } }
}`;

const COMPLETE_DRAFT_ORDER = `mutation ($id: ID!) {
  draftOrderComplete(id: $id) {
    draftOrder { name status totalPriceSet { shopMoney { amount currencyCode } } }
    userErrors { field message }
  }
}`;

// An order already placed for this reservation (tag res-<id>)
const FIND_RESERVATION_ORDER = `query ($query: String!) {
  draftOrders(first: 1, query: $query) { nodes { id name status totalPriceSet { shopMoney { amount currencyCode } } } }
}`;

const DELETE_DRAFT_ORDER = `mutation ($id: ID!) {
  draftOrderDelete(input: { id: $id }) { deletedId userErrors { field message } }
}`;

// The real order number (#1001). Needs the read_orders scope; without it we show the draft number.
const ORDER_NUMBER = `query ($id: ID!) { draftOrder(id: $id) { order { name } } }`;

// An error whose message is safe to show to the visitor
class VisitorError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const siteKey = url.searchParams.get('site') || '';
    const site = Object.hasOwn(SITES, siteKey) ? SITES[siteKey] : null;
    const route = `${request.method} ${url.pathname}`;

    // 1. Check the request
    if (!['GET /products', 'POST /checkout', 'OPTIONS /checkout'].includes(route)) return reply({ error: 'Not found.' }, 404);
    if (!site) return reply({ error: 'Unknown site.' }, 404);
    if (!site.origins.includes(origin)) return reply({ error: 'This website is not allowed to use this widget.' }, 403);

    // Browsers ask permission before sending JSON with POST ("preflight")
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });

    // 2. Do the work and send back the answer
    try {
      const result = route === 'GET /products'
        ? await getProducts(site, url.searchParams.get('event'), env)
        : await checkout(siteKey, site, request, env);
      return reply(result, 200, origin);
    } catch (err) {
      if (err instanceof VisitorError) return reply({ error: err.message }, err.status, origin);
      console.error(`${route} ${siteKey}: ${err.message}`);
      return reply({ error: 'Something went wrong. Please try again.' }, 500, origin);
    }
  }
};

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

// JSON reply. Answers may only be read by the site's own website; errors by any page.
function reply(data, status, origin = '*') {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...cors(origin) } });
}

// ---- GET /products ----------------------------------------------------------------
// The event's own collection, or the site's default collection
function pickEvent(site, event) {
  const name = typeof event === 'string' ? event.trim().toLowerCase() : '';
  if (name && site.events && Object.hasOwn(site.events, name)) return { event: name, collection: site.events[name] };
  return { event: null, collection: site.collection };
}

async function getProducts(site, eventName, env) {
  const { event, collection } = pickEvent(site, eventName);
  const context = site.company ? { companyLocationId: site.company.locationId } : { country: COUNTRY };
  const data = await shopify(env, PRODUCTS_QUERY, { handle: collection, pub: context, price: context });
  const nodes = data.collectionByIdentifier?.products.nodes;
  if (!nodes) throw new Error(`Collection "${collection}" not found`);

  const products = nodes
    .filter((p) => p.status === 'ACTIVE' && p.publishedInContext) // only products in this catalog
    .map((p) => ({
      title: p.title,
      type: p.productType || '',
      description: (p.description || '').replace(/\s+/g, ' ').trim(),
      image: p.featuredMedia?.preview?.image ? { url: p.featuredMedia.preview.image.url, alt: p.featuredMedia.preview.image.altText || p.title } : null,
      variants: p.variants.nodes
        .filter((v) => v.contextualPricing)
        .map((v) => ({ id: v.id, title: v.title, price: v.contextualPricing.price.amount, available: v.availableForSale }))
    }))
    .filter((p) => p.variants.length);

  return {
    site: {
      name: site.name,
      event,
      wholesale: Boolean(site.company),
      currency: nodes[0]?.variants.nodes[0]?.contextualPricing?.price.currencyCode || 'NPR'
    },
    products
  };
}

// ---- POST /checkout -----------------------------------------------------------------
// Body: { items: [{ variantId, quantity }], name, email, phone?, notes?,
//         event?, reservationId?, date?, time?, guests? }
// Prices are never taken from the browser: Shopify prices the order from the company's catalog.
async function checkout(siteKey, site, request, env) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new VisitorError('Invalid request.');

  const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const name = text(body.name, 100);
  const email = text(body.email, 200);
  const phone = text(body.phone, 30);
  const notes = text(body.notes, 1000);
  const reservationId = text(body.reservationId, 80).replace(/[^A-Za-z0-9_-]/g, '');
  const booking = { date: text(body.date, 20), time: text(body.time, 10), guests: text(String(body.guests ?? ''), 5) };
  // With a reservation ID (order from a booking flow) name and email are optional
  if (!reservationId && !name) throw new VisitorError('Please enter your name.');
  if ((email || !reservationId) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new VisitorError('Please enter a valid email address.');

  // Items: combine repeats, check quantities
  if (!Array.isArray(body.items) || !body.items.length) throw new VisitorError('Your cart is empty.');
  if (body.items.length > MAX_LINES) throw new VisitorError('Too many items in the cart.');
  const items = new Map();
  for (const item of body.items) {
    const id = text(item?.variantId, 100);
    const qty = Number(item?.quantity);
    if (!id || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw new VisitorError('Your cart has an invalid item.');
    items.set(id, Math.min(MAX_QTY, (items.get(id) || 0) + qty));
  }

  // Same reservation again (e.g. page refreshed): return the order already placed, never a second one
  const reservationTag = reservationId ? `res-${reservationId}` : null;
  if (reservationTag) {
    const found = (await shopify(env, FIND_RESERVATION_ORDER, { query: `tag:'${reservationTag}'` })).draftOrders.nodes[0];
    if (found?.status === 'COMPLETED') {
      return { orderNumber: await orderNumberFor(env, found), total: found.totalPriceSet.shopMoney.amount, currency: found.totalPriceSet.shopMoney.currencyCode, existing: true };
    }
  }

  // Every item must be in this site's (event's) current list and in stock
  const { products, site: listInfo } = await getProducts(site, body.event, env);
  const offered = new Map(products.flatMap((p) => p.variants.map((v) => [v.id, { ...v, product: p.title }])));
  for (const id of items.keys()) {
    const v = offered.get(id);
    if (!v) throw new VisitorError('An item in your cart is no longer available. Please refresh the page.');
    if (!v.available) throw new VisitorError(`${v.product} (${v.title}) is sold out. Please remove it from your cart.`);
  }

  // Create the order as a draft, then complete it as an unpaid order on the site's payment terms
  const input = {
    lineItems: [...items].map(([variantId, quantity]) => ({ variantId, quantity })),
    paymentTerms: {
      paymentTermsTemplateId: site.paymentTerms,
      paymentSchedules: [{ issuedAt: new Date().toISOString() }]
    },
    customAttributes: [
      ...(name ? [{ key: 'Ordered by', value: name }] : []),
      ...(email ? [{ key: 'Email', value: email }] : []),
      ...(phone ? [{ key: 'Phone', value: phone }] : []),
      { key: 'Website', value: `${site.name} (${siteKey})` },
      ...(listInfo.event ? [{ key: 'Event', value: listInfo.event }] : []),
      ...(reservationId ? [{ key: 'Reservation ID', value: reservationId }] : []),
      ...(booking.date ? [{ key: 'Booking date', value: booking.date }] : []),
      ...(booking.time ? [{ key: 'Booking time', value: booking.time }] : []),
      ...(booking.guests ? [{ key: 'Guests', value: booking.guests }] : [])
    ],
    note: notes || null,
    tags: ['kc-widget', `site-${siteKey}`, ...(listInfo.event ? [`event-${listInfo.event}`] : []), ...(reservationTag ? [reservationTag] : [])]
  };
  if (site.company) {
    input.purchasingEntity = {
      purchasingCompany: { companyId: site.company.companyId, companyLocationId: site.company.locationId, companyContactId: site.company.contactId }
    };
  } else if (email) {
    input.email = email;
  }

  const created = await shopify(env, CREATE_DRAFT_ORDER, { input });
  checkUserErrors('create', created.draftOrderCreate.userErrors);
  const draftId = created.draftOrderCreate.draftOrder.id;

  // Complete it. If that fails, delete the draft so failed attempts don't pile up.
  let draft;
  try {
    const completed = await shopify(env, COMPLETE_DRAFT_ORDER, { id: draftId });
    checkUserErrors('complete', completed.draftOrderComplete.userErrors);
    draft = completed.draftOrderComplete.draftOrder;
    if (draft?.status !== 'COMPLETED') throw new Error(`draft order complete: status ${draft?.status}`);
  } catch (err) {
    await shopify(env, DELETE_DRAFT_ORDER, { id: draftId }).catch((e) => console.error(`draft order delete: ${e.message}`));
    throw err;
  }

  // The order now exists. From here on, never report a failure (the visitor might order twice).
  return {
    orderNumber: await orderNumberFor(env, { id: draftId, name: draft.name }),
    total: draft.totalPriceSet.shopMoney.amount,
    currency: draft.totalPriceSet.shopMoney.currencyCode
  };
}

// Real order number (#1001) if the app may read orders, otherwise the draft number (#D45)
async function orderNumberFor(env, draft) {
  try {
    return (await shopify(env, ORDER_NUMBER, { id: draft.id })).draftOrder.order.name;
  } catch (err) {
    console.error(`order number (showing draft ${draft.name}): ${err.message}`);
    return draft.name;
  }
}

function checkUserErrors(step, errors) {
  if (errors?.length) throw new Error(`draft order ${step}: ${JSON.stringify(errors)}`);
}

// ---- Shopify Admin API --------------------------------------------------------------
async function shopify(env, query, variables) {
  const res = await fetch(`https://${env.SHOP}.myshopify.com/admin/api/${SHOPIFY_API}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': await getToken(env) },
    body: JSON.stringify({ query, variables })
  });
  if (res.status === 401) cachedToken = null; // token no longer valid: get a new one next time
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.errors) throw new Error(`Shopify (${res.status}): ${JSON.stringify(json.errors || json)}`);
  return json.data;
}

// Swap the app's client ID + secret for an access token (valid 24 hours) and reuse it.
let cachedToken = null;

async function getToken(env) {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const res = await fetch(`https://${env.SHOP}.myshopify.com/admin/oauth/access_token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: env.SHOPIFY_CLIENT_ID,
      client_secret: env.SHOPIFY_CLIENT_SECRET
    })
  });
  const json = await res.json().catch(() => ({}));
  if (!json.access_token) throw new Error(`Shopify token (${res.status}): ${json.error_description || json.error || 'no token'}`);
  cachedToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in || 3600) * 1000 };
  return cachedToken.value;
}
