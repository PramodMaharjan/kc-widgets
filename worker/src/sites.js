// Which websites can use the widget, and whose prices they show.
//
// - Key (e.g. "everest") is the site key used in the snippet: data-site="everest".
// - origins: the exact website addresses allowed to show this site's items
//   (scheme + domain, no path). Add e.g. http://localhost:8080 while testing locally.
// - collection: the Shopify collection to list (its handle).
// - companyLocationId: the B2B company location whose catalog decides which items show
//   and at what price. Use null for a retail site (normal prices).

export const COUNTRY = 'NP';

export const SITES = {
  everest: {
    name: 'Everest Footwear Store',
    origins: ['https://pramodmaharjan.github.io'],
    collection: 'best-sellers',
    companyLocationId: 'gid://shopify/CompanyLocation/25475186853' // Everest Footwear Store (TEST), Kathmandu
  },

  pokhara: {
    name: 'Pokhara Sports Mart',
    origins: ['https://pramodmaharjan.github.io'],
    collection: 'best-sellers',
    companyLocationId: 'gid://shopify/CompanyLocation/25475219621' // Pokhara Sports Mart (TEST), Pokhara
  },

  retail: {
    name: 'Kick Culture',
    origins: ['https://pramodmaharjan.github.io'],
    collection: 'best-sellers',
    companyLocationId: null
  }
};
