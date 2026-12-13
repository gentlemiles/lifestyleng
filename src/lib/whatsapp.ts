import { buildCanonicalUrl } from '@/lib/share-url';

export const OFFICIAL_WHATSAPP_NUMBERS = {
  PRIMARY: '2348064912969',
  SECONDARY_1: '2349134275487',
  SECONDARY_2: '2348125326496',
} as const;

export const OFFICIAL_DISPLAY_PHONES = {
  PRIMARY: '+234 806 491 2969',
  SECONDARY_1: '+234 913 427 5487',
  SECONDARY_2: '+234 812 532 6496',
} as const;

export function normalizeNigerianPhoneDigits(
  raw: string | undefined,
  fallback: string = OFFICIAL_WHATSAPP_NUMBERS.PRIMARY
): string {
  const digits = (raw ?? '').replace(/[^\d]/g, '');
  if (!digits) return fallback;
  if (digits.startsWith('234') && digits.length >= 13) {
    return digits.slice(0, 13);
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  if (digits.length === 10) {
    return `234${digits}`;
  }
  return digits.length >= 10 ? digits : fallback;
}

export function getPrimaryOrderPhoneDigits(
  envValue: string | undefined = process.env.NEXT_PUBLIC_WHATSAPP_PRIMARY
): string {
  return normalizeNigerianPhoneDigits(
    envValue,
    OFFICIAL_WHATSAPP_NUMBERS.PRIMARY
  );
}

export function formatNigerianLocalPhone(digits: string): string {
  const clean = normalizeNigerianPhoneDigits(digits);
  if (clean.startsWith('234') && clean.length === 13) {
    const local = `0${clean.slice(3)}`;
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  }
  return `+${clean}`;
}

export function buildTelHref(digits: string): string {
  const clean = normalizeNigerianPhoneDigits(digits);
  return `tel:+${clean}`;
}

export function buildWhatsAppUrl(
  message: string,
  phone: string = getPrimaryOrderPhoneDigits()
): string {
  const cleanPhone = normalizeNigerianPhoneDigits(phone);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function buildDirectOrderWhatsAppUrl(params: {
  itemTitle: string;
  priceLabel: string;
  canonicalPath: string;
  variantLabel?: string;
  division?: 'FASHION_BOUTIQUE' | 'MTN_SERVICES';
  phoneDigits?: string;
}): string {
  const desk =
    params.division === 'MTN_SERVICES'
      ? 'Lifestyle Connectivity'
      : 'Lifestyle Collections';
  const lines = [
    `Hello ${desk}, I would like to place an order:`,
    `• Item: ${params.itemTitle}`,
    ...(params.variantLabel ? [`• Option: ${params.variantLabel}`] : []),
    `• Price: ${params.priceLabel}`,
    `• Link: ${buildCanonicalUrl(params.canonicalPath)}`,
  ];
  return buildWhatsAppUrl(
    lines.join('\n'),
    params.phoneDigits ?? getPrimaryOrderPhoneDigits()
  );
}

export const WhatsAppTemplates = {
  // 1. Lifestyle Connectivity — FibreX Coverage Check
  mtnFibrexAvailability: (p: {
    ref: string;
    name: string;
    phone: string;
    estate: string;
    address: string;
    requestType: string;
  }) =>
    buildWhatsAppUrl(
      `Hello Lifestyle Connectivity Desk,\n\nI would like to *CHECK FIBREX AVAILABILITY IN MY AREA*.\n• Ref: ${p.ref}\n• Name: ${p.name}\n• Phone: ${p.phone}\n• Estate/District (Abuja): ${p.estate}\n• Address: ${p.address}\n• Service Requested: ${p.requestType}\n\n(I understand coverage and installation are subject to MTN confirmation.)`
    ),

  // 2. Lifestyle Connectivity — B2B Sales & Distribution
  mtnB2bDistribution: (p: {
    ref: string;
    company: string;
    category: string;
    units: number;
    location: string;
  }) =>
    buildWhatsAppUrl(
      `Hello Lifestyle Connectivity Distribution Desk,\n\nNew MTN Sales & Distribution Enquiry:\n• Ref: ${p.ref}\n• Organization: ${p.company}\n• Category: ${p.category}\n• Quantity: ${p.units} units\n• Location: ${p.location}`
    ),

  carHireBooking: (p: {
    ref: string;
    name: string;
    phone: string;
    serviceType: string;
    vehicle: string;
    pickup: string;
    destination: string;
    date: string;
    time: string;
    flightNumber?: string;
    pricingMode?: 'DISTANCE_QUOTE' | 'FIXED';
    interstateRoute?: string;
    estimatedTotalLabel?: string;
  }) => {
    const routeLabel = p.interstateRoute?.trim() || `${p.pickup} to ${p.destination}`;
    const pricingLine =
      p.pricingMode === 'DISTANCE_QUOTE'
        ? `\n• Pricing: Interstate — distance-based quote requested for ${routeLabel}`
        : p.estimatedTotalLabel
          ? `\n• Estimated Rate: ${p.estimatedTotalLabel}`
          : '';
    return buildWhatsAppUrl(
      `Hello Lifestyle Logistics Desk,\n\nI would like to *BOOK A CAR ON WHATSAPP*:\n• Booking Ref: ${p.ref}\n• Name: ${p.name}\n• Phone: ${p.phone}\n• Service Type: ${p.serviceType}\n• Vehicle: ${p.vehicle}\n• Pickup: ${p.pickup}\n• Destination: ${p.destination}\n• Date & Time: ${p.date} at ${p.time}${p.flightNumber ? `\n• Flight No: ${p.flightNumber}` : ''}${pricingLine}`
    );
  },

  // 4. Lifestyle Logistics — Cargo, Haulage & Dispatch
  logisticsShipment: (p: {
    waybill: string;
    type: string;
    pickup: string;
    delivery: string;
    weightKg: number;
  }) =>
    buildWhatsAppUrl(
      `Hello Lifestyle Logistics Dispatch,\n\nNew Logistics/Haulage Booking:\n• Waybill: ${p.waybill}\n• Type: ${p.type}\n• Pickup: ${p.pickup}\n• Delivery: ${p.delivery}\n• Est. Weight: ${p.weightKg}kg`
    ),

  // 5. Lifestyle Home — Shortlet & Furnished Stays
  stayReservation: (p: {
    ref: string;
    property: string;
    mode: string;
    checkIn: string;
    checkOut: string;
    guests: number;
    totalFormatted: string;
  }) =>
    buildWhatsAppUrl(
      `Hello Lifestyle Home Concierge,\n\nI would like to confirm my reservation request:\n• Ref: ${p.ref}\n• Property: ${p.property}\n• Stay Type: ${p.mode}\n• Check-In: ${p.checkIn}\n• Check-Out: ${p.checkOut}\n• Guests: ${p.guests}\n• Total: ${p.totalFormatted}`
    ),

  // 6. Lifestyle Home — Property & Apartment Management
  propertyManagement: (p: {
    ref: string;
    owner: string;
    propertyType: string;
    bedrooms: number;
    district: string;
  }) =>
    buildWhatsAppUrl(
      `Hello Lifestyle Home Property Management,\n\nI have submitted a Property Management onboarding request:\n• Ref: ${p.ref}\n• Owner: ${p.owner}\n• Property: ${p.bedrooms}-Bedroom ${p.propertyType} in ${p.district}, Abuja`
    ),

  // 7. Lifestyle Collections — Order / Wuye Store Pickup / 24h Return
  fashionOrderEnquiry: (p: {
    orderNumber: string;
    fulfillment: string;
    totalFormatted: string;
  }) =>
    buildWhatsAppUrl(
      `Hello Lifestyle Collections (Wuye, Abuja),\n\nEnquiry regarding my order:\n• Order No: ${p.orderNumber}\n• Fulfillment: ${p.fulfillment}\n• Total: ${p.totalFormatted}`
    ),
};
