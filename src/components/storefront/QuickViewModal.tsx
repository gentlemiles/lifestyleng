'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
  X,
  Zap,
} from 'lucide-react';
import type { ProductCatalogItem, ProductVariantView } from '@/types';
import { useCart } from '@/components/commerce/cart-context';
import {
  PriceDisplay,
  formatKoboToNaira,
} from '@/components/commerce/price-display';
import { ShareButton } from '@/components/shared/ShareButton';
import { buildWhatsAppUrl } from '@/lib/whatsapp';
import {
  buildCanonicalUrl,
  getConnectivityDevicePath,
  getFashionProductPath,
} from '@/lib/share-url';
import { cn } from '@/lib/utils';

export interface QuickViewModalProps {
  product: ProductCatalogItem | null;
  onClose: () => void;
}

function getCanonicalProductPath(product: ProductCatalogItem): string {
  return product.division === 'MTN_SERVICES'
    ? getConnectivityDevicePath(product.slug)
    : getFashionProductPath(product.slug);
}

function getStockStatusMeta(availableStock: number): {
  label: string;
  className: string;
} {
  if (availableStock <= 0) {
    return {
      label: 'Out of Stock',
      className: 'bg-neutral-900 text-white',
    };
  }
  if (availableStock <= 3) {
    return {
      label: `Low Stock (${availableStock} left)`,
      className: 'bg-amber-100 text-amber-900',
    };
  }
  return {
    label: 'In Stock',
    className: 'bg-emerald-50 text-[#047857]',
  };
}

