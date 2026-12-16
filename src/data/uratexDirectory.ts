import { CardThemeCategory, CardThemeId } from '../types/suite';

export const COMPANY_ENTITIES = [
  'MULTIFLEX RNC PHILS., INC.',
  'POLYFOAM RGC-INTERNATIONAL CORPORATION',
  'MULTIMAX INDUSTRIES CORPORATION',
  'POLYFLEX INDUSTRIES',
  'RGC TEXTILE MANUFACTURING CORP.',
  'URATEX AUTOMOTIVE',
  'MAXIFLEX PHILIPPINES CORP.',
  'RONAC',
  'Ronac Home & living',
  'MULTICAN',
  'MARIGOLD 7G PHILIPPINES CORP.',
] as const;

export const OFFICE_ADDRESSES = [
  {
    label: 'Muntinlupa (Main)',
    value:
      'Km. 23 East Service Rd. South Super Highway, Cupang, Muntinlupa City, 1771 Metro Manila',
  },
  {
    label: 'Valenzuela',
    value: '1608 Sapang Bakaw Street, East Service Road, Lawang Bato, Valenzuela City',
  },
  {
    label: 'Cebu',
    value: 'Plaridel Street, Barangay Umapad Mandaue City, Cebu, 6014',
  },
  {
    label: 'Marikina',
    value: '#50 Marcos Highway, Tayug, Marikina City, 1800',
  },
  {
    label: 'Pasig',
    value: '442 Evangelista Ave, Pasig, 1610 Metro Manila',
  },
  {
    label: 'Laguna',
    value: 'RGC Compound, Canlubang Industrial Estate, Bo. Pittland, Cabuyao City, Laguna',
  },
  {
    label: 'Silay City',
    value: 'Hofelina Subv, Brgy Mambulac, Silay City 6116',
  },
  {
    label: 'Butuan',
    value: 'J.C. Aquino Ave., Libertad, Butuan City, Agusan Del Norte, 8600',
  },
  {
    label: 'Cagayan De Oro',
    value: 'Zone 5, Brgy. Cugman, Cagayan De Oro City, Misamis Oriental, 9000',
  },
  {
    label: 'Davao (Talomo)',
    value: 'Km. 11 Mac Arthur Highway, Barangay Bago Aplaya, Talomo District, Davao City 8000',
  },
  {
    label: 'Davao (Buhangin)',
    value:
      'Km. 8 Davao-Agusan National Highway corner Belen Road, Barangay Vicente Hizon Sr., Buhangin District, Davao City 8000',
  },
  {
    label: 'GenSan',
    value: 'Brgy. Apopong, National Highway, General Santos City',
  },
  {
    label: 'Iloilo',
    value: 'Brgy Cabugao Sur, Sta Barbara, Iloilo 5002',
  },
  {
    label: 'Bacoor',
    value: 'Km 17 Aguinaldo Hi-way Panapaan 6 Bacoor City Cavite',
  },
  {
    label: 'CamSur',
    value: '#904 National Road, San Agustin, Pili, Camarines Sur 4418',
  },
  {
    label: 'Pangasinan',
    value: 'Purok 6 Nancayasan Urdaneta, Pangasinan',
  },
  {
    label: 'QC (Miller)',
    value: '32 Miller St., Brgy. Bungad, San Francisco del Monte, Quezon City, 1105',
  },
  {
    label: 'Isabela',
    value: 'Km 334 Maharlika Highway, Brgy Quezon San Isidro Isabela',
  },
  {
    label: 'Bulacan',
    value: 'Plaridel, Pulilan Bypass Road, Brgy. Parulan, Plaridel Bulacan',
  },
  {
    label: 'San Juan',
    value: '424 Ortigas Avenue Brgy North Greenhills San Juan City',
  },
  {
    label: 'Makati',
    value: 'Lot 6 Blk 3 Phase 2 Paseo De Magallanes Brgy. Magallanes Makati',
  },
  {
    label: 'QC (Lagro)',
    value: 'B125 L6 Quirino Highway Greater Lagro, Quezon City',
  },
  {
    label: 'Mandaluyong',
    value: 'Lot 15 C Blk 318 Shaw Blvd, Mandaluyong City',
  },
  {
    label: 'Paranaque',
    value: 'Km 18 East Service Rd San Martin de Porres Sucat Paranaque',
  },
  {
    label: 'Tacloban',
    value: 'Brgy 88 Airport Road San Jose Tacloban City, Leyte 6500',
  },
] as const;

export interface CardThemeSpec {
  id: CardThemeId;
  name: string;
  category: CardThemeCategory;
  description: string;
  accentColor: string;
  headerGradient: string;
  waveColor: string;
  badgeColor: string;
}

export const CARD_THEME_CATEGORIES: {
  id: 'all' | CardThemeCategory;
  label: string;
}[] = [
  { id: 'all', label: 'All Themes' },
  { id: 'corporate', label: 'Corporate' },
  { id: 'personal', label: 'Personal Styles' },
  { id: 'season', label: 'Seasons' },
  { id: 'event', label: 'Events & Celebrations' },
];

