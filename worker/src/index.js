/**
 * Kick Culture items API (Cloudflare Worker)
 *
 *   GET /products?site=everest  →  that site's items and prices from Shopify
 *
 * Cloudflare settings it uses:
 *   SHOP                                        store name (wrangler.toml)
 *   SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET    secrets from the Shopify Dev Dashboard app
 */
import { SITES, COUNTRY } from './sites.js';

const SHOPIFY_API = '2026-10';

// Products in the site's collection, with each product's catalog visibility and price
// for the given context (a company location, or a country for retail).
const PRODUCTS_QUERY = `query ($handle: String!, $pub: ContextualPublicationContext!, $price: ContextualPricingContext!) {
  collectionByIdentifier(identifier: { handle: $handle }) {
    products(first: 50) { nodes {
      title status
      publishedInContext(context: $pub)
      featuredMedia { preview { image { url altText } } }
      variants(first: 100) { nodes {
        id title availableForSale
        contextualPricing(context: $price) { price { amount currencyCode } }
      } }
    } }
  }
}`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const site = SITES[url.searchParams.get('site')];

    // 1. Check the request
    if (url.pathname !== '/products') return reply({ error: 'Not found.' }, 404);
    if (!site || !Object.hasOwn(SITES, url.searchParams.get('site'))) return reply({ error: 'Unknown site.' }, 404);
    if (!site.origins.includes(origin)) return reply({ error: 'This website is not allowed to use this widget.' }, 403);

    // 2. Ask Shopify and send back the list
    try {
      return reply(await getProducts(site, env), 200, origin);
    } catch (err) {
      console.error(`products ${url.searchParams.get('site')}: ${err.message}`);
      return reply({ error: 'Items could not be loaded. Please try again.' }, 500, origin);
    }
  }
};

// JSON reply. Item lists may only be read by the site's own website; errors by any page.
function reply(data, status, origin = '*') {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
  });
}

async function getProducts(site, env) {
  const context = site.companyLocationId ? { companyLocationId: site.companyLocationId } : { country: COUNTRY };
  const data = await shopify(env, PRODUCTS_QUERY, { handle: site.collection, pub: context, price: context });
  const nodes = data.collectionByIdentifier?.products.nodes;
  if (!nodes) throw new Error(`Collection "${site.collection}" not found`);

  const products = nodes
    .filter((p) => p.status === 'ACTIVE' && p.publishedInContext) // only products in this catalog
    .map((p) => ({
      title: p.title,
      image: p.featuredMedia?.preview?.image ? { url: p.featuredMedia.preview.image.url, alt: p.featuredMedia.preview.image.altText || p.title } : null,
      variants: p.variants.nodes
        .filter((v) => v.contextualPricing)
        .map((v) => ({ id: v.id, title: v.title, price: v.contextualPricing.price.amount, available: v.availableForSale }))
    }))
    .filter((p) => p.variants.length);

  return {
    site: {
      name: site.name,
      wholesale: Boolean(site.companyLocationId),
      currency: nodes[0]?.variants.nodes[0]?.contextualPricing?.price.currencyCode || 'NPR'
    },
    products
  };
}

// Call the Shopify Admin API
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
  cachedToken = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
  return cachedToken.value;
}
