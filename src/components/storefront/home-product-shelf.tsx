'use client';

import type { ProductCatalogItem } from '@/types';
import { ProductCard } from '@/components/commerce/product-card';
import { QuickViewModal } from '@/components/storefront/quick-view-modal';
import { useQuickViewSync } from '@/hooks/use-quick-view-sync';

export function HomeProductShelf({
  products,
}: {
  products: ReadonlyArray<ProductCatalogItem>;
}) {
  const { activeProduct, openQuickView, closeQuickView } = useQuickViewSync(
    products,
    { syncUrl: false }
  );

  return (
    <>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onQuickView={openQuickView}
          />
        ))}
      </div>

      <QuickViewModal product={activeProduct} onClose={closeQuickView} />
    </>
  );
}
