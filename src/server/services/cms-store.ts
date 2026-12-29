import fs from 'node:fs';
import path from 'node:path';
import { revalidateTag, unstable_cache } from 'next/cache';
import type postgres from 'postgres';
import { sql } from '@/lib/db';
import {
  SEED_FLEET_VEHICLES,
  SEED_PRODUCTS_ALL,
  SEED_STAY_PROPERTIES,
} from '@/lib/db/seed-data';
import type {
  CarHireBookingRecord,
  CmsCategoryItem,
  CmsPageConfig,
  ConnectivityFibreXConfig,
  FleetVehicleView,
  ProductCatalogItem,
  StayBookingRecord,
  StayCarBundleOfferConfig,
  StayCategoryItem,
  StayManualBlockRecord,
  StayPropertyView,
} from '@/types';
import {
  DEFAULT_STAY_CAR_BUNDLE,
} from '@/lib/stay-availability';
import { SUV_OFFICIAL_RATES_KOBO } from '@/lib/car-hire-pricing';

const CURRENT_SEED_VERSION = 7;

const FLAGSHIP_STAY_ID = '31111111-1111-4111-8111-111111111101';
const LEGACY_KAURA_INTRO =
  'Experience comfort, convenience and relaxation in our fully furnished apartment, thoughtfully designed to provide a cosy, homely and enjoyable stay for individuals, families and business travellers.';
const LEGACY_KAURA_PROMISE =
  'A comfortable home away from home, where convenience meets relaxation and every detail is designed to make your stay enjoyable.';

const LEGACY_ROOM_RATES_KOBO: Record<string, number[]> = {
  'room-kaura-deluxe-1': [5800000],
  'room-kaura-deluxe-2': [5500000],
  'room-kaura-double-1': [5500000],
  'room-kaura-double-2': [5000000],
};

function upgradeLegacyStayImageUrl(url: string): string {
  if (
    url.startsWith('/images/stays/prince-and-princess/') &&
    url.toLowerCase().endsWith('.jpg')
  ) {
    return `${url.slice(0, -4)}.webp`;
  }
  return url;
}

function replaceLegacyPropertyLabel(text: string): string {
  return text
    .replace(/4-Bedroom Luxury [Dd]uplex/g, '4-Bedroom Bungalow')
    .replace(/4-Bedroom Shortlet [Dd]uplex/g, '4-Bedroom Shortlet Bungalow')
    .replace(/Short-Let [Dd]uplex/g, 'Short-Let Bungalow')
    .replace(/4-bedroom Kaura [Dd]uplex/gi, '4-bedroom Kaura bungalow')
    .replace(/4-bedroom [Dd]uplex/gi, '4-bedroom bungalow')
    .replace(/residential [Dd]uplexes/gi, 'residential bungalows')
    .replace(/large [Dd]uplexes/gi, 'large multi-bedroom homes');
}

function ensureKitchenInFlagshipCollage(images: string[]): string[] {
  const kitchenPath = '/images/stays/prince-and-princess/equipped-kitchen.webp';
  const diningPath = '/images/stays/prince-and-princess/dining-and-coffee-bar.webp';
  if (images[3] === diningPath && images.includes(kitchenPath)) {
    const withoutKitchen = images.filter((u) => u !== kitchenPath);
    return [
      ...withoutKitchen.slice(0, 3),
      kitchenPath,
      ...withoutKitchen.slice(3),
    ];
  }
  return images;
}

export interface CmsDatabaseState {
  seedVersion?: number;
  products: ProductCatalogItem[];
  categories: CmsCategoryItem[];
  stayCategories: StayCategoryItem[];
  stayProperties: StayPropertyView[];
  fleetVehicles: FleetVehicleView[];
  pages: CmsPageConfig[];
  connectivityFibreX?: ConnectivityFibreXConfig;
  stayCarBundle?: StayCarBundleOfferConfig;
  stayBookings?: StayBookingRecord[];
  stayManualBlocks?: StayManualBlockRecord[];
  carHireBookings?: CarHireBookingRecord[];
}

export const DEFAULT_CONNECTIVITY_FIBREX: ConnectivityFibreXConfig = {
  eyebrow: 'Secondary Service • Fixed Fiber Broadband',
  headline: 'MTN FibreX Broadband Installation & Data Plans',
  description:
    'Looking for uncapped wired fiber instead of a 5G/4G router? Check MTN FibreX estate coverage in Abuja, book installation, or renew your monthly plan.',
  plans: [
    {
      id: 'fibrex-lite',
      speed: '30 Mbps',
      name: 'FibreX Lite',
      description:
        'Great for everyday home browsing, remote work, and streaming.',
      priceNaira: 25000,
      features: [
        'Unlimited monthly data',
        'Dual-band Wi-Fi 5 router included',
        'Connects up to 12 devices',
      ],
      featured: false,
    },
    {
      id: 'fibrex-pro',
      speed: '100 Mbps',
      name: 'FibreX Pro',
      description:
        'Built for 4K streaming, video calls, and busy family households.',
      priceNaira: 45000,
      features: [
        'Unlimited monthly data',
        'Wi-Fi 6 Gigabit router included',
        'Connects up to 35 devices',
      ],
      featured: true,
    },
    {
      id: 'fibrex-ultra',
      speed: '250 Mbps',
      name: 'FibreX Ultra',
      description: 'High-capacity fiber for large multi-bedroom homes and office teams.',
      priceNaira: 90000,
      features: [
        'Unlimited monthly data',
        'Static IP option available',
        'Priority technician support',
      ],
      featured: false,
    },
  ],
};

