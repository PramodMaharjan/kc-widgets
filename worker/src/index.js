/**
 * Kick Culture items API (Cloudflare Worker)
 *
 *   GET /products?site=everest   items + prices from that site's company catalog (or retail)
 *
 * Secrets (Cloudflare dashboard > Worker > Settings > Variables and secrets):
 *   SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET   from the Shopify Dev Dashboard app
 * Variable (wrangler.toml): SHOP = store subdomain, without .myshopify.com
 */
import { SITES, COUNTRY } from './sites.js';

const API_VERSION = '2026-10';
const CACHE_SECONDS = 300;

let token = null;        // { value, expiresAt }; reused while this Worker instance stays warm
const cache = new Map(); // siteKey -> { at, data }

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const siteKey = url.searchParams.get('site') || '';
    const site = Object.hasOwn(SITES, siteKey) ? SITES[siteKey] : null;
    const origin = request.headers.get('Origin') || '';
    const allowed = !!site && (site.origins.includes(origin) || site.origins.includes('*'));
    const headers = allowed
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, OPTIONS', Vary: 'Origin' }
      : { Vary: 'Origin' };

    if (request.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers });
    if (url.pathname !== '/products' || request.method !== 'GET') return json({ error: 'Not found.' }, 404, headers);
    if (!site) return json({ error: 'Unknown site.' }, 404, headers);
    if (!allowed) return json({ error: 'This website is not allowed to use this widget.' }, 403, headers);

    try {
      return json(await getProducts(siteKey, site, env), 200, headers);
    } catch (err) {
      console.error(`products ${siteKey}: ${err.message}`);
      return json({ error: 'Items could not be loaded. Please try again.' }, 500, headers);
    }
  }
};

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

// ---- Shopify Admin API ---------------------------------------------------------
// Client credentials grant: swaps the app's client ID + secret for a 24-hour token.
async function getToken(env) {
  if (token && token.expiresAt > Date.now() + 60_000) return token.value;
  const r = await fetch(`https://${env.SHOP}.myshopify.com/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: env.SHOPIFY_CLIENT_ID,
      client_secret: env.SHOPIFY_CLIENT_SECRET
    })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw new Error(`Shopify token request failed (${r.status}): ${j.error_description || j.error || 'no token'}`);
  }
  token = { value: j.access_token, expiresAt: Date.now() + (j.expires_in || 3600) * 1000 };
  return token.value;
}

async function admin(env, query, variables) {
  const r = await fetch(`https://${env.SHOP}.myshopify.com/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': await getToken(env) },
    body: JSON.stringify({ query, variables })
  });
  if (r.status === 401) token = null; // get a fresh token next time
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors) throw new Error(`Shopify Admin API (${r.status}): ${JSON.stringify(j.errors || j)}`);
  return j.data;
}

// ---- Products -------------------------------------------------------------------
const PRODUCTS_QUERY = `query Products($handle: String!, $pub: ContextualPublicationContext!, $price: ContextualPricingContext!) {
  collectionByIdentifier(identifier: { handle: $handle }) {
    products(first: 50) { nodes {
      id title status
      publishedInContext(context: $pub)
      featuredMedia { preview { image { url altText } } }
      variants(first: 100) { nodes {
        id title availableForSale
        contextualPricing(context: $price) { price { amount currencyCode } }
      } }
    } }
  }
}`;

async function getProducts(siteKey, site, env) {
  const hit = cache.get(siteKey);
  if (hit && Date.now() - hit.at < CACHE_SECONDS * 1000) return hit.data;

  // Company site: its company location's catalog decides items and prices. Retail site: the country's.
  const context = site.companyLocationId ? { companyLocationId: site.companyLocationId } : { country: COUNTRY };
  const d = await admin(env, PRODUCTS_QUERY, { handle: site.collection, pub: context, price: context });
  if (!d.collectionByIdentifier) throw new Error(`Collection "${site.collection}" not found`);

  const nodes = d.collectionByIdentifier.products.nodes;
  const products = nodes
    .filter((p) => p.status === 'ACTIVE' && p.publishedInContext)
    .map((p) => {
      const img = p.featuredMedia?.preview?.image;
      return {
        id: p.id,
        title: p.title,
        image: img ? { url: img.url, alt: img.altText || p.title } : null,
        variants: p.variants.nodes
          .filter((v) => v.contextualPricing?.price)
          .map((v) => ({ id: v.id, title: v.title, price: v.contextualPricing.price.amount, available: v.availableForSale }))
      };
    })
    .filter((p) => p.variants.length);

  const data = {
    site: {
      name: site.name,
      wholesale: !!site.companyLocationId,
      currency: nodes[0]?.variants.nodes[0]?.contextualPricing?.price?.currencyCode || 'NPR'
    },
    products
  };
  cache.set(siteKey, { at: Date.now(), data });
  return data;
}
