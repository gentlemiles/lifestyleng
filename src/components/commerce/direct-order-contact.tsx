'use client';

import { MessageCircle, Phone } from 'lucide-react';
import {
  OFFICIAL_WHATSAPP_NUMBERS,
  buildDirectOrderWhatsAppUrl,
  buildTelHref,
  formatNigerianLocalPhone,
  getPrimaryOrderPhoneDigits,
} from '@/lib/whatsapp';

export interface DirectOrderContactProps {
  itemTitle: string;
  priceLabel: string;
  canonicalPath: string;
  variantLabel?: string;
  division?: 'FASHION_BOUTIQUE' | 'MTN_SERVICES';
  variant?: 'compact' | 'panel';
}

export function DirectOrderContact({
  itemTitle,
  priceLabel,
  canonicalPath,
  variantLabel,
  division = 'FASHION_BOUTIQUE',
  variant = 'panel',
}: DirectOrderContactProps) {
  const primaryDigits = getPrimaryOrderPhoneDigits();
  const primaryDisplay = formatNigerianLocalPhone(primaryDigits);
  const primaryTelHref = buildTelHref(primaryDigits);
  const showConnectivityDesk = division === 'MTN_SERVICES';
  const secondaryDigits = OFFICIAL_WHATSAPP_NUMBERS.SECONDARY_1;
  const secondaryDisplay = formatNigerianLocalPhone(secondaryDigits);
  const secondaryTelHref = buildTelHref(secondaryDigits);

  const whatsappHref = buildDirectOrderWhatsAppUrl({
    itemTitle,
    priceLabel,
    canonicalPath,
    variantLabel,
    division,
    phoneDigits: primaryDigits,
  });

  if (variant === 'compact') {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="mt-2.5 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-2.5 text-[11px]"
      >
        <a
          href={primaryTelHref}
          aria-label={`Call ${primaryDisplay} to order ${itemTitle}`}
          className="inline-flex min-w-0 items-center gap-1 font-semibold text-[#1B1B1D] tabular-nums hover:text-[#006A6A]"
        >
          <Phone className="h-3 w-3 shrink-0 text-[#006A6A]" />
          <span className="truncate">{primaryDisplay}</span>
        </a>
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Chat on WhatsApp to order ${itemTitle}`}
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#047857] hover:underline"
        >
          <MessageCircle className="h-3 w-3" />
          <span>WhatsApp</span>
        </a>
      </div>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="space-y-2.5 rounded-2xl border border-black/[0.08] bg-[#FAFAFC] p-3.5 text-xs"
    >
      <p className="font-semibold text-[#1B1B1D]">Order by Phone or WhatsApp</p>
      <p className="leading-relaxed text-[#44474E]">
        Call{' '}
        <a
          href={primaryTelHref}
          className="font-bold text-[#1B1B1D] underline decoration-black/25 underline-offset-2 tabular-nums hover:text-[#006A6A]"
        >
          {primaryDisplay}
        </a>
        {showConnectivityDesk ? (
          <>
            {' '}
            or{' '}
            <a
              href={secondaryTelHref}
              className="font-bold text-[#1B1B1D] underline decoration-black/25 underline-offset-2 tabular-nums hover:text-[#006A6A]"
            >
              {secondaryDisplay}
            </a>
          </>
        ) : null}{' '}
        to place your order directly with our Abuja desk.
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href={primaryTelHref}
          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#1B1B1D] tabular-nums transition hover:bg-[#F5F5F7]"
        >
          <Phone className="h-3.5 w-3.5 text-[#006A6A]" />
          <span>Call {primaryDisplay}</span>
        </a>
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3.5 py-1.5 text-[11px] font-semibold text-[#047857] transition hover:bg-[#D1FAE5]"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>Chat on WhatsApp to Order</span>
        </a>
      </div>
    </div>
  );
}