export const DEFAULT_STAY_CATEGORIES: StayCategoryItem[] = [
  {
    id: 'stay-cat-bungalow',
    name: 'Short-Let Bungalow',
    description:
      '4-bedroom and multi-room residential bungalows available per room or whole apartment.',
    isActive: true,
  },
  {
    id: 'stay-cat-suite',
    name: 'Executive Suite',
    description:
      '1-to-2 bedroom furnished corporate suites for short and monthly stays.',
    isActive: true,
  },
  {
    id: 'stay-cat-penthouse',
    name: 'Diplomatic Penthouse',
    description:
      '3-bedroom diplomatic and executive penthouses in central Abuja districts.',
    isActive: true,
  },
  {
    id: 'stay-cat-villa',
    name: 'Luxury Villa',
    description:
      'Large multi-bedroom private compounds for families and visiting delegations.',
    isActive: true,
  },
];

const DEFAULT_CATEGORIES: CmsCategoryItem[] = [
  {
    id: 'CLOTHING',
    label: 'Clothing & Ready-to-Wear',
    division: 'FASHION_BOUTIQUE',
    description:
      'Safari jackets, merino knitwear, Italian cotton trousers, and silk shirts at Suite 83, H&A Plaza, Wuye.',
    isActive: true,
  },
  {
    id: 'SHOES',
    label: 'Shoes & Footwear',
    division: 'FASHION_BOUTIQUE',
    description:
      'Hand-burnished Venetian calfskin loafers and Italian dress footwear (EU 39–45).',
    isActive: true,
  },
  {
    id: 'BAGS',
    label: 'Bags & Leather Goods',
    division: 'FASHION_BOUTIQUE',
    description:
      'Full-grain pebble leather totes, weekenders, and executive laptop briefcases.',
    isActive: true,
  },
  {
    id: 'ACCESSORIES',
    label: 'Accessories',
    division: 'FASHION_BOUTIQUE',
    description:
      'Polarized titanium & acetate eyewear, belts, and executive accessories.',
    isActive: true,
  },
  {
    id: 'MTN_HARDWARE',
    label: 'MTN 5G/4G Routers & MiFis',
    division: 'MTN_SERVICES',
    description:
      'Official MTN 5G Wi-Fi 6 broadband routers, 4G pocket MiFis, and high-gain outdoor CPE units.',
    isActive: true,
  },
  {
    id: 'MTN_SERVICE_PLAN',
    label: 'MTN FibreX Service Plans',
    division: 'MTN_SERVICES',
    description:
      'Uncapped MTN FibreX home and corporate fiber broadband plans in Abuja.',
    isActive: true,
  },
];

