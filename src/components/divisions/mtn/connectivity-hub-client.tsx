'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  CheckCircle2,
  Cpu,
  Eye,
  MessageCircle,
  Router,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Truck,
  Wifi,
  Zap,
} from 'lucide-react';
import type {
  ConnectivityDeviceCategory,
  ConnectivityGeneration,
  ProductCatalogItem,
} from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import { buildWhatsAppUrl } from '@/lib/whatsapp';
import {
  buildCanonicalUrl,
  getConnectivityDevicePath,
} from '@/lib/share-url';
import { useCart } from '@/components/commerce/cart-context';
import { ShareButton } from '@/components/shared/share-button';
import { QuickViewModal } from '@/components/storefront/quick-view-modal';
import { useQuickViewSync } from '@/hooks/use-quick-view-sync';

type DeviceFilterKey =
  | 'ALL'
  | '5G'
  | '4G'
  | 'ROUTER_ODU'
  | 'MIFI'
  | 'SMARTPHONE';

function inferGeneration(device: ProductCatalogItem): ConnectivityGeneration {
  if (device.networkGeneration) return device.networkGeneration;
  return device.title.toUpperCase().includes('4G') ? '4G' : '5G';
}

function inferCategory(device: ProductCatalogItem): ConnectivityDeviceCategory {
  if (device.connectivityCategory) return device.connectivityCategory;
  const upper = device.title.toUpperCase();
  if (upper.includes('MIFI')) return 'MIFI';
  if (upper.includes('PHONE') || upper.includes('SMARTPHONE')) {
    return 'SMARTPHONE';
  }
  return 'ROUTER_ODU';
}

function isQuoteOnlyDevice(device: ProductCatalogItem): boolean {
  const price = device.variants[0]?.priceKobo ?? device.basePriceKobo;
  return device.pricingMode === 'WHATSAPP_QUOTE' || price <= 0;
}

function categoryDisplayLabel(category: ConnectivityDeviceCategory): string {
  if (category === 'MIFI') return 'Pocket MiFi';
  if (category === 'SMARTPHONE') return 'Smartphone';
  return 'Router / ODU';
}

function DeviceMediaFrame({
  device,
  activeImageUrl,
  aspectClass = 'aspect-square',
}: {
  device: ProductCatalogItem;
  activeImageUrl: string;
  aspectClass?: string;
}) {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const generation = inferGeneration(device);
  const category = inferCategory(device);
  const isMissing = !activeImageUrl || failedUrls[activeImageUrl] === true;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl bg-[#F5F5F7] ${aspectClass}`}
    >
      {isMissing ? (
        <div className="flex h-full w-full flex-col items-center justify-between bg-gradient-to-br from-[#F5F5F7] via-white to-[#ECEEF2] p-6 text-center">
          <div className="flex w-full items-center justify-between">
            <span className="rounded-full bg-[#FFCC00] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#001026]">
              MTN {generation}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              {categoryDisplayLabel(category)}
            </span>
          </div>
          <div className="flex flex-col items-center gap-3">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#001026] text-[#FFCC00] shadow-sm">
              {category === 'SMARTPHONE' ? (
                <Smartphone className="h-8 w-8" />
              ) : category === 'MIFI' ? (
                <Wifi className="h-8 w-8" />
              ) : (
                <Router className="h-8 w-8" />
              )}
            </div>
            <div className="space-y-0.5">
              <p className="font-display text-sm font-bold text-[#1B1B1D]">
                {device.title}
              </p>
              <p className="text-[11px] text-[#6E6E73]">
                Official MTN Hardware • Abuja Stock
              </p>
            </div>
          </div>
          <span className="text-[10px] font-medium text-[#86868B]">
            1-Year Official Warranty
          </span>
        </div>
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={activeImageUrl}
          alt={device.title}
          loading="lazy"
          onError={() =>
            setFailedUrls((prev) => ({ ...prev, [activeImageUrl]: true }))
          }
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      )}
    </div>
  );
}

