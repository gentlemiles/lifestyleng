import type { Metadata } from 'next';
import { buildCanonicalUrl } from '@/lib/share-url';

const FALLBACK_OG_IMAGE = '/images/lcn-logo-full.png';

export function resolveOgImageUrl(rawImage?: string | null): string {
  const trimmed = rawImage?.trim() ?? '';
  if (!trimmed || trimmed.startsWith('data:')) {
    return buildCanonicalUrl(FALLBACK_OG_IMAGE);
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return buildCanonicalUrl(trimmed);
}

export function buildEntityMetadata(params: {
  title: string;
  description: string;
  canonicalPath: string;
  imageUrl?: string | null;
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
}): Metadata {
  const canonicalUrl = buildCanonicalUrl(params.canonicalPath);
  const ogImageUrl = resolveOgImageUrl(params.imageUrl);
  const width = params.imageWidth ?? 1080;
  const height = params.imageHeight ?? 1080;
  const alt = params.imageAlt ?? params.title;

  return {
    title: params.title,
    description: params.description,
    alternates: {
      canonical: params.canonicalPath,
    },
    openGraph: {
      type: 'website',
      locale: 'en_NG',
      url: canonicalUrl,
      siteName: 'LifestyleNG',
      title: `${params.title} | LifestyleNG`,
      description: params.description,
      images: [
        {
          url: ogImageUrl,
          width,
          height,
          alt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${params.title} | LifestyleNG`,
      description: params.description,
      images: [ogImageUrl],
    },
  };
}