const DEFAULT_PAGES: CmsPageConfig[] = [
  {
    path: '/',
    pageName: 'Homepage (/)',
    heroEyebrow: 'Wear It • Connect It • Stay in It • Move with It',
    heroHeadline: 'Fashion, Connectivity, Stays & Mobility in Abuja.',
    heroDescription:
      'Shop menswear and leather goods at Lifestyle Collections, order MTN 5G routers & Pocket MiFis from Lifestyle Connectivity, book our 4-bedroom Kaura bungalow, or hire a chauffeur through Lifestyle Logistics.',
    primaryCtaText: 'Shop Lifestyle Collections',
    primaryCtaHref: '/shop/clothes',
    secondaryCtaText: 'Shop MTN 5G Devices',
    secondaryCtaHref: '/connectivity',
    announcementText: '',
    heroTiles: [
      {
        id: 'tile-collections',
        label: 'Lifestyle Collections',
        subtitle: 'Menswear, footwear & leather goods',
        imageUrl:
          'https://lh3.googleusercontent.com/aida-public/AB6AXuAl7IfgBa4_j7Svf1aBlGZZYudSQ6ex1UhlSfAa0pHzaJQ_9wxGPfhiFQBVQH5DnXDRNl-nzqFObFITardgt7h1B0irH7fZBIAB_UHxztlCf_GUy36IPSwsP3By5dX3FCd1qJ0-GzYgqDoX9zYfCnswuBfyhWbikpC8d16W-4EJEqKoaFmwmUKMdmD_mGBFeLDX4PA56UHjXJ_s7-KrD5Dai5o1E8D-WKBLa-XfHLQ',
        href: '/shop/clothes',
      },
      {
        id: 'tile-connectivity',
        label: 'Lifestyle Connectivity',
        subtitle: 'MTN 5G Routers, MiFis & Devices',
        imageUrl: '/images/connectivity/mtn-5g-router-studio-01.webp',
        href: '/connectivity',
      },
      {
        id: 'tile-home',
        label: 'Lifestyle Home',
        subtitle: '4-bedroom Kaura bungalow & stays',
        imageUrl: '/images/stays/prince-and-princess/living-room-hero.webp',
        href: '/stays',
      },
      {
        id: 'tile-logistics',
        label: 'Lifestyle Logistics',
        subtitle: 'Chauffeur car hire & airport pickup',
        imageUrl:
          'https://lh3.googleusercontent.com/aida-public/AB6AXuBmKgbZlpIx1HeNKCcL6fhBhJWCcmX1zwBT51WesX6fW5tausNeOqvB-n6h6SV-wQloPOhJGkIC5kGvhl6Z-g_1Zb9wxvZQ7W2o1wANttJIbTHY3wa_SpRo6WmP8qybamg0WkeucjcPYYNSsH9cOhh_QS5z3kVGL77iWn5m8Tz1HYuMfNcn3QkVzbqBOYuavnRKraDn9XKNYmdqaElY96Y_jb9ZZ4G38GlvPgnPt_s',
        href: '/car-hire',
      },
    ],
    customSections: [],
    updatedAt: new Date().toISOString(),
  },
  {
    path: '/shop/clothes',
    pageName: 'Lifestyle Collections (/shop/clothes)',
    heroEyebrow: 'Lifestyle Collections • Wuye, Abuja',
    heroHeadline: 'Lifestyle Collections',
    heroDescription:
      'Menswear, leather footwear, bags, and accessories available for Abuja delivery or free in-store pickup.',
    primaryCtaText: 'Shop All Items',
    primaryCtaHref: '/shop/clothes',
    announcementText: '',
    heroTiles: [],
    customSections: [],
    updatedAt: new Date().toISOString(),
  },
  {
    path: '/connectivity',
    pageName: 'Lifestyle Connectivity (/connectivity)',
    heroEyebrow: 'Lifestyle Connectivity • Official MTN Devices',
    heroHeadline: 'MTN 5G Routers, Pocket MiFis & Devices.',
    heroDescription:
      'Order genuine MTN 5G Broadband Routers, Pocket MiFis, 4G CAT4 routers, Outdoor 5G ODU kits, and smartphones for Abuja delivery, nationwide dispatch, or free Wuye store pickup.',
    primaryCtaText: 'Shop MTN Devices',
    primaryCtaHref: '#mtn-devices',
    secondaryCtaText: 'FibreX Broadband',
    secondaryCtaHref: '#fibrex-section',
    announcementText: '',
    heroTiles: [],
    customSections: [],
    updatedAt: new Date().toISOString(),
  },
  {
    path: '/mtn-services/fibrex',
    pageName: 'Lifestyle Connectivity & FibreX (/mtn-services/fibrex)',
    heroEyebrow: 'Lifestyle Connectivity • Official MTN Devices',
    heroHeadline: 'MTN 5G Routers, Pocket MiFis & FibreX.',
    heroDescription:
      'Shop official MTN 5G Broadband Routers, Pocket MiFis, 4G routers, ODU kits, and smartphones—or check MTN FibreX home broadband coverage below.',
    primaryCtaText: 'Shop MTN Devices',
    primaryCtaHref: '#mtn-devices',
    secondaryCtaText: 'Check FibreX Coverage',
    secondaryCtaHref: '#fibrex-section',
    announcementText: '',
    heroTiles: [],
    customSections: [],
    updatedAt: new Date().toISOString(),
  },
  {
    path: '/stays',
    pageName: 'Lifestyle Home (/stays)',
    heroEyebrow: 'Lifestyle Home • Prince & Princess Estate, Kaura',
    heroHeadline: '4-Bedroom Shortlet Bungalow',
    heroDescription:
      'Four en-suite bedrooms available individually or as a whole apartment in Kaura District, Abuja.',
    primaryCtaText: 'List Your Property for Management',
    primaryCtaHref: '#property-management',
    announcementText: '',
    heroTiles: [],
    customSections: [],
    updatedAt: new Date().toISOString(),
  },
  {
    path: '/car-hire',
    pageName: 'Lifestyle Logistics (/car-hire)',
    heroEyebrow: 'Lifestyle Logistics • Abuja & Nationwide',
    heroHeadline: 'Chauffeur Car Hire & Airport Transfers',
    heroDescription:
      'Driver-operated sedans, Prado SUVs, and passenger vans for Abuja city rides, Nnamdi Azikiwe Airport (ABV) pickups, inter-state charters across all 36 states, and parcel dispatch.',
    primaryCtaText: 'BOOK A CAR ON WHATSAPP',
    primaryCtaHref: '#car-hire-console',
    announcementText: '',
    heroTiles: [],
    customSections: [],
    updatedAt: new Date().toISOString(),
  },
  {
    path: '/about',
    pageName: 'About Us (/about)',
    heroEyebrow: 'Lifestyle Corporate Networks Ltd.',
    heroHeadline: 'Four Services Under One Abuja Company.',
    heroDescription:
      'Headquartered in Garki, Abuja, Lifestyle Corporate Networks Ltd. operates Lifestyle Collections, Lifestyle Connectivity, Lifestyle Home, and Lifestyle Logistics.',
    primaryCtaText: 'View Locations & Phones',
    primaryCtaHref: '/contact',
    heroTiles: [],
    customSections: [],
    updatedAt: new Date().toISOString(),
  },
  {
    path: '/contact',
    pageName: 'Contact & Locations (/contact)',
    heroEyebrow: 'Abuja Locations & Phone Lines',
    heroHeadline: 'Visit or Call Us',
    heroDescription:
      'Stop by Lifestyle Collections in Wuye, visit our Garki office, or reach our Abuja team by phone and WhatsApp.',
    primaryCtaText: 'Chat on WhatsApp',
    primaryCtaHref: 'https://wa.me/2348064912969',
    heroTiles: [],
    customSections: [],
    updatedAt: new Date().toISOString(),
  },
  {
    path: '/faqs',
    pageName: 'FAQs (/faqs)',
    heroEyebrow: 'Support & Policies',
    heroHeadline: 'Frequently Asked Questions',
    heroDescription:
      'Answers about Lifestyle Collections, returns, Lifestyle Connectivity, Lifestyle Home, and Lifestyle Logistics.',
    primaryCtaText: 'Chat on WhatsApp',
    primaryCtaHref: 'https://wa.me/2348064912969',
    heroTiles: [],
    customSections: [],
    updatedAt: new Date().toISOString(),
  },
];

const STORE_FILE_PATH = path.join(process.cwd(), '.data', 'cms-store.json');

function createInitialState(): CmsDatabaseState {
  return {
    seedVersion: CURRENT_SEED_VERSION,
    products: structuredClone(SEED_PRODUCTS_ALL),
    categories: structuredClone(DEFAULT_CATEGORIES),
    stayCategories: structuredClone(DEFAULT_STAY_CATEGORIES),
    stayProperties: structuredClone(SEED_STAY_PROPERTIES),
    fleetVehicles: structuredClone(SEED_FLEET_VEHICLES),
    pages: structuredClone(DEFAULT_PAGES),
    connectivityFibreX: structuredClone(DEFAULT_CONNECTIVITY_FIBREX),
    stayCarBundle: structuredClone(DEFAULT_STAY_CAR_BUNDLE),
    stayBookings: [],
    stayManualBlocks: [],
    carHireBookings: [],
  };
}

