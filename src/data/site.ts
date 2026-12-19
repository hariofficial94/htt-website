// Site-wide settings. Edit values here; every page reads from this file.

export const site = {
  name: 'Hari The Teacher',
  url: 'https://haritheteacher.com',
  // WhatsApp number in international format, digits only (same as the old site)
  whatsapp: '918848389981',
  whatsappMessage: 'Hi Hari, I would like to know more about 1:1 Maths tuition for my child.',
  // Web app URL of the "HTT Website Intake" Apps Script (apps-script/intake).
  // While blank, the enquiry form opens WhatsApp instead.
  intakeUrl: '',
  positioning:
    "I teach Maths and Science. But mostly, what I do is figure out why learning isn't working for a specific student — and fix that.",
};

export const whatsappLink = () =>
  `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(site.whatsappMessage)}`;

// Main menu. Pages not built yet will be added in later steps.
export const nav = [
  { label: 'How it works', href: '/how-it-works' },
  { label: 'About', href: '/about' },
  { label: 'FAQ', href: '/faq' },
];

// "Watch me teach" videos. Add 3–6 entries.
// type 'youtube': id = the part after v= in the YouTube link.
// type 'instagram': url = the Reel link, thumb = an image in /public/videos/.
export type Video =
  | { type: 'youtube'; id: string; title: string }
  | { type: 'instagram'; url: string; thumb: string; title: string };

export const videos: Video[] = [
  // { type: 'youtube', id: 'XXXXXXXXXXX', title: 'Why fractions break algebra' },
];

export const social = {
  youtube: '', // e.g. https://www.youtube.com/@haritheteacher
  instagram: '', // e.g. https://www.instagram.com/haritheteacher
};
