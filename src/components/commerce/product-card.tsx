'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Eye, MessageCircle, Router, Smartphone, Wifi } from 'lucide-react';
import type { ProductCatalogItem } from '@/types';
import { buildWhatsAppUrl } from '@/lib/whatsapp';
import {
  buildCanonicalUrl,
  getConnectivityDevicePath,
  getFashionProductPath,
} from '@/lib/share-url';
import { formatKoboToNaira, PriceDisplay } from './price-display';
import { useCart } from './cart-context';
import { ShareButton } from '@/components/shared/share-button';
import { DirectOrderContact } from './direct-order-contact';

interface ProductCardProps {
  product: ProductCatalogItem;
  onQuickView?: (product: ProductCatalogItem) => void;
}

export function ProductCard({ product, onQuickView }: ProductCardProps) {
  const { addItem } = useCart();
  const [imgFailed, setImgFailed] = useState(false);

  const primaryVariant =
    product.variants.find((v) => v.availableStock > 0) ?? product.variants[0];
  const unitPriceKobo = primaryVariant?.priceKobo ?? product.basePriceKobo;
  const isQuoteOnly =
    product.pricingMode === 'WHATSAPP_QUOTE' || unitPriceKobo <= 0;
  const isOutOfStock = !primaryVariant || primaryVariant.availableStock <= 0;
  const isFashion = product.division === 'FASHION_BOUTIQUE';
  const detailHref = isFashion
    ? getFashionProductPath(product.slug)
    : getConnectivityDevicePath(product.slug);

  const priceLabel = isQuoteOnly
    ? 'Request Quote'
    : formatKoboToNaira(unitPriceKobo);

  const uniqueColors = Array.from(
    new Map(
      product.variants
        .filter((v) => v.colorHex)
        .map((v) => [v.colorHex, v.colorName ?? v.colorHex])
    ).entries()
  ).slice(0, 4);

  const whatsappQuoteUrl = buildWhatsAppUrl(
    `Hello Lifestyle Connectivity, please confirm current price and availability for the ${product.title} (${primaryVariant?.sku ?? product.slug}).\nLink: ${buildCanonicalUrl(detailHref)}`
  );

  function handleAddToBag(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (isQuoteOnly || !primaryVariant || primaryVariant.availableStock <= 0) {
      return;
    }
    addItem({
      variantId: primaryVariant.id,
      productId: product.id,
      slug: product.slug,
      title: product.title,
      variantTitle: primaryVariant.title,
      sku: primaryVariant.sku,
      division: product.division,
      unitPriceKobo: primaryVariant.priceKobo,
      availableStock: primaryVariant.availableStock,
      imageUrl: product.images[0] ?? '',
    });
  }

  function handleCardQuickView(e: React.MouseEvent) {
    if (!onQuickView) return;
    e.preventDefault();
    onQuickView(product);
  }

  const primaryImage = product.images[0] ?? '';

  return (
    <article
      onClick={onQuickView ? () => onQuickView(product) : undefined}
      className={`group relative flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-4 transition-shadow hover:shadow-md ${
        onQuickView ? 'cursor-pointer' : ''
      }`}
    >
      <div>
        <div className="relative">
          <Link
            href={detailHref}
            onClick={handleCardQuickView}
            className={`relative block w-full overflow-hidden rounded-xl bg-[#F5F5F7] ${
              isFashion ? 'aspect-[4/5]' : 'aspect-square'
            }`}
          >
            {!primaryImage || imgFailed ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-[#F5F5F7] via-white to-[#ECEEF2] p-5 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#001026] text-[#FFCC00]">
                  {product.connectivityCategory === 'SMARTPHONE' ? (
                    <Smartphone className="h-6 w-6" />
                  ) : product.connectivityCategory === 'MIFI' ? (
                    <Wifi className="h-6 w-6" />
                  ) : (
                    <Router className="h-6 w-6" />
                  )}
                </div>
                <p className="font-display text-xs font-bold text-[#1B1B1D]">
                  {product.title}
                </p>
                <span className="text-[10px] font-medium text-[#6E6E73]">
                  Official Abuja Stock
                </span>
              </div>
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={primaryImage}
                alt={product.title}
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                loading="lazy"
              />
            )}

            {isOutOfStock ? (
              <span className="absolute left-2.5 top-2.5 rounded-full bg-neutral-900/90 px-2.5 py-1 text-[11px] font-medium text-white shadow-xs">
                Out of Stock
              </span>
            ) : product.badge ? (
              <span className="absolute left-2.5 top-2.5 rounded-full bg-[#FFCC00] px-2.5 py-1 text-[11px] font-bold text-[#001026] shadow-xs">
                {product.badge}
              </span>
            ) : product.isWuyePickupEligible ? (
              <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#1B1B1D] shadow-xs">
                {isFashion ? 'Wuye Pickup' : 'MTN Warranty'}
              </span>
            ) : null}

            {onQuickView ? (
              <span className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-[#001026]/90 px-3 py-1 text-[11px] font-semibold text-white opacity-0 shadow-sm backdrop-blur-xs transition-opacity duration-200 group-hover:opacity-100">
                <Eye className="h-3 w-3" />
                Quick View
              </span>
            ) : null}
          </Link>

          <div className="absolute right-2.5 top-2.5 z-10">
            <ShareButton
              title={product.title}
              path={detailHref}
              priceLabel={priceLabel}
              variant="icon"
              tone="glass"
            />
          </div>
        </div>

        <div className="mt-3.5 space-y-1">
          {isFashion && uniqueColors.length > 0 ? (
            <div className="flex items-center gap-1.5 pb-0.5">
              {uniqueColors.map(([hex, name]) => (
                <span
                  key={hex}
                  title={name ?? ''}
                  className="h-3 w-3 rounded-full border border-black/15"
                  style={{ backgroundColor: hex ?? '#1B1B1D' }}
                />
              ))}
            </div>
          ) : null}

          <Link
            href={detailHref}
            onClick={handleCardQuickView}
            className="block"
          >
            <h3 className="line-clamp-2 font-display text-base font-semibold text-[#1B1B1D] group-hover:text-[#0B2545]">
              {product.title}
            </h3>
          </Link>

          {isQuoteOnly ? (
            <p className="font-display text-sm font-bold text-[#1B1B1D]">
              Request Quote
            </p>
          ) : (
            <PriceDisplay
              amountKobo={unitPriceKobo}
              compareAtKobo={
                primaryVariant?.compareAtPriceKobo ?? product.compareAtPriceKobo
              }
              size="md"
            />
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {isQuoteOnly ? (
          <a
            href={whatsappQuoteUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center justify-center gap-1 rounded-full bg-[#FFCC00] px-3 py-2 text-xs font-bold text-[#001026] transition hover:bg-[#E6B800]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Quote</span>
          </a>
        ) : (
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleAddToBag}
            className="rounded-full bg-[#001026] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0B2545] disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
          >
            {isOutOfStock ? 'Out of Stock' : 'Add to Bag'}
          </button>
        )}

        {onQuickView ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickView(product);
            }}
            className="flex items-center justify-center gap-1 rounded-full border border-black/[0.1] bg-[#F5F5F7] px-3 py-2 text-xs font-medium text-[#1B1B1D] transition hover:bg-[#EAE7EA]"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Quick View</span>
          </button>
        ) : (
          <Link
            href={detailHref}
            className="flex items-center justify-center rounded-full border border-black/[0.1] bg-[#F5F5F7] px-3 py-2 text-xs font-medium text-[#1B1B1D] transition hover:bg-[#EAE7EA]"
          >
            View Details
          </Link>
        )}
      </div>

      <DirectOrderContact
        itemTitle={product.title}
        priceLabel={priceLabel}
        canonicalPath={detailHref}
        division={product.division}
        variant="compact"
      />
    </article>
  );
}