function normalizeStayProperty(
  persisted: Partial<StayPropertyView> & { id: string },
  persistedVersion = CURRENT_SEED_VERSION
): StayPropertyView {
  const seedMatch =
    SEED_STAY_PROPERTIES.find((s) => s.id === persisted.id) ??
    SEED_STAY_PROPERTIES[0]!;

  const isKauraFlagship = persisted.id === FLAGSHIP_STAY_ID;
  const shouldUpgradeV6 = persistedVersion < 6;

  const hasLegacyKauraImages =
    isKauraFlagship &&
    (!Array.isArray(persisted.images) ||
      persisted.images.length === 0 ||
      persisted.images[0]?.startsWith('https://lh3.googleusercontent.com/'));

  const hasLegacyKauraRoomImages =
    isKauraFlagship &&
    (!Array.isArray(persisted.rooms) ||
      persisted.rooms.length === 0 ||
      persisted.rooms[0]?.imageUrl?.startsWith(
        'https://lh3.googleusercontent.com/'
      ));

  const rawSlug = persisted.slug ?? seedMatch.slug;
  const normalizedSlug =
    isKauraFlagship && shouldUpgradeV6 && rawSlug.includes('kaura-4-bedroom')
      ? seedMatch.slug
      : rawSlug;

  const rawTitle = persisted.title ?? seedMatch.title;
  const normalizedTitle =
    isKauraFlagship && shouldUpgradeV6
      ? replaceLegacyPropertyLabel(rawTitle)
      : rawTitle;

  const rawCategory = persisted.category || seedMatch.category || 'Short-Let Bungalow';
  const normalizedCategory = shouldUpgradeV6
    ? replaceLegacyPropertyLabel(rawCategory)
    : rawCategory;

  const rawSubtitle = persisted.subtitle ?? seedMatch.subtitle;
  const normalizedSubtitle =
    isKauraFlagship && shouldUpgradeV6 && rawSubtitle.includes('2 Double Beds')
      ? seedMatch.subtitle
      : rawSubtitle;

  const rawNightly =
    typeof persisted.nightlyRateKobo === 'number'
      ? persisted.nightlyRateKobo
      : seedMatch.nightlyRateKobo;
  const normalizedNightly =
    isKauraFlagship && shouldUpgradeV6 && rawNightly === 12000000
      ? seedMatch.nightlyRateKobo
      : rawNightly;

  const rawWeekly =
    typeof persisted.weeklyRateKobo === 'number'
      ? persisted.weeklyRateKobo
      : seedMatch.weeklyRateKobo;
  const normalizedWeekly =
    isKauraFlagship && shouldUpgradeV6 && rawWeekly === 78000000
      ? seedMatch.weeklyRateKobo
      : rawWeekly;

  const rawMonthly =
    typeof persisted.monthlyRateKobo === 'number'
      ? persisted.monthlyRateKobo
      : seedMatch.monthlyRateKobo;
  const normalizedMonthly =
    isKauraFlagship && shouldUpgradeV6 && rawMonthly === 295000000
      ? seedMatch.monthlyRateKobo
      : rawMonthly;

  const rawAboutIntro =
    persisted.aboutIntro &&
    persisted.aboutIntro.trim().length > 0 &&
    persisted.aboutIntro.trim() !== LEGACY_KAURA_INTRO
      ? persisted.aboutIntro
      : seedMatch.aboutIntro;
  const normalizedAboutIntro =
    isKauraFlagship && shouldUpgradeV6
      ? replaceLegacyPropertyLabel(rawAboutIntro)
      : rawAboutIntro;

  const seedRoomsById = new Map(seedMatch.rooms.map((r) => [r.id, r]));
  const normalizedRooms =
    !hasLegacyKauraRoomImages &&
    Array.isArray(persisted.rooms) &&
    persisted.rooms.length > 0
      ? persisted.rooms.map((room) => {
          const seedRoom = seedRoomsById.get(room.id);
          const legacyRates = LEGACY_ROOM_RATES_KOBO[room.id] ?? [];
          const nextRate =
            isKauraFlagship &&
            shouldUpgradeV6 &&
            seedRoom &&
            legacyRates.includes(room.nightlyRateKobo)
              ? seedRoom.nightlyRateKobo
              : room.nightlyRateKobo;
          return {
            ...room,
            nightlyRateKobo: nextRate,
            imageUrl: room.imageUrl
              ? upgradeLegacyStayImageUrl(room.imageUrl)
              : room.imageUrl,
          };
        })
      : seedMatch.rooms;

  const mappedImages =
    !hasLegacyKauraImages &&
    Array.isArray(persisted.images) &&
    persisted.images.length > 0
      ? persisted.images.map(upgradeLegacyStayImageUrl)
      : seedMatch.images;
  const normalizedImages =
    isKauraFlagship && shouldUpgradeV6
      ? ensureKitchenInFlagshipCollage(mappedImages)
      : mappedImages;

  return {
    id: persisted.id,
    slug: normalizedSlug,
    title: normalizedTitle,
    subtitle: normalizedSubtitle,
    category: normalizedCategory,
    district: persisted.district ?? seedMatch.district,
    estateName: persisted.estateName ?? seedMatch.estateName,
    address:
      isKauraFlagship &&
      (!persisted.address ||
        persisted.address ===
          'Prince & Princess Estate, Kaura District, Abuja, FCT, Nigeria' ||
        persisted.address ===
          'Prince & Princess Estate, Kaura District, Abuja, FCT')
        ? seedMatch.address
        : persisted.address || seedMatch.address,
    bedrooms:
      typeof persisted.bedrooms === 'number'
        ? persisted.bedrooms
        : seedMatch.bedrooms,
    bathrooms:
      typeof persisted.bathrooms === 'number'
        ? persisted.bathrooms
        : seedMatch.bathrooms,
    maxGuests:
      typeof persisted.maxGuests === 'number'
        ? persisted.maxGuests
        : seedMatch.maxGuests,
    livingRoomSizeSqm:
      typeof persisted.livingRoomSizeSqm === 'number' &&
      persisted.livingRoomSizeSqm > 0
        ? persisted.livingRoomSizeSqm
        : seedMatch.livingRoomSizeSqm,
    defaultEnsuiteSizeSqm:
      typeof persisted.defaultEnsuiteSizeSqm === 'number' &&
      persisted.defaultEnsuiteSizeSqm > 0
        ? persisted.defaultEnsuiteSizeSqm
        : seedMatch.defaultEnsuiteSizeSqm,
    nightlyRateKobo: normalizedNightly,
    weeklyRateKobo: normalizedWeekly,
    monthlyRateKobo: normalizedMonthly,
    cautionDepositKobo:
      typeof persisted.cautionDepositKobo === 'number'
        ? persisted.cautionDepositKobo
        : seedMatch.cautionDepositKobo,
    aboutIntro: normalizedAboutIntro,
    ourPromise:
      persisted.ourPromise &&
      persisted.ourPromise.trim().length > 0 &&
      persisted.ourPromise.trim() !== LEGACY_KAURA_PROMISE
        ? persisted.ourPromise
        : seedMatch.ourPromise,
    amenityGroups:
      Array.isArray(persisted.amenityGroups) &&
      persisted.amenityGroups.length > 0
        ? persisted.amenityGroups
        : seedMatch.amenityGroups,
    rooms: normalizedRooms,
    amenities:
      Array.isArray(persisted.amenities) && persisted.amenities.length > 0
        ? persisted.amenities
        : seedMatch.amenities,
    images: normalizedImages,
    isFlagship:
      typeof persisted.isFlagship === 'boolean'
        ? persisted.isFlagship
        : seedMatch.isFlagship,
    blockedDates: Array.isArray(persisted.blockedDates)
      ? persisted.blockedDates
      : seedMatch.blockedDates,
  };
}

