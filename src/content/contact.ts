// Norstar contact details shown in the footer. Supplied by the owner, 19 Oct 2026.
// A social link with an empty href renders as a dimmed "coming soon" icon, not a link.
export const email = 'info@norstarbf.com';

export const phone = { label: '+234 903 701 1471', href: 'tel:+2349037011471' };

export const address = {
  lines: ['Afolabi Bolaji Dr, Lekki', 'Eti-Osa', 'Lagos State'],
  maps: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Afolabi Bolaji Drive, Lekki Scheme II, Ajah, Lekki, Lagos State, Nigeria'),
};

// The pin on the "Find us" map (supplied by the owner, 19 Oct 2026).
export const location = {
  lat: 6.4462961,
  lon: 3.573056,
  maps: 'https://www.google.com/maps/search/?api=1&query=6.4462961%2C3.573056',
};

export type Social = { id: 'instagram' | 'linkedin' | 'tiktok' | "x"; label: string; handle: string; href: string };

export const socials: Social[] = [
  { id: 'instagram', label: 'Instagram', handle: '@norstar.ng', href: 'https://www.instagram.com/norstar.ng/' },
  { id: 'linkedin', label: 'LinkedIn', handle: '', href: '' },
  { id: 'tiktok', label: 'TikTok', handle: '', href: '' },
  { id: 'x', label: 'X', handle: '@norstarblock', href: 'https://x.com/norstarblock' },
];
