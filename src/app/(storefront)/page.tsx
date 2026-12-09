import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import {
  getFashionCatalog,
  getFleetVehiclesCatalog,
  getMtnHardwareCatalog,
  getStayPropertiesCatalog,
  getStorefrontPageConfig,
} from '@/server/queries/catalog';
import { PriceDisplay, formatKoboToNaira } from '@/components/commerce/price-display';
import { CmsCustomSections } from '@/components/layout/cms-custom-sections';
import { HomeProductShelf } from '@/components/storefront/home-product-shelf';
import { ShareButton } from '@/components/shared/share-button';
import { getFleetVehiclePath, getStayPropertyPath } from '@/lib/share-url';

export const dynamic = 'force-dynamic';

const DEFAULT_HERO_BRANCH_CARDS = [
  {
    id: 'tile-collections',
    label: 'Lifestyle Collections',
    subtitle: 'Menswear, footwear & leather goods',
    href: '/shop/clothes',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAl7IfgBa4_j7Svf1aBlGZZYudSQ6ex1UhlSfAa0pHzaJQ_9wxGPfhiFQBVQH5DnXDRNl-nzqFObFITardgt7h1B0irH7fZBIAB_UHxztlCf_GUy36IPSwsP3By5dX3FCd1qJ0-GzYgqDoX9zYfCnswuBfyhWbikpC8d16W-4EJEqKoaFmwmUKMdmD_mGBFeLDX4PA56UHjXJ_s7-KrD5Dai5o1E8D-WKBLa-XfHLQ',
  },
  {
    id: 'tile-connectivity',
    label: 'Lifestyle Connectivity',
    subtitle: 'MTN 5G Routers, MiFis & Devices',
    href: '/connectivity',
    imageUrl: '/images/connectivity/mtn-5g-router-studio-01.webp',
  },
  {
    id: 'tile-home',
    label: 'Lifestyle Home',
    subtitle: '4-bedroom Kaura bungalow & stays',
    href: '/stays',
    imageUrl: '/images/stays/prince-and-princess/living-room-hero.webp',
  },
  {
    id: 'tile-logistics',
    label: 'Lifestyle Logistics',
    subtitle: 'Chauffeur car hire & airport pickup',
    href: '/car-hire',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBmKgbZlpIx1HeNKCcL6fhBhJWCcmX1zwBT51WesX6fW5tausNeOqvB-n6h6SV-wQloPOhJGkIC5kGvhl6Z-g_1Zb9wxvZQ7W2o1wANttJIbTHY3wa_SpRo6WmP8qybamg0WkeucjcPYYNSsH9cOhh_QS5z3kVGL77iWn5m8Tz1HYuMfNcn3QkVzbqBOYuavnRKraDn9XKNYmdqaElY96Y_jb9ZZ4G38GlvPgnPt_s',
  },
] as const;