export function normalizeFleetVehicle(
  persisted: Partial<FleetVehicleView> & { id: string },
  persistedVersion = CURRENT_SEED_VERSION
): FleetVehicleView {
  const seedMatch =
    SEED_FLEET_VEHICLES.find((v) => v.id === persisted.id) ??
    SEED_FLEET_VEHICLES[0]!;
  const category = persisted.category ?? seedMatch.category;
  const shouldUpgradeV7Suv = persistedVersion < 7 && category === 'LUXURY_SUV';

  if (shouldUpgradeV7Suv) {
    return {
      id: persisted.id,
      slug: persisted.slug ?? seedMatch.slug,
      name: persisted.name ?? seedMatch.name,
      category,
      hourlyRateKobo:
        typeof persisted.hourlyRateKobo === 'number' &&
        persisted.hourlyRateKobo > 0
          ? persisted.hourlyRateKobo
          : seedMatch.hourlyRateKobo,
      dailyIntraCityRateKobo: SUV_OFFICIAL_RATES_KOBO.fullDay,
      airportTransferRateKobo: SUV_OFFICIAL_RATES_KOBO.airportPickup,
      airportDropoffRateKobo: SUV_OFFICIAL_RATES_KOBO.airportDropoff,
      interStatePricingMode: 'DISTANCE_QUOTE',
      interStateDailyRateKobo: null,
      passengerCapacity:
        typeof persisted.passengerCapacity === 'number'
          ? persisted.passengerCapacity
          : seedMatch.passengerCapacity,
      luggageCapacity:
        typeof persisted.luggageCapacity === 'number'
          ? persisted.luggageCapacity
          : seedMatch.luggageCapacity,
      imageUrl: persisted.imageUrl ?? seedMatch.imageUrl,
      isAvailable:
        typeof persisted.isAvailable === 'boolean'
          ? persisted.isAvailable
          : seedMatch.isAvailable,
    };
  }

  const airportPickup =
    typeof persisted.airportTransferRateKobo === 'number' &&
    persisted.airportTransferRateKobo > 0
      ? persisted.airportTransferRateKobo
      : seedMatch.airportTransferRateKobo;

  const airportDropoff =
    typeof persisted.airportDropoffRateKobo === 'number' &&
    persisted.airportDropoffRateKobo > 0
      ? persisted.airportDropoffRateKobo
      : airportPickup;

  const mode =
    persisted.interStatePricingMode === 'DISTANCE_QUOTE' ||
    persisted.interStatePricingMode === 'FIXED'
      ? persisted.interStatePricingMode
      : category === 'LUXURY_SUV'
        ? 'DISTANCE_QUOTE'
        : 'FIXED';

  const interStateRate =
    mode === 'DISTANCE_QUOTE'
      ? null
      : typeof persisted.interStateDailyRateKobo === 'number' &&
          persisted.interStateDailyRateKobo > 0
        ? persisted.interStateDailyRateKobo
        : (seedMatch.interStateDailyRateKobo ?? 9500000);

  return {
    id: persisted.id,
    slug: persisted.slug ?? seedMatch.slug,
    name: persisted.name ?? seedMatch.name,
    category,
    hourlyRateKobo:
      typeof persisted.hourlyRateKobo === 'number'
        ? persisted.hourlyRateKobo
        : seedMatch.hourlyRateKobo,
    dailyIntraCityRateKobo:
      typeof persisted.dailyIntraCityRateKobo === 'number'
        ? persisted.dailyIntraCityRateKobo
        : seedMatch.dailyIntraCityRateKobo,
    airportTransferRateKobo: airportPickup,
    airportDropoffRateKobo: airportDropoff,
    interStatePricingMode: mode,
    interStateDailyRateKobo: interStateRate,
    passengerCapacity:
      typeof persisted.passengerCapacity === 'number'
        ? persisted.passengerCapacity
        : seedMatch.passengerCapacity,
    luggageCapacity:
      typeof persisted.luggageCapacity === 'number'
        ? persisted.luggageCapacity
        : seedMatch.luggageCapacity,
    imageUrl: persisted.imageUrl ?? seedMatch.imageUrl,
    isAvailable:
      typeof persisted.isAvailable === 'boolean'
        ? persisted.isAvailable
        : seedMatch.isAvailable,
  };
}