export function QuickViewModal({ product, onClose }: QuickViewModalProps) {
  const router = useRouter();
  const { addItem, openCart } = useCart();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [expandedDesc, setExpandedDesc] = useState<boolean>(false);
  const [variantError, setVariantError] = useState<string | null>(null);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  // Reset modal controls whenever product changes
  useEffect(() => {
    if (!product) return;
    const defaultVariant =
      product.variants.find((v) => v.availableStock > 0) ?? product.variants[0];
    setSelectedVariantId(defaultVariant?.id ?? '');
    setQuantity(1);
    setActiveImageIdx(0);
    setFailedImages({});
    setExpandedDesc(false);
    setVariantError(null);
    setAddedToast(null);
  }, [product]);

  // Body scroll lock + focus capture & restore
  useEffect(() => {
    if (!product) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const raf = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [product]);

  const galleryImages = useMemo(
    () => (product && product.images.length > 0 ? product.images : ['']),
    [product]
  );

  // Keyboard shortcuts: Escape closes modal, Left/Right cycles gallery images
  useEffect(() => {
    if (!product) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (galleryImages.length > 1 && e.key === 'ArrowRight') {
        setActiveImageIdx((prev) => (prev + 1) % galleryImages.length);
      } else if (galleryImages.length > 1 && e.key === 'ArrowLeft') {
        setActiveImageIdx(
          (prev) => (prev - 1 + galleryImages.length) % galleryImages.length
        );
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [product, onClose, galleryImages.length]);

  if (!product) return null;

  const isConnectivity = product.division === 'MTN_SERVICES';
  const selectedVariant: ProductVariantView | undefined =
    product.variants.find((v) => v.id === selectedVariantId) ??
    product.variants[0];
  const unitPriceKobo = selectedVariant?.priceKobo ?? product.basePriceKobo;
  const compareAtKobo =
    selectedVariant?.compareAtPriceKobo ?? product.compareAtPriceKobo;
  const isQuoteOnly =
    product.pricingMode === 'WHATSAPP_QUOTE' || unitPriceKobo <= 0;
  const availableStock = selectedVariant?.availableStock ?? 0;
  const isOutOfStock = !selectedVariant || availableStock <= 0;
  const stockMeta = getStockStatusMeta(availableStock);

  const canonicalPath = getCanonicalProductPath(product);
  const canonicalUrl = buildCanonicalUrl(canonicalPath);
  const priceLabel = isQuoteOnly
    ? 'Request Quote'
    : formatKoboToNaira(unitPriceKobo);

  const activeImage = galleryImages[activeImageIdx] ?? galleryImages[0] ?? '';
  const isImageMissing = !activeImage || failedImages[activeImage] === true;

  const specBullets =
    product.shortSpecs && product.shortSpecs.length > 0
      ? product.shortSpecs
      : Object.entries(product.specifications)
          .slice(0, 4)
          .map(([key, val]) => `${key}: ${val}`);

  const descriptionIsLong = product.description.length > 170;

  const whatsappUrl = buildWhatsAppUrl(
    isQuoteOnly
      ? `Hello LifestyleNG,\n\nI would like to request the current price & availability for:\n• Item: ${product.title}\n• Link: ${canonicalUrl}`
      : `Hello LifestyleNG,\n\nI would like to order:\n• Item: ${product.title}${
          selectedVariant && product.variants.length > 1
            ? `\n• Option: ${selectedVariant.title} (SKU: ${selectedVariant.sku})`
            : ''
        }\n• Quantity: ${quantity}\n• Price: ${formatKoboToNaira(unitPriceKobo * quantity)} (${priceLabel} each)\n• Link: ${canonicalUrl}`
  );

  function validateSelection(): ProductVariantView | null {
    if (!selectedVariant) {
      setVariantError('Please select an option before adding to bag.');
      return null;
    }
    if (selectedVariant.availableStock <= 0) {
      setVariantError('The selected option is currently out of stock.');
      return null;
    }
    setVariantError(null);
    return selectedVariant;
  }

  function handleAddToCart(goToCheckout: boolean) {
    if (!product || isQuoteOnly) return;
    const chosen = validateSelection();
    if (!chosen) return;

    const safeQty = Math.max(1, Math.min(quantity, chosen.availableStock));
    addItem(
      {
        variantId: chosen.id,
        productId: product.id,
        slug: product.slug,
        title: product.title,
        variantTitle: chosen.title,
        sku: chosen.sku,
        division: product.division,
        unitPriceKobo: chosen.priceKobo,
        availableStock: chosen.availableStock,
        imageUrl: product.images[0] ?? '',
      },
      safeQty,
      { openDrawer: false }
    );

    if (goToCheckout) {
      onClose();
      router.push('/checkout');
      return;
    }

    setAddedToast(
      `Added ${safeQty} × ${product.title}${
        product.variants.length > 1 ? ` (${chosen.title})` : ''
      } to your bag.`
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-view-product-title"
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 backdrop-blur-[3px] md:items-center md:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl md:max-h-[90dvh] md:max-w-4xl md:rounded-[28px]"
      >
        {/* Mobile bottom-sheet handle bar + compact top header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] px-4 py-3 md:hidden">
          <span className="text-xs font-semibold text-[#44474E]">
            Quick View
          </span>
          <span className="h-1.5 w-10 rounded-full bg-black/15" />
          <div className="flex items-center gap-1.5">
            <ShareButton
              title={product.title}
              path={canonicalPath}
              priceLabel={priceLabel}
              variant="icon"
              tone="solid"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick view"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1B1B1D] hover:bg-[#F5F5F7]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Split-Pane Content */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12 md:overflow-hidden">
          {/* Left Fixed Media Gallery */}
          <div className="flex flex-col justify-between bg-[#F5F5F7] p-4 sm:p-6 md:col-span-6">
            <div className="relative overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.06]">
              <div
                className={cn(
                  'relative w-full overflow-hidden bg-[#F5F5F7]',
                  isConnectivity
                    ? 'aspect-square'
                    : 'aspect-[4/3] sm:aspect-[4/4] md:aspect-[4/5]'
                )}
              >
                {isImageMissing ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#F5F5F7] via-white to-[#ECEEF2] p-6 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#001026] text-[#FFCC00] shadow-sm">
                      {product.connectivityCategory === 'SMARTPHONE' ? (
                        <Smartphone className="h-8 w-8" />
                      ) : product.connectivityCategory === 'MIFI' ? (
                        <Wifi className="h-8 w-8" />
                      ) : (
                        <Router className="h-8 w-8" />
                      )}
                    </div>
                    <p className="font-display text-sm font-bold text-[#1B1B1D]">
                      {product.title}
                    </p>
                    <span className="text-[11px] text-[#6E6E73]">
                      Verified Abuja Stock • LifestyleNG
                    </span>
                  </div>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={activeImage}
                    alt={product.title}
                    onError={() =>
                      setFailedImages((prev) => ({
                        ...prev,
                        [activeImage]: true,
                      }))
                    }
                    className="h-full w-full object-cover"
                  />
                )}

                {galleryImages.length > 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIdx(
                          (prev) =>
                            (prev - 1 + galleryImages.length) %
                            galleryImages.length
                        )
                      }
                      aria-label="Previous image"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1B1B1D] shadow-sm backdrop-blur-xs transition hover:bg-white"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIdx(
                          (prev) => (prev + 1) % galleryImages.length
                        )
                      }
                      aria-label="Next image"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1B1B1D] shadow-sm backdrop-blur-xs transition hover:bg-white"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                      {activeImageIdx + 1} / {galleryImages.length}
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            {galleryImages.length > 1 ? (
              <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
                {galleryImages.map((imgUrl, idx) => (
                  <button
                    key={`${product.id}-qv-thumb-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`View image ${idx + 1} of ${product.title}`}
                    aria-pressed={activeImageIdx === idx}
                    className={cn(
                      'h-14 w-14 shrink-0 overflow-hidden rounded-xl border bg-white transition',
                      activeImageIdx === idx
                        ? 'border-[#001026] ring-2 ring-[#001026]/20'
                        : 'border-black/[0.08] opacity-70 hover:opacity-100'
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgUrl}
                      alt={`${product.title} view ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Right Scrollable Buy-Box */}
          <div className="flex flex-col justify-between md:col-span-6 md:overflow-y-auto">
            <div className="space-y-4 p-5 sm:p-6">
              {/* Desktop Header Bar: Badges + Share + Close */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                      stockMeta.className
                    )}
                  >
                    {stockMeta.label}
                  </span>
                  {isConnectivity && product.networkGeneration ? (
                    <span className="rounded-full bg-[#FFCC00] px-2.5 py-0.5 text-[11px] font-bold text-[#001026]">
                      {product.networkGeneration}
                    </span>
                  ) : null}
                  {product.badge ? (
                    <span className="rounded-full bg-[#001026] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {product.badge}
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#44474E]">
                      {isConnectivity ? 'MTN Hardware' : product.subPillar}
                    </span>
                  )}
                </div>

                <div className="hidden items-center gap-1.5 md:flex">
                  <ShareButton
                    title={product.title}
                    path={canonicalPath}
                    priceLabel={priceLabel}
                    variant="icon"
                    tone="solid"
                  />
                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={onClose}
                    aria-label="Close quick view"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1B1B1D] transition hover:bg-[#F5F5F7]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Title & Price */}
              <div className="space-y-1.5 border-b border-black/[0.06] pb-4">
                <h2
                  id="quick-view-product-title"
                  className="font-display text-xl font-bold leading-snug text-[#1B1B1D] sm:text-2xl"
                >
                  {product.title}
                </h2>
                {product.subtitle ? (
                  <p className="text-xs text-[#6E6E73]">{product.subtitle}</p>
                ) : null}

                <div className="pt-1.5">
                  {isQuoteOnly ? (
                    <p className="font-display text-2xl font-bold text-[#1B1B1D]">
                      Request Quote
                    </p>
                  ) : (
                    <PriceDisplay
                      amountKobo={unitPriceKobo}
                      compareAtKobo={compareAtKobo}
                      size="hero"
                    />
                  )}
                </div>
              </div>

              {/* Trust / Delivery Value Strip */}
              <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[#F5F5F7] p-3 text-[11px] text-[#44474E] sm:grid-cols-2">
                <span className="flex items-center gap-1.5 font-medium text-[#1B1B1D]">
                  <Truck className="h-3.5 w-3.5 shrink-0 text-[#006A6A]" />
                  Fast Abuja &amp; Nationwide Delivery
                </span>
                <span className="flex items-center gap-1.5 font-medium text-[#1B1B1D]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#006A6A]" />
                  {isConnectivity
                    ? 'Verified Authentic • 1-Yr Warranty'
                    : 'Verified Authentic • 24h Returns'}
                </span>
                <span className="flex items-center gap-1.5 sm:col-span-2">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#006A6A]" />
                  Free Pickup at Suite 83 / Block B70, H&amp;A Plaza, Wuye (₦0)
                </span>
              </div>

              {/* Variant Selector (Collections / Multi-Variant Products) */}
              {!isConnectivity || product.variants.length > 1 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Select Size / Option
                    </span>
                    {selectedVariant ? (
                      <span className="font-medium text-[#1B1B1D]">
                        {selectedVariant.availableStock > 0
                          ? `${selectedVariant.availableStock} available`
                          : 'Out of stock'}
                      </span>
                    ) : null}
                  </div>
                  <div
                    role="radiogroup"
                    aria-label={`Select variant for ${product.title}`}
                    className="flex flex-wrap gap-2"
                  >
                    {product.variants.map((variant) => {
                      const isSelected = variant.id === selectedVariant?.id;
                      const variantOos = variant.availableStock <= 0;
                      const label = variant.shoeSizeEu
                        ? variant.colorName
                          ? `EU ${variant.shoeSizeEu} (${variant.colorName})`
                          : `EU ${variant.shoeSizeEu}`
                        : variant.title;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={variantOos}
                          onClick={() => {
                            setSelectedVariantId(variant.id);
                            setQuantity(1);
                            setVariantError(null);
                            setAddedToast(null);
                          }}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition',
                            variantOos
                              ? 'cursor-not-allowed bg-[#F5F5F7] text-[#86868B] line-through opacity-45'
                              : isSelected
                                ? 'bg-[#001026] font-semibold text-white shadow-xs'
                                : 'border border-black/[0.12] bg-white text-[#1B1B1D] hover:border-[#001026]'
                          )}
                        >
                          {variant.colorHex ? (
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: variant.colorHex }}
                            />
                          ) : null}
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {variantError ? (
                    <p role="alert" className="text-xs font-medium text-[#BA1A1A]">
                      {variantError}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {/* Quantity Stepper */}
              {!isQuoteOnly && !isOutOfStock ? (
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-black/[0.07] px-3.5 py-2.5">
                  <div>
                    <span className="block text-xs font-semibold text-[#1B1B1D]">
                      Quantity
                    </span>
                    <span className="text-[11px] text-[#6E6E73] tabular-nums">
                      Subtotal: {formatKoboToNaira(unitPriceKobo * quantity)}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.1] bg-[#F5F5F7] p-1">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      disabled={quantity <= 1}
                      aria-label="Decrease quantity"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#1B1B1D] transition hover:bg-neutral-100 disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-7 text-center text-xs font-bold text-[#1B1B1D] tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity((q) => Math.min(availableStock, q + 1))
                      }
                      disabled={quantity >= availableStock}
                      aria-label="Increase quantity"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#1B1B1D] transition hover:bg-neutral-100 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Key Specs & Expandable Description */}
              {specBullets.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-[#44474E]">
                  {specBullets.map((spec) => (
                    <li key={spec} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#006A6A]" />
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="space-y-1">
                <p
                  className={cn(
                    'text-xs leading-relaxed text-[#44474E]',
                    !expandedDesc && descriptionIsLong && 'line-clamp-3'
                  )}
                >
                  {product.description}
                </p>
                {descriptionIsLong ? (
                  <button
                    type="button"
                    onClick={() => setExpandedDesc((prev) => !prev)}
                    className="text-xs font-semibold text-[#006A6A] hover:underline"
                  >
                    {expandedDesc ? 'Show less' : 'Read full details'}
                  </button>
                ) : null}
              </div>

              {addedToast ? (
                <div
                  role="status"
                  className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="h-4 w-4 shrink-0 text-[#047857]" />
                    <span>{addedToast}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openCart();
                    }}
                    className="shrink-0 font-bold text-[#047857] underline"
                  >
                    View Bag
                  </button>
                </div>
              ) : null}

              {/* Open Full Product Page Link */}
              <div className="pt-1">
                <Link
                  href={canonicalPath}
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#006A6A] hover:underline"
                >
                  <span>Open Full Product Page</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="sticky bottom-0 border-t border-black/[0.08] bg-white/98 p-4 backdrop-blur-md sm:px-6">
              {isQuoteOnly ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FFCC00] px-5 py-3.5 text-xs font-bold text-[#001026] transition hover:bg-[#E6B800]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Request Quote on WhatsApp</span>
                </a>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => handleAddToCart(false)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#001026] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#0B2545] disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span>{isOutOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => handleAddToCart(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FFCC00] px-4 py-3 text-xs font-bold text-[#001026] transition hover:bg-[#E6B800] disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500"
                    >
                      <Zap className="h-4 w-4" />
                      <span>Buy Now</span>
                    </button>
                  </div>

                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#047857] transition hover:bg-[#D1FAE5]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Order via WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
