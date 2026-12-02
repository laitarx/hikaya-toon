// Site settings. The buy buttons, the lead form and the private dashboard read them.
window.SITE = {
  gumroadUrl: 'https://374397930834.gumroad.com/l/hikaya-toon',  // empty = buttons show "قريباً"
  gumroadSubUrl: '',  // the $5/month membership (data-buy="sub" buttons); empty = those buttons show "قريباً"
  siteUrl: 'https://laitarx.github.io/hikaya-toon/',  // public address used for invite links
  price: '$49',                        // shown on every buy button
  // limited-time sale: until `until`, buy buttons show `price` (with the old price struck) and checkout carries the Gumroad code
  sale: { code: 'TOON15', price: '$15', until: '2026-12-09T20:59:00Z' },
  email: 'yusefai855@gmail.com',       // contact email shown in the footer (empty = hidden)
  // analytics backend (Supabase). Public by design: visitors can only call the tracking functions.
  supabaseUrl: 'https://xdermizqdbgxogbcbfpz.supabase.co',
  supabaseKey: 'sb_publishable_loPCPqHT7fQ-GrXhK5qSbA_tJWsCxfy',
};