function upgradePersistedPages(
  persistedPages: CmsPageConfig[] | undefined,
  defaultPages: CmsPageConfig[],
  persistedVersion: number
): CmsPageConfig[] {
  if (!Array.isArray(persistedPages) || persistedPages.length === 0) {
    return defaultPages;
  }
  if (persistedVersion >= CURRENT_SEED_VERSION) {
    return persistedPages;
  }

  // v4/v5/v6 -> v7: preserve admin page copy edits while rewriting retired stay .jpg paths and bungalow copy
  if (persistedVersion >= 4 && persistedVersion < CURRENT_SEED_VERSION) {
    return persistedPages.map((page) => ({
      ...page,
      heroHeadline: replaceLegacyPropertyLabel(page.heroHeadline),
      heroDescription: replaceLegacyPropertyLabel(page.heroDescription),
      heroTiles: Array.isArray(page.heroTiles)
        ? page.heroTiles.map((tile) => ({
            ...tile,
            subtitle: tile.subtitle
              ? replaceLegacyPropertyLabel(tile.subtitle)
              : tile.subtitle,
            imageUrl: upgradeLegacyStayImageUrl(tile.imageUrl),
          }))
        : [],
      customSections: Array.isArray(page.customSections)
        ? page.customSections.map((section) => ({
            ...section,
            imageUrl: section.imageUrl
              ? upgradeLegacyStayImageUrl(section.imageUrl)
              : section.imageUrl,
          }))
        : [],
    }));
  }

  return defaultPages.map((defaultPage) => {
    const existing = persistedPages.find((p) => p.path === defaultPage.path);
    if (!existing) return defaultPage;
    return {
      ...defaultPage,
      customSections: Array.isArray(existing.customSections)
        ? existing.customSections
        : [],
    };
  });
}

function hydratePartialCmsState(
  parsed: Partial<CmsDatabaseState>
): { state: CmsDatabaseState; upgraded: boolean } {
  const initial = createInitialState();
  const persistedVersion =
    typeof parsed.seedVersion === 'number' ? parsed.seedVersion : 1;

  let products: ProductCatalogItem[] = Array.isArray(parsed.products)
    ? parsed.products
    : initial.products;
  let upgraded = persistedVersion < CURRENT_SEED_VERSION;

  if (
    persistedVersion < CURRENT_SEED_VERSION &&
    Array.isArray(parsed.products)
  ) {
    const legacyMtnSeedIds = new Set([
      '11111111-1111-4111-8111-111111111201',
      '11111111-1111-4111-8111-111111111202',
      '11111111-1111-4111-8111-111111111203',
    ]);

    // Preserve fashion items and any custom admin-added MTN devices, while replacing legacy v1-v3 Unsplash MTN placeholders with the 7-device catalog
    if (persistedVersion < 4) {
      const seedMtnById = new Map(
        initial.products
          .filter((p) => p.division === 'MTN_SERVICES')
          .map((p) => [p.id, p])
      );
      const retained = products.filter((p) => {
        if (
          p.division === 'MTN_SERVICES' &&
          legacyMtnSeedIds.has(p.id) &&
          (p.images[0]?.startsWith('https://images.unsplash.com/') ?? true)
        ) {
          return false;
        }
        return true;
      });
      const existingIdsAfterPrune = new Set(retained.map((p) => p.id));
      const existingSlugsAfterPrune = new Set(retained.map((p) => p.slug));
      const newMtnSeeds = Array.from(seedMtnById.values()).filter(
        (seedItem) =>
          !existingIdsAfterPrune.has(seedItem.id) &&
          !existingSlugsAfterPrune.has(seedItem.slug)
      );
      products = [...retained, ...newMtnSeeds];
    }

    const existingIds = new Set(products.map((p) => p.id));
    const existingSlugs = new Set(products.map((p) => p.slug));
    const missingSeeds = initial.products.filter(
      (seedItem) =>
        !existingIds.has(seedItem.id) && !existingSlugs.has(seedItem.slug)
    );
    if (missingSeeds.length > 0) {
      products = [...missingSeeds, ...products];
    }
    const seedById = new Map(initial.products.map((p) => [p.id, p]));
    products = products.map((product) => {
      const seedMatch = seedById.get(product.id);
      if (
        seedMatch &&
        (product.description.includes('Suite 83 / Block B70, H&A Plaza') ||
          product.description.includes('Wuye Plaza') ||
          product.description.includes('Wuye Atelier'))
      ) {
        return {
          ...product,
          description: seedMatch.description,
          specifications: seedMatch.specifications,
        };
      }
      return product;
    });
    upgraded = true;
  }

  return {
    state: {
      seedVersion: CURRENT_SEED_VERSION,
      products,
      categories: Array.isArray(parsed.categories)
        ? parsed.categories
        : initial.categories,
      stayCategories:
        Array.isArray(parsed.stayCategories) &&
        parsed.stayCategories.length > 0
          ? parsed.stayCategories.map((cat) =>
              persistedVersion < 6
                ? {
                    ...cat,
                    name: replaceLegacyPropertyLabel(cat.name),
                    description: replaceLegacyPropertyLabel(cat.description),
                  }
                : cat
            )
          : initial.stayCategories,
      stayProperties: Array.isArray(parsed.stayProperties)
        ? parsed.stayProperties.map((p) =>
            normalizeStayProperty(p, persistedVersion)
          )
        : initial.stayProperties,
      fleetVehicles: Array.isArray(parsed.fleetVehicles)
        ? parsed.fleetVehicles.map((v) =>
            normalizeFleetVehicle(v, persistedVersion)
          )
        : initial.fleetVehicles,
      pages: upgradePersistedPages(parsed.pages, initial.pages, persistedVersion),
      connectivityFibreX:
        parsed.connectivityFibreX &&
        Array.isArray(parsed.connectivityFibreX.plans) &&
        parsed.connectivityFibreX.plans.length > 0
          ? persistedVersion < 6
            ? {
                ...parsed.connectivityFibreX,
                plans: parsed.connectivityFibreX.plans.map((pl) => ({
                  ...pl,
                  description: replaceLegacyPropertyLabel(pl.description),
                })),
              }
            : parsed.connectivityFibreX
          : structuredClone(DEFAULT_CONNECTIVITY_FIBREX),
      stayCarBundle:
        parsed.stayCarBundle &&
        typeof parsed.stayCarBundle.enabled === 'boolean'
          ? {
              ...DEFAULT_STAY_CAR_BUNDLE,
              ...parsed.stayCarBundle,
            }
          : structuredClone(DEFAULT_STAY_CAR_BUNDLE),
      stayBookings: Array.isArray(parsed.stayBookings)
        ? parsed.stayBookings
        : [],
      stayManualBlocks: Array.isArray(parsed.stayManualBlocks)
        ? parsed.stayManualBlocks
        : [],
      carHireBookings: Array.isArray(parsed.carHireBookings)
        ? parsed.carHireBookings.map((b) => ({
            ...b,
            pricingMode: b.pricingMode ?? 'FIXED',
          }))
        : [],
    },
    upgraded,
  };
}

