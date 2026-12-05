import type { CmsDatabaseState } from '@/server/services/cms-store';

/**
 * Normalizes stored image URLs so relative paths (`/images/...`) and full
 * same-origin URLs (`https://lifestyleng.org/images/...`) resolve identically.
 */
export function normalizeMediaReferencePath(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  let pathOnly = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.pathname.startsWith('/images/')) {
        pathOnly = parsed.pathname;
      }
    } catch {
      return trimmed;
    }
  }

  return pathOnly.split(/[?#]/)[0] ?? pathOnly;
}

function addReference(
  map: Map<string, Set<string>>,
  rawUrl: string | undefined | null,
  label: string
): void {
  if (!rawUrl) return;
  const normalized = normalizeMediaReferencePath(rawUrl);
  if (!normalized || !normalized.startsWith('/images/')) return;

  const existing = map.get(normalized) ?? new Set<string>();
  existing.add(label);
  map.set(normalized, existing);
}

/**
 * Scans the entire `cms_state` payload across all divisions (fashion products,
 * connectivity devices, stay properties & rooms, fleet vehicles, and page hero
 * tiles / custom sections) and maps every referenced `/images/...` path to
 * human-readable item names.
 */
export function scanCmsMediaUsage(
  store: Pick<
    CmsDatabaseState,
    'products' | 'stayProperties' | 'fleetVehicles' | 'pages'
  >
): Map<string, string[]> {
  const refSets = new Map<string, Set<string>>();

  for (const product of store.products ?? []) {
    const label = product.title?.trim() || product.slug || 'Catalog Item';
    for (const img of product.images ?? []) {
      addReference(refSets, img, label);
    }
  }

  for (const stay of store.stayProperties ?? []) {
    const stayLabel = stay.title?.trim() || stay.slug || 'Apartment';
    for (const img of stay.images ?? []) {
      addReference(refSets, img, stayLabel);
    }
    for (const room of stay.rooms ?? []) {
      const roomLabel = room.name?.trim()
        ? `${stayLabel} (${room.name.trim()})`
        : stayLabel;
      addReference(refSets, room.imageUrl, roomLabel);
    }
  }

  for (const vehicle of store.fleetVehicles ?? []) {
    const vehicleLabel = vehicle.name?.trim() || vehicle.slug || 'Fleet Vehicle';
    addReference(refSets, vehicle.imageUrl, vehicleLabel);
  }

  for (const page of store.pages ?? []) {
    const pageLabel = page.pageName?.trim() || page.path || 'Storefront Page';
    for (const tile of page.heroTiles ?? []) {
      const tileLabel = tile.label?.trim()
        ? `${pageLabel}: ${tile.label.trim()}`
        : pageLabel;
      addReference(refSets, tile.imageUrl, tileLabel);
    }
    for (const section of page.customSections ?? []) {
      const secLabel = section.title?.trim()
        ? `${pageLabel}: ${section.title.trim()}`
        : pageLabel;
      addReference(refSets, section.imageUrl, secLabel);
    }
  }

  const result = new Map<string, string[]>();
  for (const [key, set] of refSets.entries()) {
    result.set(key, Array.from(set).sort((a, b) => a.localeCompare(b)));
  }
  return result;
}

export function findCmsMediaReferences(
  store: Pick<
    CmsDatabaseState,
    'products' | 'stayProperties' | 'fleetVehicles' | 'pages'
  >,
  imagePath: string
): string[] {
  const normalized = normalizeMediaReferencePath(imagePath);
  if (!normalized) return [];
  return scanCmsMediaUsage(store).get(normalized) ?? [];
}
