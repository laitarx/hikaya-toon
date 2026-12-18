// Site settings. The buy buttons, the lead form and the private dashboard read them.
window.SITE = {
  gumroadUrl: 'https://374397930834.gumroad.com/l/hikaya-toon',  // empty = buttons show "قريباً"
  gumroadSubUrl: '',  // the $5/month membership (data-buy="sub" buttons); empty = those buttons show "قريباً"
  siteUrl: 'https://laitarx.github.io/hikaya-toon/',  // marketing site (partner page lives here)
  appUrl: 'https://hikaya.yusefai.com/',  // invite links (?ref=CODE) open the cloud app: the code fills itself in and gives 3 free videos
  price: '$49',                        // shown on every buy button
  // sale with no end date: buy buttons show `price` (old price struck) + `label`, and checkout carries the Gumroad code.
  // Each invite link can switch it off from the dashboard (ref_links.discount). Remove this line to end the sale.
  sale: { code: 'TOON15', price: '$15', label: 'لفترة محدودة' },
  email: 'yusefai855@gmail.com',       // contact email shown in the footer (empty = hidden)
  // analytics backend (Supabase). Public by design: visitors can only call the tracking functions.
  supabaseUrl: 'https://xdermizqdbgxogbcbfpz.supabase.co',
  supabaseKey: 'sb_publishable_loPCPqHT7fQ-GrXhK5qSbA_tJWsCxfy',
};
