import type { Metadata } from 'next';
import {
  getCategoriesCatalog,
  getFashionCatalog,
  getProductBySlug,
  getStorefrontPageConfig,
} from '@/server/queries/catalog';
import { formatKoboToNaira } from '@/lib/money';
import { buildEntityMetadata } from '@/lib/seo-metadata';
import { getFashionProductPath } from '@/lib/share-url';
import { FashionCatalogClient } from '@/components/divisions/fashion/fashion-catalog-client';
import { CmsCustomSections } from '@/components/layout/cms-custom-sections';

export const dynamic = 'force-dynamic';

interface ShopClothesSearchParams {
  q?: string;
  category?: string;
  size?: string;
  sort?: string;
  item?: string;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<ShopClothesSearchParams>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const itemSlug = sp.item?.trim();

  if (itemSlug) {
    const product = await getProductBySlug(itemSlug);
    if (product) {
      const priceKobo = product.variants[0]?.priceKobo ?? product.basePriceKobo;
      const priceText = formatKoboToNaira(priceKobo);
      return buildEntityMetadata({
        title: `${product.title} — ${priceText}`,
        description: `${priceText} — ${product.subtitle || product.description.slice(0, 150)}`,
        canonicalPath: getFashionProductPath(product.slug),
        imageUrl: product.images[0],
        imageAlt: product.title,
        imageWidth: 1080,
        imageHeight: 1250,
      });
    }
  }

  return buildEntityMetadata({
    title: 'Lifestyle Collections — Menswear, Footwear & Leather Goods in Abuja',
    description:
      'Shop ready-to-wear menswear, Italian leather footwear, bags, and accessories online or visit Lifestyle Collections at Suite 83, H&A Plaza, Wuye, Abuja.',
    canonicalPath: '/shop/clothes',
  });
}

export default async function ShopClothesPage({
  searchParams,
}: {
  searchParams: Promise<ShopClothesSearchParams>;
}) {
  const [resolvedParams, products, categories, pageConfig] = await Promise.all([
    searchParams,
    getFashionCatalog(),
    getCategoriesCatalog(),
    getStorefrontPageConfig('/shop/clothes'),
  ]);

  const fashionCategories = categories.filter(
    (c) => c.division === 'FASHION_BOUTIQUE' && c.isActive
  );

  return (
    <div className="mx-auto max-w-[1200px] space-y-12 px-4 py-8 sm:px-6 sm:py-10">
      <FashionCatalogClient
        products={products}
        categories={fashionCategories}
        heroEyebrow={pageConfig.heroEyebrow}
        heroHeadline={pageConfig.heroHeadline}
        heroDescription={pageConfig.heroDescription}
        initialSearchQuery={resolvedParams.q ?? ''}
        initialCategory={resolvedParams.category}
        initialSize={resolvedParams.size}
        initialSort={resolvedParams.sort}
        initialItemSlug={resolvedParams.item}
      />
      <CmsCustomSections sections={pageConfig.customSections} />
    </div>
  );
}