export const CARD_THEMES: CardThemeSpec[] = [
  // Corporate & Classic
  {
    id: 'classic-blue',
    name: 'Uratex Blue',
    category: 'corporate',
    description: 'Signature corporate blue with crisp white wave',
    accentColor: '#0054A6',
    headerGradient: 'linear-gradient(135deg, #0054A6 0%, #0D6EFD 100%)',
    waveColor: '#0054A6',
    badgeColor: '#0054A6',
  },
  {
    id: 'deep-navy',
    name: 'Executive Navy',
    category: 'corporate',
    description: 'Deep institutional navy for leadership & ops',
    accentColor: '#002B5C',
    headerGradient: 'linear-gradient(135deg, #001B3A 0%, #003876 100%)',
    waveColor: '#002B5C',
    badgeColor: '#002B5C',
  },
  {
    id: 'emerald-corporate',
    name: 'Showroom Teal',
    category: 'corporate',
    description: 'Refined slate-teal for retail & client teams',
    accentColor: '#0F766E',
    headerGradient: 'linear-gradient(135deg, #0F5E59 0%, #0F766E 100%)',
    waveColor: '#0F766E',
    badgeColor: '#0F766E',
  },
  {
    id: 'slate-minimal',
    name: 'Obsidian Slate',
    category: 'corporate',
    description: 'Modern dark graphite card header',
    accentColor: '#1E293B',
    headerGradient: 'linear-gradient(135deg, #0F172A 0%, #334155 100%)',
    waveColor: '#1E293B',
    badgeColor: '#1E293B',
  },

  // Personal Styles (All Genders & Ages)
  {
    id: 'coral-rose',
    name: 'Blush Coral',
    category: 'personal',
    description: 'Soft rose-coral glow with expressive modern energy',
    accentColor: '#BE185D',
    headerGradient: 'linear-gradient(135deg, #BE123C 0%, #EC4899 55%, #FB7185 100%)',
    waveColor: '#BE185D',
    badgeColor: '#BE185D',
  },
  {
    id: 'lavender-dusk',
    name: 'Lavender Dusk',
    category: 'personal',
    description: 'Calm periwinkle-violet with creative pastel balance',
    accentColor: '#6D28D9',
    headerGradient: 'linear-gradient(135deg, #4C1D95 0%, #7C3AED 55%, #A78BFA 100%)',
    waveColor: '#6D28D9',
    badgeColor: '#6D28D9',
  },
  {
    id: 'sage-botanical',
    name: 'Sage Botanical',
    category: 'personal',
    description: 'Grounded eucalyptus & sage for calm clarity',
    accentColor: '#2F6649',
    headerGradient: 'linear-gradient(135deg, #1E4631 0%, #3F7D58 60%, #6FA883 100%)',
    waveColor: '#2F6649',
    badgeColor: '#2F6649',
  },
  {
    id: 'terracotta-warm',
    name: 'Warm Terracotta',
    category: 'personal',
    description: 'Earthy sunlit clay & warm amber sophistication',
    accentColor: '#B45309',
    headerGradient: 'linear-gradient(135deg, #7C2D12 0%, #C2410C 55%, #F59E0B 100%)',
    waveColor: '#B45309',
    badgeColor: '#B45309',
  },
  {
    id: 'royal-plum',
    name: 'Royal Plum',
    category: 'personal',
    description: 'Rich jewel-toned plum with poised character',
    accentColor: '#7E22CE',
    headerGradient: 'linear-gradient(135deg, #4A044E 0%, #7E22CE 55%, #C084FC 100%)',
    waveColor: '#7E22CE',
    badgeColor: '#7E22CE',
  },
  {
    id: 'ocean-mint',
    name: 'Ocean Mint',
    category: 'personal',
    description: 'Fresh aqua-cyan with bright youthful vitality',
    accentColor: '#0E7490',
    headerGradient: 'linear-gradient(135deg, #164E63 0%, #0891B2 55%, #2DD4BF 100%)',
    waveColor: '#0E7490',
    badgeColor: '#0E7490',
  },
  {
    id: 'champagne-bronze',
    name: 'Heritage Bronze',
    category: 'personal',
    description: 'Timeless espresso & warm bronze distinction',
    accentColor: '#78350F',
    headerGradient: 'linear-gradient(135deg, #29180D 0%, #78350F 55%, #D97706 100%)',
    waveColor: '#78350F',
    badgeColor: '#78350F',
  },
  {
    id: 'crimson-bold',
    name: 'Crimson Bold',
    category: 'personal',
    description: 'Confident ruby-crimson with vibrant contrast',
    accentColor: '#B91C1C',
    headerGradient: 'linear-gradient(135deg, #7F1D1D 0%, #DC2626 58%, #F87171 100%)',
    waveColor: '#B91C1C',
    badgeColor: '#B91C1C',
  },

  // Seasons
  {
    id: 'season-spring',
    name: 'Spring Blossom',
    category: 'season',
    description: 'Cherry blossom pink & fresh spring morning breeze',
    accentColor: '#9D174D',
    headerGradient: 'linear-gradient(135deg, #9D174D 0%, #EC4899 52%, #86EFAC 100%)',
    waveColor: '#9D174D',
    badgeColor: '#9D174D',
  },
  {
    id: 'season-summer',
    name: 'Summer Coast',
    category: 'season',
    description: 'Sunlit ocean azure & bright tropical reef',
    accentColor: '#0369A1',
    headerGradient: 'linear-gradient(135deg, #0369A1 0%, #0EA5E9 55%, #38BDF8 100%)',
    waveColor: '#0369A1',
    badgeColor: '#0369A1',
  },
  {
    id: 'season-autumn',
    name: 'Autumn Harvest',
    category: 'season',
    description: 'Golden maple leaf, spiced amber & cinnamon',
    accentColor: '#9A3412',
    headerGradient: 'linear-gradient(135deg, #7C2D12 0%, #EA580C 52%, #FBBF24 100%)',
    waveColor: '#9A3412',
    badgeColor: '#9A3412',
  },
  {
    id: 'season-winter',
    name: 'Winter Frost',
    category: 'season',
    description: 'Crisp glacier ice & cool arctic twilight',
    accentColor: '#1D4ED8',
    headerGradient: 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 58%, #93C5FD 100%)',
    waveColor: '#1D4ED8',
    badgeColor: '#1D4ED8',
  },

  // Events & Celebrations
  {
    id: 'event-christmas',
    name: 'Holiday Evergreen',
    category: 'event',
    description: 'Festive pine green & warm holiday crimson',
    accentColor: '#166534',
    headerGradient: 'linear-gradient(135deg, #14532D 0%, #166534 55%, #B91C1C 100%)',
    waveColor: '#166534',
    badgeColor: '#166534',
  },
  {
    id: 'event-lunar',
    name: 'Lunar Fortune',
    category: 'event',
    description: 'Auspicious crimson scarlet & celebration gold',
    accentColor: '#B91C1C',
    headerGradient: 'linear-gradient(135deg, #7F1D1D 0%, #DC2626 58%, #F59E0B 100%)',
    waveColor: '#B91C1C',
    badgeColor: '#B91C1C',
  },
  {
    id: 'event-valentine',
    name: 'Rose Romance',
    category: 'event',
    description: 'Velvety ruby rose & heartfelt warm blush',
    accentColor: '#BE123C',
    headerGradient: 'linear-gradient(135deg, #881337 0%, #E11D48 58%, #FDA4AF 100%)',
    waveColor: '#BE123C',
    badgeColor: '#BE123C',
  },
  {
    id: 'event-pride',
    name: 'Pride Horizon',
    category: 'event',
    description: 'Inclusive celebration spectrum with crisp indigo anchor',
    accentColor: '#4338CA',
    headerGradient:
      'linear-gradient(135deg, #DC2626 0%, #EA580C 20%, #D97706 40%, #059669 60%, #2563EB 80%, #7C3AED 100%)',
    waveColor: '#4338CA',
    badgeColor: '#4338CA',
  },
  {
    id: 'event-jubilee',
    name: 'Golden Jubilee',
    category: 'event',
    description: 'Anniversary obsidian & celebratory gold shimmer',
    accentColor: '#92400E',
    headerGradient: 'linear-gradient(135deg, #111827 0%, #92400E 55%, #F59E0B 100%)',
    waveColor: '#92400E',
    badgeColor: '#92400E',
  },
  {
    id: 'event-graduation',
    name: 'Honor & Milestone',
    category: 'event',
    description: 'Achievement emerald & ceremonial gold trim',
    accentColor: '#065F46',
    headerGradient: 'linear-gradient(135deg, #064E3B 0%, #059669 62%, #D97706 100%)',
    waveColor: '#065F46',
    badgeColor: '#065F46',
  },
  {
    id: 'event-fiesta',
    name: 'Tropical Fiesta',
    category: 'event',
    description: 'Vibrant festival coral, sun mango & coastal teal',
    accentColor: '#C2410C',
    headerGradient: 'linear-gradient(135deg, #E11D48 0%, #F59E0B 50%, #0D9488 100%)',
    waveColor: '#C2410C',
    badgeColor: '#C2410C',
  },
];

export function getCardThemeSpec(themeId: CardThemeId): CardThemeSpec {
  return CARD_THEMES.find((t) => t.id === themeId) || CARD_THEMES[0];
}

export const DEFAULT_CARD_BANNER_URL = '/assets/default-card-banner.jpg';

export function resolveCardBannerImage(bannerUrl?: string | null): string | null {
  const trimmed = (bannerUrl ?? '').trim();
  if (trimmed === 'none') return null;
  if (trimmed) return trimmed;
  return DEFAULT_CARD_BANNER_URL;
}