export default async function HomePage() {
  const [
    fashionProducts,
    mtnProducts,
    stayProperties,
    fleetVehicles,
    pageConfig,
  ] = await Promise.all([
    getFashionCatalog(),
    getMtnHardwareCatalog(),
    getStayPropertiesCatalog(),
    getFleetVehiclesCatalog(),
    getStorefrontPageConfig('/'),
  ]);

  const flagshipBungalow = stayProperties[0];
  const heroTiles = pageConfig.heroTiles;

  const tileCollections =
    heroTiles.find((t) => t.href === '/shop/clothes') ??
    heroTiles[0] ??
    DEFAULT_HERO_BRANCH_CARDS[0];
  const tileConnectivity =
    heroTiles.find(
      (t) =>
        t.id === 'tile-connectivity' ||
        t.href === '/connectivity' ||
        t.href === '/mtn-services/fibrex'
    ) ??
    heroTiles[1] ??
    DEFAULT_HERO_BRANCH_CARDS[1];
  const tileHome =
    heroTiles.find((t) => t.href === '/stays') ??
    heroTiles[2] ??
    DEFAULT_HERO_BRANCH_CARDS[2];
  const tileLogistics =
    heroTiles.find((t) => t.href === '/car-hire') ??
    heroTiles[3] ??
    DEFAULT_HERO_BRANCH_CARDS[3];

  const heroColumns = [
    [
      {
        tile: tileCollections,
        fallbackSubtitle: DEFAULT_HERO_BRANCH_CARDS[0].subtitle,
        heightClass: 'h-[56%]',
      },
      {
        tile: tileConnectivity,
        fallbackSubtitle: DEFAULT_HERO_BRANCH_CARDS[1].subtitle,
        heightClass: 'h-[44%]',
      },
    ],
    [
      {
        tile: tileLogistics,
        fallbackSubtitle: DEFAULT_HERO_BRANCH_CARDS[3].subtitle,
        heightClass: 'h-[44%]',
      },
      {
        tile: tileHome,
        fallbackSubtitle: DEFAULT_HERO_BRANCH_CARDS[2].subtitle,
        heightClass: 'h-[56%]',
      },
    ],
  ] as const;

  return (
    <div className="mx-auto max-w-[1200px] space-y-16 px-4 py-8 sm:px-6 sm:py-12">
      <section className="rounded-[28px] border border-black/[0.06] bg-white p-6 sm:p-12 lg:p-14 shadow-xs">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#006A6A]">
              {pageConfig.heroEyebrow}
            </p>

            <h1 className="font-display text-3xl font-bold tracking-tight text-[#1B1B1D] sm:text-5xl leading-[1.12]">
              {pageConfig.heroHeadline}
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-[#44474E]">
              {pageConfig.heroDescription}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={pageConfig.primaryCtaHref || '/shop/clothes'}
                className="inline-flex items-center gap-2 rounded-full bg-[#001026] px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[#0B2545]"
              >
                <span>
                  {pageConfig.primaryCtaText || 'Shop Lifestyle Collections'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={pageConfig.secondaryCtaHref || '#services'}
                className="inline-flex items-center justify-center rounded-full border border-black/[0.1] bg-[#F5F5F7] px-6 py-3.5 text-sm font-medium text-[#1B1B1D] transition hover:bg-[#EAE7EA]"
              >
                {pageConfig.secondaryCtaText || 'Explore Divisions'}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="grid h-[430px] grid-cols-2 gap-3 sm:h-[470px]">
              {heroColumns.map((column, colIdx) => (
                <div key={colIdx} className="flex flex-col gap-3">
                  {column.map(({ tile, fallbackSubtitle, heightClass }) => (
                    <Link
                      key={tile.id}
                      href={tile.href}
                      className={`group relative ${heightClass} overflow-hidden rounded-2xl bg-[#F5F5F7] ring-1 ring-black/[0.06]`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={tile.imageUrl}
                        alt={tile.label}
                        className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                          tile.id === 'tile-home'
                            ? 'brightness-[1.08] contrast-[1.04] saturate-[1.05]'
                            : ''
                        }`}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent transition-opacity duration-300 group-hover:from-black/80" />
                      <div className="absolute inset-x-0 bottom-0 p-4">
                        <span className="block font-display text-sm font-bold leading-snug text-white">
                          {tile.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-white/80">
                          {tile.subtitle || fallbackSubtitle}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <CmsCustomSections sections={pageConfig.customSections} />

      <section id="services" className="space-y-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1B1B1D] sm:text-3xl">
              Our Four Divisions
            </h2>
            <p className="mt-1 text-sm text-[#44474E]">
              Operated by Lifestyle Corporate Networks Ltd. across Abuja.
            </p>
          </div>
          <Link
            href="/booking-form"
            className="text-xs font-semibold text-[#006A6A] hover:underline"
          >
            Open Service Booking Form →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div
            id="service-collections"
            className="flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-7"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#006A6A]">
                  Wuye, Abuja
                </span>
                <ShareButton
                  title="Lifestyle Collections — Menswear & Leather Goods"
                  path="/shop/clothes"
                  variant="icon"
                  tone="ghost"
                />
              </div>
              <h3 className="font-display text-xl font-bold text-[#1B1B1D]">
                Lifestyle Collections
              </h3>
              <p className="text-sm text-[#44474E]">
                Ready-to-wear menswear, Italian leather loafers, bags, and
                accessories. Shop online for Abuja delivery or pick up in store
                at H&amp;A Plaza, Wuye.
              </p>
            </div>
            <div className="mt-6">
              <Link
                href="/shop/clothes"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#001026] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B2545]"
              >
                <span>Shop Collections</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div
            id="service-connectivity"
            className="flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-7"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#745B00]">
                  MTN 5G Routers &amp; Pocket MiFis
                </span>
                <ShareButton
                  title="Lifestyle Connectivity — MTN 5G Routers & Pocket MiFis"
                  path="/connectivity"
                  variant="icon"
                  tone="ghost"
                />
              </div>
              <h3 className="font-display text-xl font-bold text-[#1B1B1D]">
                Lifestyle Connectivity
              </h3>
              <p className="text-sm text-[#44474E]">
                Shop official MTN 5G Broadband Routers, 5G &amp; 4G Pocket
                MiFis, outdoor 5G ODUs, and MTN smartphones in Abuja — plus
                MTN FibreX installation support.
              </p>
            </div>
            <div className="mt-6">
              <Link
                href="/connectivity"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFCC00] px-5 py-2.5 text-xs font-bold text-[#001026] hover:bg-[#E6B800]"
              >
                <span>Shop MTN 5G &amp; MiFis</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div
            id="service-home"
            className="flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-7"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#006A6A]">
                  Prince &amp; Princess Estate, Kaura
                </span>
                <ShareButton
                  title="Lifestyle Home — 4-Bedroom Kaura Bungalow & Stays"
                  path="/stays"
                  variant="icon"
                  tone="ghost"
                />
              </div>
              <h3 className="font-display text-xl font-bold text-[#1B1B1D]">
                Lifestyle Home
              </h3>
              <p className="text-sm text-[#44474E]">
                Four en-suite bedrooms available individually from ₦60,000/night
                or as the whole furnished bungalow in Kaura (₦240,000/night),
                plus property management for Abuja owners.
              </p>
            </div>
            <div className="mt-6">
              <Link
                href="/stays"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#001026] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B2545]"
              >
                <span>Explore Apartments</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div
            id="service-logistics"
            className="flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-7"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#006A6A]">
                  Abuja &amp; Nationwide
                </span>
                <ShareButton
                  title="Lifestyle Logistics — Car Hire & Airport Transfers"
                  path="/car-hire"
                  variant="icon"
                  tone="ghost"
                />
              </div>
              <h3 className="font-display text-xl font-bold text-[#1B1B1D]">
                Lifestyle Logistics
              </h3>
              <p className="text-sm text-[#44474E]">
                Chauffeur-driven sedans, Prado SUVs, and HiAce vans for Abuja
                rides, Nnamdi Azikiwe Airport (ABV) pickups, inter-state
                charters across 36 states, and cargo dispatch.
              </p>
            </div>
            <div className="mt-6">
              <Link
                href="/car-hire"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#001026] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B2545]"
              >
                <span>Book a Vehicle</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="fashion" className="space-y-6">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1B1B1D] sm:text-3xl">
              New Arrivals at Lifestyle Collections
            </h2>
            <p className="mt-1 text-sm text-[#44474E]">
              In stock in Wuye for Abuja delivery or free store pickup.
            </p>
          </div>
          <Link
            href="/shop/clothes"
            className="text-xs font-semibold text-[#006A6A] hover:underline"
          >
            View All ({fashionProducts.length}) →
          </Link>
        </div>

        <HomeProductShelf products={fashionProducts.slice(0, 4)} />
      </section>

      {flagshipBungalow ? (
        <section
          id="shortlet"
          className="rounded-[24px] border border-black/[0.06] bg-white p-6 sm:p-10"
        >
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:col-span-7">
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-[#F5F5F7] sm:col-span-2 sm:aspect-auto sm:h-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={flagshipBungalow.images[0] ?? ''}
                  alt={`${flagshipBungalow.title} — Living Room`}
                  className="h-full w-full object-cover brightness-[1.08] contrast-[1.04] saturate-[1.05]"
                />
                <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#1B1B1D] shadow-xs">
                  Living Room
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[#F5F5F7]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      flagshipBungalow.images.find((u) =>
                        u.includes('equipped-kitchen')
                      ) ??
                      flagshipBungalow.images[3] ??
                      flagshipBungalow.images[0] ??
                      ''
                    }
                    alt={`${flagshipBungalow.title} — Equipped Kitchen`}
                    className="h-full w-full object-cover brightness-[1.08] contrast-[1.04] saturate-[1.05]"
                  />
                  <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#1B1B1D] shadow-xs">
                    Equipped Kitchen
                  </span>
                </div>
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[#F5F5F7]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      flagshipBungalow.images.find((u) =>
                        u.includes('deluxe-room-1')
                      ) ??
                      flagshipBungalow.images[2] ??
                      flagshipBungalow.images[0] ??
                      ''
                    }
                    alt={`${flagshipBungalow.title} — Deluxe Room 1`}
                    className="h-full w-full object-cover brightness-[1.08] contrast-[1.04] saturate-[1.05]"
                  />
                  <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#1B1B1D] shadow-xs">
                    Deluxe Room 1
                  </span>
                </div>
              </div>
            </div>
            <div className="space-y-4 lg:col-span-5">
              <div className="flex items-start justify-between gap-2">
                <p className="flex items-start gap-1.5 text-xs font-semibold text-[#006A6A]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{flagshipBungalow.address}</span>
                </p>
                <ShareButton
                  title={flagshipBungalow.title}
                  path={getStayPropertyPath(flagshipBungalow.slug)}
                  priceLabel={`${formatKoboToNaira(flagshipBungalow.nightlyRateKobo)}/night`}
                  variant="icon"
                  tone="solid"
                />
              </div>
              <h2 className="font-display text-2xl font-bold text-[#1B1B1D]">
                {flagshipBungalow.title}
              </h2>
              <p className="text-sm text-[#44474E]">
                <strong>4 rooms all en-suite</strong> with{' '}
                <strong>2 Queen-size beds</strong> and{' '}
                <strong>4 single beds</strong> (max {flagshipBungalow.maxGuests}{' '}
                persons • <strong>no pets allowed</strong>). Book individual
                rooms from <strong>₦60,000/night</strong> or the{' '}
                <strong>whole bungalow at ₦240,000/night</strong> (saving
                ₦10,000/night), with 24/7 solar power, MTN FibreX Wi-Fi, and an
                equipped kitchen.
              </p>
              <div className="flex items-baseline gap-6 border-y border-black/[0.06] py-3">
                <div>
                  <span className="block text-[11px] text-[#74777F]">
                    Whole Bungalow
                  </span>
                  <PriceDisplay
                    amountKobo={flagshipBungalow.nightlyRateKobo}
                    periodSuffix="/ night"
                    size="lg"
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-[#74777F]">
                    Caution Deposit
                  </span>
                  <PriceDisplay
                    amountKobo={flagshipBungalow.cautionDepositKobo}
                    size="md"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/stays"
                  className="rounded-full bg-[#001026] px-6 py-3 text-xs font-semibold text-white hover:bg-[#0B2545]"
                >
                  Check Dates &amp; Book
                </Link>
                <Link
                  href="/stays#property-management"
                  className="rounded-full border border-black/[0.1] bg-[#F5F5F7] px-5 py-3 text-xs font-medium text-[#1B1B1D] hover:bg-[#EAE7EA]"
                >
                  List Your Property
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="space-y-6">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1B1B1D] sm:text-3xl">
              MTN 5G Routers, MiFis &amp; Devices
            </h2>
            <p className="mt-1 text-sm text-[#44474E]">
              Official MTN 5G &amp; 4G hardware in stock in Abuja — same-day
              dispatch or free Wuye pickup.
            </p>
          </div>
          <Link
            href="/connectivity"
            className="text-xs font-semibold text-[#006A6A] hover:underline"
          >
            View All Devices ({mtnProducts.length}) →
          </Link>
        </div>

        <HomeProductShelf products={mtnProducts.slice(0, 4)} />
      </section>

      <section id="fleet" className="space-y-6">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1B1B1D] sm:text-3xl">
              Lifestyle Logistics Fleet
            </h2>
            <p className="mt-1 text-sm text-[#44474E]">
              Intra-city Abuja rentals, ABV airport pickups, and inter-state
              trips.
            </p>
          </div>
          <Link
            href="/car-hire"
            className="text-xs font-semibold text-[#006A6A] hover:underline"
          >
            View All Vehicles →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {fleetVehicles.slice(0, 3).map((vehicle) => {
            const vehiclePath = getFleetVehiclePath(vehicle.slug);
            const dailyRate = formatKoboToNaira(vehicle.dailyIntraCityRateKobo);
            return (
              <div
                key={vehicle.id}
                className="relative flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-5"
              >
                <div>
                  <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-[#F5F5F7]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={vehicle.imageUrl}
                      alt={vehicle.name}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute right-2.5 top-2.5 z-10">
                      <ShareButton
                        title={vehicle.name}
                        path={vehiclePath}
                        priceLabel={`${dailyRate}/day`}
                        variant="icon"
                        tone="glass"
                      />
                    </div>
                  </div>
                  <Link href={vehiclePath} className="block">
                    <h3 className="mt-4 font-display text-base font-bold text-[#1B1B1D] hover:text-[#0B2545]">
                      {vehicle.name}
                    </h3>
                  </Link>
                  <p className="mt-1 text-xs text-[#44474E]">
                    Up to {vehicle.passengerCapacity} passengers •{' '}
                    {vehicle.luggageCapacity} bags • Chauffeur included
                  </p>
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-black/[0.06] pt-4">
                  <div>
                    <span className="block text-[11px] text-[#74777F]">
                      Abuja Daily Rate
                    </span>
                    <span className="font-display text-base font-bold text-[#1B1B1D] tabular-nums">
                      {dailyRate}
                    </span>
                  </div>
                  <Link
                    href={vehiclePath}
                    className="rounded-full bg-[#001026] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2545]"
                  >
                    Book Vehicle
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
