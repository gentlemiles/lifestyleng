'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Router,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Truck,
  Wifi,
  Zap,
} from 'lucide-react';
import type { ProductCatalogItem } from '@/types';
import { useCart } from '@/components/commerce/cart-context';
import {
  PriceDisplay,
  formatKoboToNaira,
} from '@/components/commerce/price-display';
import { ShareButton } from '@/components/shared/share-button';
import { DirectOrderContact } from '@/components/commerce/direct-order-contact';
import { buildWhatsAppUrl } from '@/lib/whatsapp';
import {
  buildCanonicalUrl,
  getConnectivityDevicePath,
} from '@/lib/share-url';

export function ConnectivityDetailClient({
  device,
}: {
  device: ProductCatalogItem;
}) {
  const router = useRouter();
  const { addItem, openCart } = useCart();
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  const primaryVariant = device.variants[0];
  const priceKobo = primaryVariant?.priceKobo ?? device.basePriceKobo;
  const availableStock = primaryVariant?.availableStock ?? 0;
  const inStock = availableStock > 0;
  const isQuoteOnly =
    device.pricingMode === 'WHATSAPP_QUOTE' || priceKobo <= 0;
  const generation =
    device.networkGeneration ??
    (device.title.toUpperCase().includes('4G') ? '4G' : '5G');

  const gallery = device.images.length > 0 ? device.images : [''];
  const activeImage = gallery[activeImageIdx] ?? gallery[0] ?? '';
  const isImageMissing = !activeImage || failedImages[activeImage] === true;

  const canonicalPath = getConnectivityDevicePath(device.slug);
  const canonicalUrl = buildCanonicalUrl(canonicalPath);
  const priceLabel = isQuoteOnly
    ? 'Request Quote'
    : formatKoboToNaira(priceKobo);

  const specBullets =
    device.shortSpecs && device.shortSpecs.length > 0
      ? device.shortSpecs
      : Object.entries(device.specifications).map(([k, v]) => `${k}: ${v}`);

  const whatsappUrl = buildWhatsAppUrl(
    isQuoteOnly
      ? `Hello Lifestyle Connectivity Desk,\n\nI would like to request the current price and availability for:\n• Device: ${device.title}\n• Link: ${canonicalUrl}`
      : `Hello Lifestyle Connectivity Desk,\n\nI would like to order:\n• Device: ${device.title}\n• Quantity: ${quantity}\n• Price: ${formatKoboToNaira(priceKobo * quantity)} (${priceLabel} each)\n• Link: ${canonicalUrl}`
  );

  function handleAdd(goToCheckout: boolean) {
    if (!primaryVariant || !inStock || isQuoteOnly) return;
    const safeQty = Math.max(1, Math.min(quantity, availableStock));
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
      safeQty,
      { openDrawer: !goToCheckout }
    );

    if (goToCheckout) {
      router.push('/checkout');
      return;
    }

    setAddedFeedback(`Added ${safeQty} × ${device.title} to your bag.`);
  }

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
      <div className="space-y-3 lg:col-span-6">
        <div className="aspect-square overflow-hidden rounded-[24px] border border-black/[0.06] bg-white p-3 shadow-xs">
          {isImageMissing ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-[18px] bg-gradient-to-br from-[#F5F5F7] via-white to-[#ECEEF2] p-8 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#001026] text-[#FFCC00] shadow-sm">
                {device.connectivityCategory === 'SMARTPHONE' ? (
                  <Smartphone className="h-10 w-10" />
                ) : device.connectivityCategory === 'MIFI' ? (
                  <Wifi className="h-10 w-10" />
                ) : (
                  <Router className="h-10 w-10" />
                )}
              </div>
              <p className="font-display text-base font-bold text-[#1B1B1D]">
                {device.title}
              </p>
              <span className="text-xs text-[#6E6E73]">
                Official MTN Hardware • Abuja Stock
              </span>
            </div>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={activeImage}
              alt={device.title}
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [activeImage]: true }))
              }
              className="h-full w-full rounded-[18px] object-cover"
            />
          )}
        </div>

        {gallery.length > 1 ? (
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {gallery.map((imgUrl, idx) => (
              <button
                key={`${imgUrl}-${idx}`}
                type="button"
                aria-label={`View photo ${idx + 1} of ${device.title}`}
                aria-pressed={activeImageIdx === idx}
                onClick={() => setActiveImageIdx(idx)}
                className={`h-20 w-20 shrink-0 overflow-hidden rounded-2xl border bg-white p-1 transition ${
                  activeImageIdx === idx
                    ? 'border-[#001026] ring-2 ring-[#001026]/20'
                    : 'border-black/[0.08] opacity-75 hover:opacity-100'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imgUrl}
                  alt={`${device.title} view ${idx + 1}`}
                  className="h-full w-full rounded-xl object-cover"
                />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-6 lg:col-span-6">
        <div className="space-y-2.5 border-b border-black/[0.06] pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#FFCC00] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#001026]">
                MTN {generation}
              </span>
              {device.badge ? (
                <span className="rounded-full bg-[#001026] px-3 py-1 text-[11px] font-semibold text-white">
                  {device.badge}
                </span>
              ) : null}
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                  inStock
                    ? 'bg-emerald-50 text-[#047857]'
                    : 'bg-neutral-900 text-white'
                }`}
              >
                {inStock ? `In Stock (${availableStock})` : 'Out of Stock'}
              </span>
            </div>

            <ShareButton
              title={device.title}
              path={canonicalPath}
              priceLabel={priceLabel}
              variant="button"
              size="sm"
              tone="solid"
            />
          </div>

          <h1 className="font-display text-2xl font-bold text-[#1B1B1D] sm:text-4xl">
            {device.title}
          </h1>
          {device.subtitle ? (
            <p className="text-sm text-[#44474E]">{device.subtitle}</p>
          ) : null}

          <div className="pt-2">
            {isQuoteOnly ? (
              <p className="font-display text-3xl font-bold text-[#1B1B1D]">
                Request Quote
              </p>
            ) : (
              <PriceDisplay
                amountKobo={priceKobo}
                compareAtKobo={
                  primaryVariant?.compareAtPriceKobo ??
                  device.compareAtPriceKobo
                }
                size="hero"
              />
            )}
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#44474E]">
          {device.description}
        </p>

        {specBullets.length > 0 ? (
          <div className="rounded-2xl border border-black/[0.06] bg-white p-5 space-y-2.5">
            <h2 className="font-display text-sm font-bold text-[#1B1B1D]">
              Key Highlights &amp; Specifications
            </h2>
            <ul className="space-y-2 text-xs text-[#44474E]">
              {specBullets.map((spec) => (
                <li key={spec} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#006A6A]" />
                  <span>{spec}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {!isQuoteOnly && inStock ? (
          <div className="flex items-center justify-between rounded-2xl border border-black/[0.07] bg-white px-4 py-3">
            <div>
              <span className="block text-xs font-semibold text-[#1B1B1D]">
                Quantity
              </span>
              <span className="text-xs text-[#6E6E73] tabular-nums">
                Total: {formatKoboToNaira(priceKobo * quantity)}
              </span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.1] bg-[#F5F5F7] p-1">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1B1B1D] disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-8 text-center text-sm font-bold text-[#1B1B1D] tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() =>
                  setQuantity((q) => Math.min(availableStock, q + 1))
                }
                disabled={quantity >= availableStock}
                aria-label="Increase quantity"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1B1B1D] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {addedFeedback ? (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
          >
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4 text-[#047857]" />
              {addedFeedback}
            </span>
            <button
              type="button"
              onClick={openCart}
              className="font-bold text-[#047857] underline"
            >
              Open Bag
            </button>
          </div>
        ) : null}

        <div className="space-y-2.5">
          {isQuoteOnly ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FFCC00] py-4 text-sm font-bold text-[#001026] transition hover:bg-[#E6B800]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Request Current Price on WhatsApp</span>
            </a>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!inStock}
                  onClick={() => handleAdd(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#001026] py-4 text-sm font-semibold text-white transition hover:bg-[#0B2545] disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>{inStock ? 'Add to Cart' : 'Out of Stock'}</span>
                </button>
                <button
                  type="button"
                  disabled={!inStock}
                  onClick={() => handleAdd(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FFCC00] py-4 text-sm font-bold text-[#001026] transition hover:bg-[#E6B800] disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500"
                >
                  <Zap className="h-4 w-4" />
                  <span>Buy Now</span>
                </button>
              </div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#ECFDF5] py-3.5 text-xs font-semibold text-[#047857] transition hover:bg-[#D1FAE5]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Order via WhatsApp</span>
              </a>
            </>
          )}
        </div>

        <DirectOrderContact
          itemTitle={device.title}
          priceLabel={priceLabel}
          canonicalPath={canonicalPath}
          division="MTN_SERVICES"
          variant="panel"
        />

        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-black/[0.06] bg-white p-4 text-xs text-[#44474E] sm:grid-cols-3">
          <div className="flex items-start gap-2">
            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#006A6A]" />
            <span>Same-day Abuja &amp; nationwide courier delivery</span>
          </div>
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#006A6A]" />
            <span>Free pickup at Suite 83, H&amp;A Plaza, Wuye (₦0)</span>
          </div>
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#006A6A]" />
            <span>Sealed official MTN device + 1-year warranty</span>
          </div>
        </div>
      </div>
    </div>
  );
}
