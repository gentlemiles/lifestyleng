import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CANONICAL_ORIGIN,
  buildCanonicalUrl,
  buildShareText,
  buildSocialShareUrls,
  getConnectivityDevicePath,
  getConnectivityDeviceUrl,
  getFashionProductPath,
  getFashionProductUrl,
  getFibreXPlanPath,
  getFibreXPlanUrl,
  getFleetVehiclePath,
  getFleetVehicleUrl,
  getQuickViewItemParam,
  getServicePageUrl,
  getStayPropertyPath,
  getStayPropertyUrl,
  resolveCanonicalOrigin,
  setQuickViewItemParam,
} from '@/lib/share-url';
import { buildEntityMetadata, resolveOgImageUrl } from '@/lib/seo-metadata';

describe('Canonical Share URL Utility', () => {
  it('resolves canonical origin cleanly and falls back to https://lifestyleng.org', () => {
    expect(resolveCanonicalOrigin('https://lifestyleng.org/')).toBe(
      'https://lifestyleng.org'
    );
    expect(resolveCanonicalOrigin('"https://lifestyleng.org/"')).toBe(
      'https://lifestyleng.org'
    );
    expect(resolveCanonicalOrigin('not-a-url')).toBe(DEFAULT_CANONICAL_ORIGIN);
    expect(buildCanonicalUrl('/connectivity/mtn-5g-pocket-mifi')).toBe(
      'https://lifestyleng.org/connectivity/mtn-5g-pocket-mifi'
    );
    expect(buildCanonicalUrl('https://lifestyleng.org/stays/kaura')).toBe(
      'https://lifestyleng.org/stays/kaura'
    );
  });

  it('builds canonical paths and URLs for every vertical and service section', () => {
    expect(getConnectivityDevicePath('mtn-5g-pocket-mifi')).toBe(
      '/connectivity/mtn-5g-pocket-mifi'
    );
    expect(
      getConnectivityDeviceUrl('mtn-5g-pocket-mifi', 'https://lifestyleng.org')
    ).toBe('https://lifestyleng.org/connectivity/mtn-5g-pocket-mifi');

    expect(getFibreXPlanPath('fibrex-pro')).toBe(
      '/mtn-services/fibrex?plan=fibrex-pro#plan-fibrex-pro'
    );
    expect(getFibreXPlanUrl('fibrex-pro', 'https://lifestyleng.org')).toBe(
      'https://lifestyleng.org/mtn-services/fibrex?plan=fibrex-pro#plan-fibrex-pro'
    );

    expect(getFashionProductPath('venetian-suede-loafers')).toBe(
      '/shop/clothes/venetian-suede-loafers'
    );
    expect(
      getFashionProductUrl('venetian-suede-loafers', 'https://lifestyleng.org')
    ).toBe('https://lifestyleng.org/shop/clothes/venetian-suede-loafers');

    expect(getStayPropertyPath('prince-and-princess-4bed-duplex')).toBe(
      '/stays/prince-and-princess-4bed-duplex'
    );
    expect(
      getStayPropertyUrl(
        'prince-and-princess-4bed-duplex',
        'https://lifestyleng.org'
      )
    ).toBe('https://lifestyleng.org/stays/prince-and-princess-4bed-duplex');

    expect(getFleetVehiclePath('toyota-prado-txl')).toBe(
      '/car-hire/toyota-prado-txl'
    );
    expect(
      getFleetVehicleUrl('toyota-prado-txl', 'https://lifestyleng.org')
    ).toBe('https://lifestyleng.org/car-hire/toyota-prado-txl');

    expect(
      getServicePageUrl('/booking-form', 'desk-carhire', 'https://lifestyleng.org')
    ).toBe('https://lifestyleng.org/booking-form#desk-carhire');
  });

  it('formats share text and encodes WhatsApp, X, and Facebook share links accurately', () => {
    const text = buildShareText({
      title: 'MTN 5G Pocket MiFi',
      priceLabel: '₦63,000',
    });
    expect(text).toBe('MTN 5G Pocket MiFi — ₦63,000 | LifestyleNG');

    const url = 'https://lifestyleng.org/connectivity/mtn-5g-pocket-mifi';
    const social = buildSocialShareUrls({
      title: 'MTN 5G Pocket MiFi',
      text,
      url,
    });

    expect(social.whatsapp.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(social.whatsapp)).toContain('₦63,000');
    expect(decodeURIComponent(social.whatsapp)).toContain(url);
    expect(social.x.startsWith('https://twitter.com/intent/tweet?')).toBe(true);
    expect(
      social.facebook.startsWith('https://www.facebook.com/sharer/sharer.php?u=')
    ).toBe(true);
  });
});

describe('Quick-View Query Parameter Sync & OG Metadata Builder', () => {
  it('adds, replaces, and removes ?item= while preserving existing filters and hash anchors', () => {
    expect(
      setQuickViewItemParam('/shop/clothes?category=SHOES&sort=PRICE_ASC', 'italian-loafers')
    ).toBe('/shop/clothes?category=SHOES&sort=PRICE_ASC&item=italian-loafers');

    expect(
      setQuickViewItemParam(
        '/shop/clothes?category=SHOES&item=italian-loafers#grid',
        'leather-tote'
      )
    ).toBe('/shop/clothes?category=SHOES&item=leather-tote#grid');

    expect(
      setQuickViewItemParam(
        '/shop/clothes?category=SHOES&item=leather-tote#grid',
        null
      )
    ).toBe('/shop/clothes?category=SHOES#grid');

    expect(setQuickViewItemParam('/connectivity?item=mtn-5g-pocket-mifi', null)).toBe(
      '/connectivity'
    );

    expect(getQuickViewItemParam('?category=SHOES&item=italian-loafers')).toBe(
      'italian-loafers'
    );
    expect(getQuickViewItemParam('?device=mtn-5g-pocket-mifi')).toBe(
      'mtn-5g-pocket-mifi'
    );
    expect(getQuickViewItemParam('?category=SHOES')).toBeNull();
  });

  it('builds complete Open Graph and Twitter summary_large_image metadata with absolute image URLs', () => {
    expect(resolveOgImageUrl('/images/connectivity/mtn-5g-router-studio-01.webp')).toBe(
      'https://lifestyleng.org/images/connectivity/mtn-5g-router-studio-01.webp'
    );
    expect(resolveOgImageUrl('')).toBe(
      'https://lifestyleng.org/images/lcn-logo-full.png'
    );

    const meta = buildEntityMetadata({
      title: 'MTN 5G Pocket MiFi — ₦63,000',
      description: '₦63,000 — Portable 5G Wi-Fi hotspot in Abuja.',
      canonicalPath: '/connectivity/mtn-5g-pocket-mifi',
      imageUrl: '/images/connectivity/mtn-5g-mifi-01.webp',
    });

    expect(meta.title).toBe('MTN 5G Pocket MiFi — ₦63,000');
    expect(meta.alternates?.canonical).toBe('/connectivity/mtn-5g-pocket-mifi');
    expect(meta.openGraph?.siteName).toBe('LifestyleNG');
    expect(meta.openGraph?.url).toBe(
      'https://lifestyleng.org/connectivity/mtn-5g-pocket-mifi'
    );
    expect((meta.twitter as { card?: string })?.card).toBe(
      'summary_large_image'
    );
  });
});
