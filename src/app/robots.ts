import type { MetadataRoute } from 'next';
import { resolveAppUrl } from '@/lib/app-url';

const SITE_URL = resolveAppUrl(process.env.NEXT_PUBLIC_APP_URL);

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/admin/', '/api/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
