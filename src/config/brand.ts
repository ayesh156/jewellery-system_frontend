/**
 * Merge-friendly white-label brand configuration.
 * Switches between production showroom defaults and the Nebula Infinite Live Demo
 * based on `import.meta.env.VITE_DEMO_MODE`.
 */

export interface BrandConfig {
  isDemo: boolean;
  name: string;
  shortName: string;
  appTitle: string;
  tagline: string;
  address: string;
  city: string;
  country: string;
  phone: string;
  email: string;
  website: string;
  currency: string;
  receiptHeader: string;
  pawnHeader: string;
  logoUrl: string;
  fallbackLogoUrl: string;
}

/**
 * Generates an inline SVG diamond & monogram data URI in gold-and-amber tones
 * so demo logos render crisply without relying on external assets or subpath resolution.
 */
const DEMO_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
    <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fde68a"/>
      <stop offset="50%" stop-color="#f59e0b"/>
      <stop offset="100%" stop-color="#b45309"/>
    </linearGradient>
  </defs>
  <rect width="120" height="120" rx="24" fill="url(#bg)"/>
  <rect x="6" y="6" width="108" height="108" rx="20" fill="none" stroke="url(#gold)" stroke-width="2" stroke-opacity="0.45"/>
  <polygon points="60,22 86,44 60,96 34,44" fill="none" stroke="url(#gold)" stroke-width="3.5" stroke-linejoin="round"/>
  <polyline points="34,44 60,54 86,44" fill="none" stroke="url(#gold)" stroke-width="2.5" stroke-linejoin="round"/>
  <polyline points="47,22 60,44 73,22" fill="none" stroke="url(#gold)" stroke-width="2" stroke-linejoin="round"/>
  <line x1="60" y1="54" x2="60" y2="96" stroke="url(#gold)" stroke-width="2.5"/>
  <text x="60" y="76" text-anchor="middle" font-family="Georgia, serif" font-size="18" font-weight="700" fill="#fef3c7">A</text>
</svg>`;

export const DEMO_LOGO_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(DEMO_LOGO_SVG)}`;

const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true';

/**
 * Active brand configuration consumed by Layout, Login, Printables, and Demo seed data.
 */
export const BRAND: BrandConfig = isDemoMode
  ? {
      isDemo: true,
      name: 'Aurelia Gold & Jewellery',
      shortName: 'Aurelia Gold',
      appTitle: 'Aurelia Gold & Jewellery POS — Live Demo',
      tagline: 'Powered by Nebula Infinite',
      address: 'No. 42, Gold Arcade, Main Street, Matara',
      city: 'Matara',
      country: 'Sri Lanka',
      phone: '+94 78 323 3760',
      email: 'hello@nebulainfinite.com',
      website: 'nebulainfinite.com',
      currency: 'LKR',
      receiptHeader: 'Aurelia Gold & Jewellery',
      pawnHeader: 'Aurelia Gold & Jewellery — Pawning & Jewellery',
      logoUrl: DEMO_LOGO_DATA_URI,
      fallbackLogoUrl: DEMO_LOGO_DATA_URI,
    }
  : {
      isDemo: false,
      name: 'Onelka Jewellery',
      shortName: 'Onelka',
      appTitle: 'Onelka Jewellery - Management System',
      tagline: 'Exquisite Craftsmanship Since 1985',
      address: 'No. 125, Galle Road, Colombo 03',
      city: 'Colombo',
      country: 'Sri Lanka',
      phone: '+94 11 234 5678',
      email: 'onelkajewellery95@gmail.com',
      website: 'www.onelkajewellery.lk',
      currency: 'LKR',
      receiptHeader: 'Onelka Jewellery',
      pawnHeader: 'Onelka Jewellery',
      logoUrl: `${import.meta.env.BASE_URL}logo.jpg`,
      fallbackLogoUrl: DEMO_LOGO_DATA_URI,
    };

/**
 * Helper `onError` handler for brand logo `<img>` elements so missing `/logo.jpg`
 * gracefully falls back to the inline SVG monogram without broken image icons.
 */
export function handleBrandLogoError(e: React.SyntheticEvent<HTMLImageElement>): void {
  const img = e.currentTarget;
  if (img.dataset.fallbackApplied === 'true') return;
  img.dataset.fallbackApplied = 'true';
  img.src = BRAND.fallbackLogoUrl;
}