function ConnectivityDeviceCard({
  device,
  featured = false,
  onQuickView,
}: {
  device: ProductCatalogItem;
  featured?: boolean;
  onQuickView: (device: ProductCatalogItem) => void;
}) {
  const router = useRouter();
  const { addItem } = useCart();
  const [imageIdx, setImageIdx] = useState(0);

  const primaryVariant = device.variants[0];
  const priceKobo = primaryVariant?.priceKobo ?? device.basePriceKobo;
  const availableStock = primaryVariant?.availableStock ?? 0;
  const inStock = availableStock > 0;
  const isQuote = isQuoteOnlyDevice(device);
  const generation = inferGeneration(device);
  const category = inferCategory(device);
  const activeImage = device.images[imageIdx] ?? device.images[0] ?? '';

  const specBullets =
    device.shortSpecs && device.shortSpecs.length > 0
      ? device.shortSpecs.slice(0, 3)
      : Object.entries(device.specifications)
          .slice(0, 3)
          .map(([k, v]) => `${k}: ${v}`);

  const formattedPrice = isQuote
    ? 'Request Quote'
    : formatKoboToNaira(priceKobo);
  const canonicalPath = getConnectivityDevicePath(device.slug);
  const canonicalUrl = buildCanonicalUrl(canonicalPath);

  const whatsappOrderUrl = buildWhatsAppUrl(
    isQuote
      ? `Hello Lifestyle Connectivity Desk,\n\nI would like to request the current price and availability for:\n• Device: ${device.title}\n• Category: ${generation} ${categoryDisplayLabel(category)}\n• Link: ${canonicalUrl}\n• Delivery / Wuye Pickup: Please advise.`
      : `Hello Lifestyle Connectivity Desk,\n\nI would like to order:\n• Device: ${device.title}\n• Price: ${formattedPrice}\n• Link: ${canonicalUrl}\n• Delivery / Free Pickup at Suite 83, H&A Plaza, Wuye, Abuja.`
  );

  function addDeviceToCart(
    e: React.MouseEvent<HTMLButtonElement>,
    goToCheckout = false
  ) {
    e.stopPropagation();
    if (!primaryVariant || !inStock || isQuote) return;
    addItem(
      {
        variantId: primaryVariant.id,
        productId: device.id,
        slug: device.slug,
        title: device.title,
        variantTitle: primaryVariant.title,
        sku: primaryVariant.sku,
        division: 'MTN_SERVICES',
        unitPriceKobo: primaryVariant.priceKobo,
        availableStock: primaryVariant.availableStock,
        imageUrl: device.images[0] ?? '',
      },
      1,
      { openDrawer: !goToCheckout }
    );
    if (goToCheckout) {
      router.push('/checkout');
    }
  }

  return (
    <article
      onClick={() => onQuickView(device)}
      className={`group relative flex cursor-pointer flex-col justify-between rounded-[24px] bg-white p-5 transition-shadow hover:shadow-md ${
        featured
          ? 'border-2 border-[#001026]/85 shadow-xs'
          : 'border border-black/[0.07]'
      }`}
    >
      <div className="space-y-4">
        <div className="relative">
          <DeviceMediaFrame device={device} activeImageUrl={activeImage} />

          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-[#FFCC00] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#001026] shadow-xs">
              {generation}
            </span>
            {device.badge ? (
              <span className="rounded-full bg-[#001026]/90 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                {device.badge}
              </span>
            ) : null}
          </div>

          <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
            <span
              className={`pointer-events-none rounded-full px-2.5 py-0.5 text-[10px] font-semibold shadow-xs ${
                inStock
                  ? 'bg-white/95 text-[#047857]'
                  : 'bg-neutral-900/90 text-white'
              }`}
            >
              {inStock ? 'In Stock' : 'Out of Stock'}
            </span>
            <ShareButton
              title={device.title}
              path={canonicalPath}
              priceLabel={formattedPrice}
              variant="icon"
              tone="glass"
            />
          </div>

          <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-[#001026]/90 px-3 py-1 text-[11px] font-semibold text-white opacity-0 shadow-sm backdrop-blur-xs transition-opacity duration-200 group-hover:opacity-100">
            <Eye className="h-3 w-3" />
            Quick View
          </span>
        </div>

        {device.images.length > 1 ? (
          <div className="flex items-center gap-2">
            {device.images.map((imgUrl, idx) => (
              <button
                key={`${device.id}-thumb-${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setImageIdx(idx);
                }}
                aria-label={`View photo ${idx + 1} of ${device.title}`}
                className={`h-11 w-11 overflow-hidden rounded-lg border bg-[#F5F5F7] transition ${
                  imageIdx === idx
                    ? 'border-[#001026] ring-2 ring-[#001026]/20'
                    : 'border-black/[0.08] opacity-70 hover:opacity-100'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imgUrl}
                  alt={`${device.title} view ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#006A6A]">
            {categoryDisplayLabel(category)}
          </p>
          <h3 className="font-display text-lg font-bold leading-snug text-[#1B1B1D] group-hover:text-[#0B2545]">
            {device.title}
          </h3>
          {device.subtitle ? (
            <p className="text-xs leading-relaxed text-[#44474E]">
              {device.subtitle}
            </p>
          ) : null}
        </div>

        <ul className="space-y-1.5 border-t border-black/[0.06] pt-3 text-xs text-[#44474E]">
          {specBullets.map((spec) => (
            <li key={spec} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#006A6A]" />
              <span>{spec}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 space-y-3 border-t border-black/[0.06] pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#74777F]">
              {isQuote ? 'Current Pricing' : 'Device Price (NGN)'}
            </span>
            <p className="font-display text-xl font-bold text-[#1B1B1D] tabular-nums">
              {formattedPrice}
            </p>
          </div>
          <span className="text-[11px] font-medium text-[#6E6E73]">
            Wuye Pickup ₦0
          </span>
        </div>

        {isQuote ? (
          <a
            href={whatsappOrderUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FFCC00] px-4 py-3 text-xs font-bold text-[#001026] transition hover:bg-[#E6B800]"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Request Quote on WhatsApp</span>
          </a>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!inStock}
                onClick={(e) => addDeviceToCart(e, false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#001026] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0B2545] disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>{inStock ? 'Add to Bag' : 'Out of Stock'}</span>
              </button>
              <button
                type="button"
                disabled={!inStock}
                onClick={(e) => addDeviceToCart(e, true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FFCC00] px-3 py-2.5 text-xs font-bold text-[#001026] transition hover:bg-[#E6B800] disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Buy Now</span>
              </button>
            </div>
            <a
              href={whatsappOrderUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#047857] transition hover:bg-[#D1FAE5]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Order via WhatsApp</span>
            </a>
          </div>
        )}
      </div>
    </article>
  );
}

export function ConnectivityHubClient({
  devices,
  heroEyebrow,
  heroHeadline,
  heroDescription,
  initialItemSlug,
}: {
  devices: ProductCatalogItem[];
  heroEyebrow: string;
  heroHeadline: string;
  heroDescription: string;
  initialItemSlug?: string;
}) {
  const [activeFilter, setActiveFilter] = useState<DeviceFilterKey>('ALL');

  const sortedDevices = useMemo(
    () =>
      devices
        .slice()
        .sort((a, b) => (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999)),
    [devices]
  );

  const { activeProduct, openQuickView, closeQuickView } = useQuickViewSync(
    sortedDevices,
    { syncUrl: true, initialItemSlug }
  );

  const heroSpotlights = sortedDevices.slice(0, 2);

  const counts = useMemo(
    () => ({
      ALL: sortedDevices.length,
      '5G': sortedDevices.filter((d) => inferGeneration(d) === '5G').length,
      '4G': sortedDevices.filter((d) => inferGeneration(d) === '4G').length,
      ROUTER_ODU: sortedDevices.filter(
        (d) => inferCategory(d) === 'ROUTER_ODU'
      ).length,
      MIFI: sortedDevices.filter((d) => inferCategory(d) === 'MIFI').length,
      SMARTPHONE: sortedDevices.filter(
        (d) => inferCategory(d) === 'SMARTPHONE'
      ).length,
    }),
    [sortedDevices]
  );

  const filteredDevices = useMemo(() => {
    if (activeFilter === 'ALL') return sortedDevices;
    if (activeFilter === '5G' || activeFilter === '4G') {
      return sortedDevices.filter((d) => inferGeneration(d) === activeFilter);
    }
    return sortedDevices.filter((d) => inferCategory(d) === activeFilter);
  }, [sortedDevices, activeFilter]);

  const filterTabs: { id: DeviceFilterKey; label: string; count: number }[] = [
    { id: 'ALL', label: 'All Devices', count: counts.ALL },
    { id: '5G', label: '5G Devices', count: counts['5G'] },
    { id: '4G', label: '4G Devices', count: counts['4G'] },
    { id: 'ROUTER_ODU', label: 'Routers & ODU', count: counts.ROUTER_ODU },
    { id: 'MIFI', label: 'MiFis', count: counts.MIFI },
    { id: 'SMARTPHONE', label: 'Smartphones', count: counts.SMARTPHONE },
  ];

  return (
    <div className="space-y-14">
      {/* Above-the-Fold Hero: Spotlight MTN 5G Routers & Pocket MiFis First */}
      <section className="rounded-[28px] border border-black/[0.06] bg-white p-6 sm:p-10 lg:p-12 shadow-xs">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#FFCC00]/25 px-3.5 py-1 text-xs font-bold text-[#745B00]">
              <Cpu className="h-3.5 w-3.5" />
              <span>{heroEyebrow}</span>
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-[#1B1B1D] sm:text-5xl leading-[1.1]">
              {heroHeadline}
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-[#44474E]">
              {heroDescription}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#mtn-devices"
                className="inline-flex items-center gap-2 rounded-full bg-[#001026] px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[#0B2545]"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Shop MTN Devices ({sortedDevices.length})</span>
              </a>
              <a
                href="#fibrex-section"
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-[#F5F5F7] px-6 py-3.5 text-sm font-medium text-[#1B1B1D] transition hover:bg-[#EAE7EA]"
              >
                <span>FibreX Broadband</span>
                <ArrowDown className="h-3.5 w-3.5" />
              </a>
              <ShareButton
                title="Lifestyle Connectivity — MTN 5G Routers & Pocket MiFis"
                path="/connectivity"
                summary={heroDescription}
                variant="button"
                size="md"
                tone="solid"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 border-t border-black/[0.06] pt-5 text-xs text-[#44474E] sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 shrink-0 text-[#006A6A]" />
                <span>Same-day Abuja &amp; 36-state delivery</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#006A6A]" />
                <span>Sealed official MTN hardware + warranty</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
            {heroSpotlights.map((item) => {
              const isQuote = isQuoteOnlyDevice(item);
              const priceKobo =
                item.variants[0]?.priceKobo ?? item.basePriceKobo;
              const priceLabel = isQuote
                ? 'Request Quote'
                : formatKoboToNaira(priceKobo);
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openQuickView(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openQuickView(item);
                    }
                  }}
                  className="group relative flex cursor-pointer flex-col justify-between rounded-2xl border border-black/[0.07] bg-[#FAFAFC] p-4 transition hover:border-[#001026]/30 hover:bg-white hover:shadow-sm"
                >
                  <div className="absolute right-6 top-6 z-10">
                    <ShareButton
                      title={item.title}
                      path={getConnectivityDevicePath(item.slug)}
                      priceLabel={priceLabel}
                      variant="icon"
                      tone="glass"
                    />
                  </div>
                  <div className="space-y-3">
                    <DeviceMediaFrame
                      device={item}
                      activeImageUrl={item.images[0] ?? ''}
                    />
                    <div>
                      <span className="inline-block rounded-full bg-[#FFCC00] px-2.5 py-0.5 text-[10px] font-bold text-[#001026]">
                        {item.badge || `${inferGeneration(item)} Flagship`}
                      </span>
                      <h2 className="mt-2 font-display text-base font-bold text-[#1B1B1D]">
                        {item.title}
                      </h2>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-black/[0.06] pt-3">
                    <span className="font-display text-base font-bold text-[#1B1B1D] tabular-nums">
                      {priceLabel}
                    </span>
                    <span className="text-xs font-semibold text-[#006A6A] group-hover:underline">
                      Quick View →
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Primary Purchasable Hardware Catalog */}
      <section id="mtn-devices" className="space-y-6 scroll-mt-24">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#006A6A]">
              Official MTN Hardware Lineup
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#1B1B1D] sm:text-3xl">
              MTN 5G Routers, Pocket MiFis &amp; Smartphones
            </h2>
            <p className="mt-1 text-sm text-[#44474E]">
              Click any device to Quick-View specs, select quantity, buy online,
              or share directly.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter MTN devices"
            className="flex flex-wrap items-center gap-1.5"
          >
            {filterTabs.map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`rounded-full px-3.5 py-2 text-xs font-medium transition ${
                    isActive
                      ? 'bg-[#001026] font-semibold text-white'
                      : 'border border-black/[0.08] bg-white text-[#1B1B1D] hover:bg-[#F5F5F7]'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDevices.map((device, index) => (
            <ConnectivityDeviceCard
              key={device.id}
              device={device}
              featured={activeFilter === 'ALL' && index < 2}
              onQuickView={openQuickView}
            />
          ))}
        </div>
      </section>

      <QuickViewModal product={activeProduct} onClose={closeQuickView} />
    </div>
  );
}
