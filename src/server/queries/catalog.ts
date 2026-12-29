import {
  DEFAULT_CONNECTIVITY_FIBREX,
  readCmsStoreAsync,
  readCmsStoreCachedAsync,
} from '@/server/services/cms-store';
import type {
  CarHireBookingRecord,
  CmsCategoryItem,
  CmsPageConfig,
  ConnectivityFibreXConfig,
  FleetVehicleView,
  ProductCatalogItem,
  ProductSubPillar,
  StayBookingRecord,
  StayCarBundleOfferConfig,
  StayCategoryItem,
  StayManualBlockRecord,
  StayPropertyView,
} from '@/types';
import { DEFAULT_STAY_CAR_BUNDLE } from '@/lib/stay-availability';

export async function getAllProductsCatalog(): Promise<ProductCatalogItem[]> {
  return (await readCmsStoreCachedAsync()).products;
}

export async function getFashionCatalog(
  subPillar?: ProductSubPillar
): Promise<ProductCatalogItem[]> {
  const fashion = (await readCmsStoreCachedAsync()).products.filter(
    (p) => p.division === 'FASHION_BOUTIQUE'
  );
  if (!subPillar) {
    return fashion;
  }
  return fashion.filter((p) => p.subPillar === subPillar);
}

export async function getProductBySlug(
  slug: string
): Promise<ProductCatalogItem | null> {
  return (
    (await readCmsStoreCachedAsync()).products.find((p) => p.slug === slug) ??
    null
  );
}

export async function getMtnHardwareCatalog(): Promise<ProductCatalogItem[]> {
  return (await readCmsStoreCachedAsync()).products
    .filter((p) => p.division === 'MTN_SERVICES')
    .slice()
    .sort((a, b) => (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999));
}

export async function getMtnDeviceBySlug(
  slug: string
): Promise<ProductCatalogItem | null> {
  return (
    (await readCmsStoreCachedAsync()).products.find(
      (p) => p.division === 'MTN_SERVICES' && p.slug === slug
    ) ?? null
  );
}

export async function getConnectivityFibreXConfig(): Promise<ConnectivityFibreXConfig> {
  const store = await readCmsStoreCachedAsync();
  return store.connectivityFibreX ?? DEFAULT_CONNECTIVITY_FIBREX;
}

export async function getCategoriesCatalog(): Promise<CmsCategoryItem[]> {
  return (await readCmsStoreCachedAsync()).categories;
}

export async function getStayCategoriesCatalog(): Promise<StayCategoryItem[]> {
  return (await readCmsStoreCachedAsync()).stayCategories;
}

export async function getStayPropertiesCatalog(): Promise<StayPropertyView[]> {
  return (await readCmsStoreCachedAsync()).stayProperties;
}

export async function getStayPropertyBySlug(
  slug: string
): Promise<StayPropertyView | null> {
  return (
    (await readCmsStoreCachedAsync()).stayProperties.find(
      (s) => s.slug === slug
    ) ?? null
  );
}

export async function getFleetVehiclesCatalog(): Promise<FleetVehicleView[]> {
  return (await readCmsStoreCachedAsync()).fleetVehicles;
}

export async function getFleetVehicleBySlug(
  slug: string
): Promise<FleetVehicleView | null> {
  return (
    (await readCmsStoreCachedAsync()).fleetVehicles.find(
      (v) => v.slug === slug
    ) ?? null
  );
}

export async function getStorefrontPageConfig(
  pagePath: CmsPageConfig['path']
): Promise<CmsPageConfig> {
  const store = await readCmsStoreCachedAsync();
  const found = store.pages.find((p) => p.path === pagePath);
  if (found) return found;
  return (
    store.pages[0] ?? {
      path: pagePath,
      pageName: pagePath,
      heroEyebrow: 'lifestyleng.org',
      heroHeadline: 'Lifestyle Corporate Networks Ltd.',
      heroDescription: 'Wear It. Connect It. Stay in It. Move with It.',
      primaryCtaText: 'Shop Store',
      primaryCtaHref: '/shop/clothes',
      heroTiles: [],
      customSections: [],
      updatedAt: new Date().toISOString(),
    }
  );
}

export async function getAllStorefrontPagesConfig(): Promise<CmsPageConfig[]> {
  return (await readCmsStoreCachedAsync()).pages;
}

export async function getStayCarBundleOffer(): Promise<StayCarBundleOfferConfig> {
  const store = await readCmsStoreCachedAsync();
  return store.stayCarBundle ?? DEFAULT_STAY_CAR_BUNDLE;
}

export async function getStayBookingsAdmin(): Promise<StayBookingRecord[]> {
  const store = await readCmsStoreAsync();
  return store.stayBookings ?? [];
}

export async function getStayManualBlocksAdmin(): Promise<
  StayManualBlockRecord[]
> {
  const store = await readCmsStoreAsync();
  return store.stayManualBlocks ?? [];
}

export async function getCarHireBookingsAdmin(): Promise<
  CarHireBookingRecord[]
> {
  const store = await readCmsStoreAsync();
  return store.carHireBookings ?? [];
}
