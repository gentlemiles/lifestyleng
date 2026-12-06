import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getProductBySlug } from '@/server/queries/catalog';
import { formatKoboToNaira } from '@/lib/money';
import { buildEntityMetadata } from '@/lib/seo-metadata';
import { getFashionProductPath } from '@/lib/share-url';
import { ProductDetailClient } from '@/components/divisions/fashion/product-detail-client';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    return buildEntityMetadata({
      title: 'Product Not Found — Lifestyle Collections',
      description:
        'Explore ready-to-wear menswear, Italian leather footwear, bags, and accessories at Lifestyle Collections in Wuye, Abuja.',
      canonicalPath: '/shop/clothes',
    });
  }

  const priceKobo = product.variants[0]?.priceKobo ?? product.basePriceKobo;
  const priceText = formatKoboToNaira(priceKobo);

  return buildEntityMetadata({
    title: `${product.title} — ${priceText}`,
    description: `${priceText} — ${product.subtitle || product.description.slice(0, 150)} Available for Abuja delivery or free pickup at Suite 83, H&A Plaza, Wuye.`,
    canonicalPath: getFashionProductPath(product.slug),
    imageUrl: product.images[0],
    imageAlt: product.title,
    imageWidth: 1080,
    imageHeight: 1250,
  });
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
      <nav aria-label="Breadcrumb" className="text-xs text-[#6E6E73]">
        <Link href="/shop/clothes" className="hover:text-[#1D1D1F]">
          ← Back to Lifestyle Collections
        </Link>
      </nav>
      <ProductDetailClient product={product} />
    </div>
  );
}