export function readCmsStore(): CmsDatabaseState {
  try {
    if (fs.existsSync(STORE_FILE_PATH)) {
      const raw = fs.readFileSync(STORE_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<CmsDatabaseState>;
      const { state, upgraded } = hydratePartialCmsState(parsed);

      if (upgraded) {
        writeCmsStore(state);
      }

      return state;
    }
  } catch {
    // Fallback to initial seed state if file is unreadable
  }

  const initial = createInitialState();
  writeCmsStore(initial);
  return initial;
}

export function writeCmsStore(nextState: CmsDatabaseState): void {
  try {
    const dir = path.dirname(STORE_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload: CmsDatabaseState = {
      ...nextState,
      seedVersion: nextState.seedVersion ?? CURRENT_SEED_VERSION,
    };
    fs.writeFileSync(
      STORE_FILE_PATH,
      JSON.stringify(payload, null, 2),
      'utf8'
    );
  } catch {
    // Ignore filesystem write errors in read-only test sandboxes
  }
}

const DEFAULT_LOCAL_PG_URL =
  'postgresql://lifestyleng:local_dev_password@localhost:5432/lifestyleng_core';
const CMS_STATE_ROW_ID = 'primary';
const CMS_CACHE_TTL_MS = 120_000;
const CMS_FRESH_REJECT_WINDOW_MS = 1_500;
const CMS_GLOBAL_LOCK_KEY = 'lifestyleng:cms_state:primary';

let pgSchemaEnsured = false;
let cmsDbReadCount = 0;
let memoryCache: { state: CmsDatabaseState; expiresAtMs: number } | null = null;
let inFlightRead: Promise<CmsDatabaseState> | null = null;
let lastAuthoritativeSnapshot: {
  state: CmsDatabaseState;
  capturedAtMs: number;
} | null = null;
let pgWriteQueue: Promise<void> = Promise.resolve();

export function getCmsDbReadCount(): number {
  return cmsDbReadCount;
}

export function resetCmsDbReadCount(): void {
  cmsDbReadCount = 0;
}

export function invalidateCmsStoreCache(): void {
  memoryCache = null;
  inFlightRead = null;
  lastAuthoritativeSnapshot = null;
  try {
    revalidateTag('cms-state');
    revalidateTag('catalog');
    revalidateTag('stays-availability');
  } catch {
    // No-op outside Next.js request store (e.g. Vitest or build scripts)
  }
}

export function isPostgresPersistenceEnabled(): boolean {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return false;
  }
  const url = process.env.DATABASE_URL?.trim();
  if (!url || url === DEFAULT_LOCAL_PG_URL) {
    return false;
  }
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

async function ensureCmsStateTable(): Promise<void> {
  if (pgSchemaEnsured) return;
  await sql`
    CREATE TABLE IF NOT EXISTS cms_state (
      id TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  pgSchemaEnsured = true;
}

async function loadCmsStoreDirectAsync(): Promise<CmsDatabaseState> {
  if (isPostgresPersistenceEnabled()) {
    try {
      await ensureCmsStateTable();
      cmsDbReadCount += 1;
      const rows = await sql<{ payload: Partial<CmsDatabaseState> }[]>`
        SELECT payload FROM cms_state WHERE id = ${CMS_STATE_ROW_ID} LIMIT 1
      `;
      const row = rows[0];
      if (row && row.payload) {
        const { state, upgraded } = hydratePartialCmsState(row.payload);
        if (upgraded) {
          await writeCmsStoreAsync(state);
        }
        return state;
      }

      const initial = createInitialState();
      await writeCmsStoreAsync(initial);
      return initial;
    } catch {
      // Fall back to local JSON store if managed Postgres is temporarily unreachable
    }
  }

  return readCmsStore();
}

const getNextCachedCmsStore = unstable_cache(
  async (): Promise<CmsDatabaseState> => loadCmsStoreDirectAsync(),
  ['cms-state-primary'],
  {
    revalidate: 120,
    tags: ['cms-state', 'catalog'],
  }
);

export async function readCmsStoreAsync(): Promise<CmsDatabaseState> {
  return loadCmsStoreDirectAsync();
}

export async function readCmsStoreCachedWithMetaAsync(): Promise<{
  state: CmsDatabaseState;
  cacheHit: boolean;
  dbReadCount: number;
}> {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    const state = readCmsStore();
    return { state, cacheHit: false, dbReadCount: cmsDbReadCount };
  }

  const now = Date.now();
  if (memoryCache && memoryCache.expiresAtMs > now) {
    return {
      state: memoryCache.state,
      cacheHit: true,
      dbReadCount: cmsDbReadCount,
    };
  }

  const readsBefore = cmsDbReadCount;
  if (!inFlightRead) {
    inFlightRead = (async () => {
      try {
        try {
          return await getNextCachedCmsStore();
        } catch {
          return await loadCmsStoreDirectAsync();
        }
      } finally {
        inFlightRead = null;
      }
    })();
  }

  const state = await inFlightRead;
  memoryCache = {
    state,
    expiresAtMs: Date.now() + CMS_CACHE_TTL_MS,
  };

  return {
    state,
    cacheHit: cmsDbReadCount === readsBefore,
    dbReadCount: cmsDbReadCount,
  };
}

export async function readCmsStoreCachedAsync(): Promise<CmsDatabaseState> {
  const { state } = await readCmsStoreCachedWithMetaAsync();
  return state;
}

export async function writeCmsStoreAsync(
  nextState: CmsDatabaseState
): Promise<void> {
  const payload: CmsDatabaseState = {
    ...nextState,
    seedVersion: nextState.seedVersion ?? CURRENT_SEED_VERSION,
  };

  if (isPostgresPersistenceEnabled()) {
    try {
      await ensureCmsStateTable();
      await sql`
        INSERT INTO cms_state (id, payload, updated_at)
        VALUES (${CMS_STATE_ROW_ID}, ${JSON.stringify(payload)}::jsonb, NOW())
        ON CONFLICT (id)
        DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
      `;
      invalidateCmsStoreCache();
      return;
    } catch {
      // Fall through to local file store if Postgres write fails
    }
  }

  writeCmsStore(payload);
  invalidateCmsStoreCache();
}

let localMutationQueue: Promise<void> = Promise.resolve();

export interface AtomicCmsMutationOptions<T> {
  lockKey?: string;
  propertyLockId?: string;
  strictPostgres?: boolean;
  fastRejectOnFreshSnapshot?: boolean;
  shouldPersist?: (value: T) => boolean;
  onCommittedTx?: (
    tx: postgres.TransactionSql,
    value: T,
    state: CmsDatabaseState
  ) => Promise<void>;
}

export async function mutateCmsStoreAtomic<T>(
  mutator: (state: CmsDatabaseState) => Promise<T> | T,
  options: AtomicCmsMutationOptions<T> = {}
): Promise<T> {
  if (isPostgresPersistenceEnabled()) {
    let releasePgQueue: () => void = () => {};
    const prevPg = pgWriteQueue;
    pgWriteQueue = new Promise<void>((resolve) => {
      releasePgQueue = resolve;
    });

    await prevPg;
    try {
      // Fast-reject burst losers against an authoritative Postgres snapshot committed moments ago.
      // Approvals/writes NEVER use this path; they always acquire the Postgres advisory lock below.
      if (
        options.fastRejectOnFreshSnapshot &&
        options.shouldPersist &&
        lastAuthoritativeSnapshot &&
        Date.now() - lastAuthoritativeSnapshot.capturedAtMs <
          CMS_FRESH_REJECT_WINDOW_MS
      ) {
        const candidate = await mutator(
          structuredClone(lastAuthoritativeSnapshot.state)
        );
        if (!options.shouldPersist(candidate)) {
          return candidate;
        }
      }

      await ensureCmsStateTable();
      const lockKey = options.lockKey ?? CMS_GLOBAL_LOCK_KEY;
      const propertyLockId = options.propertyLockId ?? null;
      const captured: {
        value: T;
        persisted: boolean;
        authoritativeState: CmsDatabaseState;
      }[] = [];

      await sql.begin(async (tx) => {
        // Single-round-trip advisory lock(s) + row FOR UPDATE lock
        const rows = propertyLockId
          ? await tx<{ payload: Partial<CmsDatabaseState> }[]>`
              WITH locks AS MATERIALIZED (
                SELECT
                  pg_advisory_xact_lock(hashtext(${lockKey})) AS l1,
                  pg_advisory_xact_lock(
                    hashtext('lifestyleng:stay_property'),
                    hashtext(${propertyLockId})
                  ) AS l2
              )
              SELECT c.payload
              FROM cms_state c, locks
              WHERE c.id = ${CMS_STATE_ROW_ID}
              FOR UPDATE OF c
            `
          : await tx<{ payload: Partial<CmsDatabaseState> }[]>`
              WITH locks AS MATERIALIZED (
                SELECT pg_advisory_xact_lock(hashtext(${lockKey})) AS l1
              )
              SELECT c.payload
              FROM cms_state c, locks
              WHERE c.id = ${CMS_STATE_ROW_ID}
              FOR UPDATE OF c
            `;

        const row = rows[0];
        const state =
          row && row.payload
            ? hydratePartialCmsState(row.payload).state
            : createInitialState();

        const value = await mutator(state);
        const persist = options.shouldPersist
          ? options.shouldPersist(value)
          : true;

        const nextPayload: CmsDatabaseState = {
          ...state,
          seedVersion: state.seedVersion ?? CURRENT_SEED_VERSION,
        };

        if (persist) {
          await tx`
            INSERT INTO cms_state (id, payload, updated_at)
            VALUES (${CMS_STATE_ROW_ID}, ${JSON.stringify(nextPayload)}::jsonb, NOW())
            ON CONFLICT (id)
            DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
          `;

          if (options.onCommittedTx) {
            await options.onCommittedTx(tx, value, nextPayload);
          }
        }

        captured.push({
          value,
          persisted: persist,
          authoritativeState: nextPayload,
        });
      });

      const entry = captured[0];
      if (entry) {
        if (entry.persisted) {
          invalidateCmsStoreCache();
        }
        lastAuthoritativeSnapshot = {
          state: entry.authoritativeState,
          capturedAtMs: Date.now(),
        };
        return entry.value;
      }
    } catch (err) {
      if (options.strictPostgres) {
        throw err;
      }
      // Non-transactional fallback only when strictPostgres is not requested
    } finally {
      releasePgQueue();
    }
  }

  let releaseQueue: () => void = () => {};
  const previous = localMutationQueue;
  localMutationQueue = new Promise<void>((resolve) => {
    releaseQueue = resolve;
  });

  await previous;
  try {
    const state = readCmsStore();
    const result = await mutator(state);
    const persist = options.shouldPersist ? options.shouldPersist(result) : true;
    if (persist) {
      writeCmsStore(state);
      invalidateCmsStoreCache();
    }
    return result;
  } finally {
    releaseQueue();
  }
}
