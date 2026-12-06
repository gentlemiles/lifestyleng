export const DEFAULT_CANONICAL_ORIGIN = 'https://lifestyleng.org';

/**
 * Resolves the canonical absolute origin (no trailing slash) safely on both
 * server and client without crashing when env vars are unset.
 */
export function resolveCanonicalOrigin(overrideOrigin?: string): string {
  const candidates = [
    overrideOrigin,
    process.env.NEXT_PUBLIC_APP_URL,
    typeof window !== 'undefined' ? window.location?.origin : undefined,
    DEFAULT_CANONICAL_ORIGIN,
  ];

  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const cleaned = raw.trim().replace(/^["']|["']$/g, '');
    if (!cleaned || !/^https?:\/\//i.test(cleaned)) continue;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin.replace(/\/+$/, '');
      }
    } catch {
      // Try next candidate
    }
  }

  return DEFAULT_CANONICAL_ORIGIN;
}

/**
 * Builds an absolute canonical URL from a root-relative path (preserving query
 * strings and hash fragments) or returns an already-valid http(s) URL as-is.
 */
export function buildCanonicalUrl(
  pathOrUrl: string,
  overrideOrigin?: string
): string {
  const trimmed = pathOrUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const origin = resolveCanonicalOrigin(overrideOrigin);
  if (!trimmed || trimmed === '/') {
    return `${origin}/`;
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${origin}${normalizedPath}`;
}

export function getConnectivityDevicePath(slug: string): string {
  return `/connectivity/${encodeURIComponent(slug.trim())}`;
}

export function getConnectivityDeviceUrl(
  slug: string,
  overrideOrigin?: string
): string {
  return buildCanonicalUrl(getConnectivityDevicePath(slug), overrideOrigin);
}

export function getFibreXPlanPath(planSlugOrId: string): string {
  const safe = encodeURIComponent(planSlugOrId.trim());
  return `/mtn-services/fibrex?plan=${safe}#plan-${safe}`;
}

export function getFibreXPlanUrl(
  planSlugOrId: string,
  overrideOrigin?: string
): string {
  return buildCanonicalUrl(getFibreXPlanPath(planSlugOrId), overrideOrigin);
}

export function getFashionProductPath(slug: string): string {
  return `/shop/clothes/${encodeURIComponent(slug.trim())}`;
}

export function getFashionProductUrl(
  slug: string,
  overrideOrigin?: string
): string {
  return buildCanonicalUrl(getFashionProductPath(slug), overrideOrigin);
}

export function getStayPropertyPath(slug: string): string {
  return `/stays/${encodeURIComponent(slug.trim())}`;
}

export function getStayPropertyUrl(
  slug: string,
  overrideOrigin?: string
): string {
  return buildCanonicalUrl(getStayPropertyPath(slug), overrideOrigin);
}

export function getFleetVehiclePath(slug: string): string {
  return `/car-hire/${encodeURIComponent(slug.trim())}`;
}

export function getFleetVehicleUrl(
  slug: string,
  overrideOrigin?: string
): string {
  return buildCanonicalUrl(getFleetVehiclePath(slug), overrideOrigin);
}

export function getServicePageUrl(
  path: string,
  anchor?: string,
  overrideOrigin?: string
): string {
  const cleanAnchor = anchor ? `#${anchor.replace(/^#/, '')}` : '';
  return buildCanonicalUrl(`${path}${cleanAnchor}`, overrideOrigin);
}

export function buildShareText(params: {
  title: string;
  priceLabel?: string;
  summary?: string;
}): string {
  const parts: string[] = [params.title.trim()];
  if (params.priceLabel && params.priceLabel.trim()) {
    parts.push(params.priceLabel.trim());
  }
  const headline = parts.join(' — ');
  if (params.summary && params.summary.trim()) {
    return `${headline} | ${params.summary.trim()}`;
  }
  return `${headline} | LifestyleNG`;
}

export function buildSocialShareUrls(params: {
  title: string;
  text: string;
  url: string;
}): {
  whatsapp: string;
  x: string;
  facebook: string;
} {
  const fullMessage = `${params.text}\n${params.url}`;
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(params.text)}&url=${encodeURIComponent(params.url)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(params.url)}`,
  };
}

/**
 * Adds, updates, or clears the `?item=` Quick-View query parameter on a relative
 * or absolute URL while preserving all existing search params and hash anchors.
 */
export function setQuickViewItemParam(
  currentPathOrUrl: string,
  slug: string | null
): string {
  const isAbsolute = /^https?:\/\//i.test(currentPathOrUrl);
  const parsed = new URL(
    currentPathOrUrl,
    isAbsolute ? undefined : DEFAULT_CANONICAL_ORIGIN
  );

  if (slug && slug.trim()) {
    parsed.searchParams.set('item', slug.trim());
  } else {
    parsed.searchParams.delete('item');
  }

  if (isAbsolute) {
    return parsed.toString();
  }

  const search = parsed.searchParams.toString();
  return `${parsed.pathname}${search ? `?${search}` : ''}${parsed.hash}`;
}

/**
 * Extracts the Quick-View item slug from a URL search string (`?item=slug`).
 */
export function getQuickViewItemParam(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw =
    params.get('item') ?? params.get('device') ?? params.get('sku') ?? '';
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}
