// Which websites can use the widget, whose prices they show, and who their orders are for.
//
// - Key (e.g. "everest") is the site key used in the snippet: data-site="everest".
// - origins: the exact website addresses allowed to use this site key
//   (scheme + domain, no path). Add e.g. http://localhost:8080 while testing locally.
// - collection: the Shopify collection to list (its handle).
// - events: optional, event → its own collection. The event is found automatically when the
//   booking page's address contains its key (…/sunset-dinner-at-skyline-48552 → sunset-dinner),
//   or named with data-event="…" on the snippet. No match: the site's default collection.
//   If one key is part of another (dinner / sunset-dinner), list the longer one first.
// - company: the B2B company the site belongs to. Its location's catalog decides which items
//   show and at what price, and checkout orders are placed for it. Use null for a retail site.
//     locationId  Shopify admin > Customers > Companies > company > location (number in the URL)
//     companyId   the number after /companies/ in that same URL
//     contactId   the company contact the orders are placed under (ask Claude to look it up)
// - paymentTerms: how checkout orders are paid. Orders are created unpaid with these terms.
//     gid://shopify/PaymentTermsTemplate/1  Due on receipt
//     gid://shopify/PaymentTermsTemplate/2  Net 7    /3 Net 15   /4 Net 30   /8 Net 45
//     gid://shopify/PaymentTermsTemplate/5  Net 60   /6 Net 90

export const COUNTRY = 'NP';

export const SITES = {
  everest: {
    name: 'Everest Footwear Store',
    origins: ['https://pramodmaharjan.github.io'],
    collection: 'best-sellers',
    events: {
      'sunset-dinner': 'sunset-dinner',
      'private-dining-room': 'private-dining-room',
      'express-lunch': 'express-lunch'
    },
    company: {
      locationId: 'gid://shopify/CompanyLocation/25475186853', // Everest Footwear Store (TEST), Kathmandu
      companyId: 'gid://shopify/Company/23214882981',
      contactId: 'gid://shopify/CompanyContact/2913140901'     // 05pramod07@gmail.com
    },
    paymentTerms: 'gid://shopify/PaymentTermsTemplate/4'       // Net 30
  },

  pokhara: {
    name: 'Pokhara Sports Mart',
    origins: ['https://pramodmaharjan.github.io'],
    collection: 'best-sellers',
    company: {
      locationId: 'gid://shopify/CompanyLocation/25475219621', // Pokhara Sports Mart (TEST), Pokhara
      companyId: 'gid://shopify/Company/23214915749',
      contactId: 'gid://shopify/CompanyContact/2913173669'     // pramod.maharjan.np@gmail.com
    },
    paymentTerms: 'gid://shopify/PaymentTermsTemplate/4'       // Net 30
  },

  retail: {
    name: 'Kick Culture',
    origins: ['https://pramodmaharjan.github.io'],
    collection: 'best-sellers',
    company: null,
    paymentTerms: 'gid://shopify/PaymentTermsTemplate/1'       // Due on receipt
  }
};
