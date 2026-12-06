import type { MetadataRoute } from 'next';
import { resolveAppUrl } from '@/lib/app-url';
import {
  getFashionCatalog,
  getFleetVehiclesCatalog,
  getMtnHardwareCatalog,
  getStayPropertiesCatalog,
} from '@/server/queries/catalog';

const SITE_URL = resolveAppUrl(process.env.NEXT_PUBLIC_APP_URL);

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    {
      url: `${SITE_URL}/shop/clothes`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/connectivity`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/mtn-services/fibrex`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/stays`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/car-hire`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/booking-form`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/about`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${SITE_URL}/contact`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/faqs`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
  ];

  try {
    const [products, mtnDevices, stays, vehicles] = await Promise.all([
      getFashionCatalog(),
      getMtnHardwareCatalog(),
      getStayPropertiesCatalog(),
      getFleetVehiclesCatalog(),
    ]);

    const productRoutes: MetadataRoute.Sitemap = products.map((product) => ({
      url: `${SITE_URL}/shop/clothes/${product.slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

    const connectivityRoutes: MetadataRoute.Sitemap = mtnDevices.map(
      (device) => ({
        url: `${SITE_URL}/connectivity/${device.slug}`,
        lastModified: now,
        changeFrequency: 'weekly',
        priority: 0.85,
      })
    );

    const stayRoutes: MetadataRoute.Sitemap = stays.map((stay) => ({
      url: `${SITE_URL}/stays/${stay.slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    }));

    const vehicleRoutes: MetadataRoute.Sitemap = vehicles.map((vehicle) => ({
      url: `${SITE_URL}/car-hire/${vehicle.slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

    return [
      ...staticRoutes,
      ...connectivityRoutes,
      ...productRoutes,
      ...stayRoutes,
      ...vehicleRoutes,
    ];
  } catch {
    return staticRoutes;
  }
}
