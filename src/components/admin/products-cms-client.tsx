'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type {
  CmsCategoryItem,
  CmsPageConfig,
  ProductCatalogItem,
} from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import {
  deleteProductCmsAction,
  quickUpdateProductStockCmsAction,
} from '@/server/actions/cms';
import { PagesCmsClient } from './pages-cms-client';
import {
  AdminConfirmDialog,
  AdminFeedbackBanner,
  notifyStorefrontSync,
  type AdminFeedback,
} from './admin-cms-shared';
import { ProductEditorModal } from './product-editor-modal';
import { ProductCategoriesPanel } from './product-categories-panel';

type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
type AdminSubTab = 'PRODUCTS' | 'CATEGORIES' | 'PAGES';

function getProductStockStatus(totalStock: number): StockStatus {
  if (totalStock <= 0) return 'OUT_OF_STOCK';
  if (totalStock <= 3) return 'LOW_STOCK';
  return 'IN_STOCK';
}

export function ProductsCmsClient({
  initialProducts,
  initialCategories,
  initialPages,
}: {
  initialProducts: ProductCatalogItem[];
  initialCategories: CmsCategoryItem[];
  initialPages: CmsPageConfig[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminSubTab>('PRODUCTS');
  const [products, setProducts] =
    useState<ProductCatalogItem[]>(initialProducts);
  const [categories, setCategories] =
    useState<CmsCategoryItem[]>(initialCategories);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockStatus>('ALL');

  const [editorState, setEditorState] = useState<{
    open: boolean;
    product: ProductCatalogItem | null;
  }>({ open: false, product: null });
  const [productToDelete, setProductToDelete] =
    useState<ProductCatalogItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [banner, setBanner] = useState<AdminFeedback | null>(null);
  const [updatingStockId, setUpdatingStockId] = useState<string | null>(null);

  const filteredProducts = products.filter((p) => {
    const totalStock = p.variants.reduce((acc, v) => acc + v.availableStock, 0);
    const status = getProductStockStatus(totalStock);
    const matchesSearch =
      !searchQuery.trim() ||
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.variants.some((v) =>
        v.sku.toLowerCase().includes(searchQuery.toLowerCase())
      );
    const matchesCategory =
      categoryFilter === 'ALL' || p.subPillar === categoryFilter;
    const matchesStatus = statusFilter === 'ALL' || status === statusFilter;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  function syncAndRefresh() {
    notifyStorefrontSync();
    router.refresh();
  }

  async function handleQuickStockAdjust(
    product: ProductCatalogItem,
    nextStock: number
  ) {
    const safeStock = Math.max(0, nextStock);
    setUpdatingStockId(product.id);
    setBanner(null);

    const currentWuye = product.variants[0]?.wuyeFloorStock ?? 0;
    try {
      const response = await quickUpdateProductStockCmsAction({
        productId: product.id,
        availableStock: safeStock,
        wuyeFloorStock: Math.min(currentWuye, safeStock),
      });

      if (response.error) {
        setBanner({ type: 'error', message: response.error.message });
        return;
      }

      const updated = response.data;
      setProducts((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
      setBanner({
        type: 'success',
        message: `Stock for "${updated.title}" updated to ${safeStock} unit(s).`,
      });
      syncAndRefresh();
    } catch {
      setBanner({
        type: 'error',
        message: 'Unable to update stock right now. Please try again.',
      });
    } finally {
      setUpdatingStockId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!productToDelete) return;
    setIsDeleting(true);
    setBanner(null);

    try {
      const response = await deleteProductCmsAction({ id: productToDelete.id });

      if (response.error) {
        setBanner({ type: 'error', message: response.error.message });
        setProductToDelete(null);
        return;
      }

      const deletedTitle = productToDelete.title;
      const deletedId = productToDelete.id;
      setProducts((prev) => prev.filter((p) => p.id !== deletedId));
      setProductToDelete(null);
      setBanner({
        type: 'success',
        message: `Deleted "${deletedTitle}" from catalog and reconciled active carts.`,
      });
      syncAndRefresh();
    } catch {
      setBanner({
        type: 'error',
        message: 'Unable to delete product right now. Please try again.',
      });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('PRODUCTS')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'PRODUCTS'
                ? 'bg-neutral-950 text-white'
                : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            Products &amp; Inventory ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('CATEGORIES')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'CATEGORIES'
                ? 'bg-neutral-950 text-white'
                : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            Categories ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PAGES')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'PAGES'
                ? 'bg-neutral-950 text-white'
                : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            Pages &amp; Storefront Imagery ({initialPages.length})
          </button>
        </div>

        {activeTab === 'PRODUCTS' ? (
          <button
            type="button"
            onClick={() => setEditorState({ open: true, product: null })}
            className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
          >
            <Plus className="h-4 w-4" />
            Add New Product
          </button>
        ) : null}
      </div>

      <AdminFeedbackBanner
        feedback={banner}
        onDismiss={() => setBanner(null)}
      />

      {activeTab === 'PRODUCTS' ? (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-lg border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products by title, SKU, or description..."
                aria-label="Search products"
                className="w-full rounded-md border border-neutral-300 py-2 pl-9 pr-3 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-800"
              >
                <option value="ALL">All Categories</option>
                <option value="CLOTHING">Clothing</option>
                <option value="SHOES">Shoes</option>
                <option value="BAGS">Bags</option>
                <option value="ACCESSORIES">Accessories</option>
                <option value="MTN_HARDWARE">MTN 5G Routers &amp; MiFis</option>
              </select>

              <select
                aria-label="Filter by stock status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | StockStatus)
                }
                className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-800"
              >
                <option value="ALL">All Stock Statuses</option>
                <option value="IN_STOCK">In Stock</option>
                <option value="LOW_STOCK">Low Stock (&lt;= 3)</option>
                <option value="OUT_OF_STOCK">Out of Stock (0)</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Price (NGN)</th>
                  <th className="px-4 py-3 font-semibold">
                    Stock &amp; Quick Adjust
                  </th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-neutral-500"
                    >
                      No products match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => {
                    const primaryVariant = product.variants[0];
                    const primaryStock = primaryVariant?.availableStock ?? 0;
                    const totalStock = product.variants.reduce(
                      (acc, v) => acc + v.availableStock,
                      0
                    );
                    const wuyeStock = product.variants.reduce(
                      (acc, v) => acc + v.wuyeFloorStock,
                      0
                    );
                    const status = getProductStockStatus(totalStock);
                    const isUpdating = updatingStockId === product.id;

                    return (
                      <tr key={product.id} className="hover:bg-neutral-50/80">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded border border-neutral-200 bg-neutral-100">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={product.images[0] ?? ''}
                                alt={product.title}
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-neutral-950">
                                {product.title}
                              </p>
                              <p className="truncate text-[11px] text-neutral-500">
                                SKU: {primaryVariant?.sku ?? 'N/A'} • Size:{' '}
                                {primaryVariant?.size ?? 'Standard'}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <span className="inline-block rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-800">
                            {product.subPillar}
                          </span>
                          <span className="mt-0.5 block text-[10px] text-neutral-500">
                            {product.division === 'FASHION_BOUTIQUE'
                              ? 'Lifestyle Collections'
                              : 'Lifestyle Connectivity'}
                          </span>
                        </td>

                        <td className="px-4 py-3 tabular-nums">
                          <span className="font-bold text-neutral-950">
                            {formatKoboToNaira(product.basePriceKobo)}
                          </span>
                          {product.compareAtPriceKobo &&
                          product.compareAtPriceKobo > product.basePriceKobo ? (
                            <span className="block text-[11px] text-neutral-400 line-through">
                              {formatKoboToNaira(product.compareAtPriceKobo)}
                            </span>
                          ) : null}
                        </td>

                        <td className="px-4 py-3 tabular-nums">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-neutral-900">
                              {totalStock} units
                            </span>
                            <span className="text-[11px] text-neutral-500">
                              ({wuyeStock} Wuye
                              {product.variants.length > 1
                                ? ` • ${product.variants.length} variants`
                                : ''}
                              )
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isUpdating || primaryStock <= 0}
                              onClick={() =>
                                void handleQuickStockAdjust(
                                  product,
                                  primaryStock - 1
                                )
                              }
                              aria-label={`Decrease stock for ${product.title}`}
                              className="rounded border border-neutral-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 disabled:opacity-40"
                            >
                              -1
                            </button>
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() =>
                                void handleQuickStockAdjust(
                                  product,
                                  primaryStock + 1
                                )
                              }
                              aria-label={`Increase stock for ${product.title}`}
                              className="rounded border border-neutral-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 disabled:opacity-40"
                            >
                              +1
                            </button>
                            {primaryStock > 0 ? (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() =>
                                  void handleQuickStockAdjust(product, 0)
                                }
                                className="rounded border border-neutral-300 bg-white px-2 py-0.5 text-[11px] text-neutral-600 hover:bg-neutral-100 disabled:opacity-40"
                              >
                                Set 0
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() =>
                                  void handleQuickStockAdjust(product, 10)
                                }
                                className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-40"
                              >
                                Restock +10
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          {status === 'IN_STOCK' ? (
                            <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                              In Stock
                            </span>
                          ) : status === 'LOW_STOCK' ? (
                            <span className="inline-block rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              Low Stock
                            </span>
                          ) : (
                            <span className="inline-block rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                              Out of Stock
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={
                                product.division === 'MTN_SERVICES'
                                  ? `/connectivity/${product.slug}`
                                  : `/shop/clothes/${product.slug}`
                              }
                              className="inline-flex items-center gap-1 rounded border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50"
                            >
                              <span>View</span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                            <button
                              type="button"
                              onClick={() =>
                                setEditorState({ open: true, product })
                              }
                              className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-50"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setProductToDelete(product)}
                              className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {activeTab === 'CATEGORIES' ? (
        <ProductCategoriesPanel
          categories={categories}
          onCategoriesChange={setCategories}
          onNotify={setBanner}
          onSynced={syncAndRefresh}
        />
      ) : null}

      {activeTab === 'PAGES' ? (
        <PagesCmsClient initialPages={initialPages} />
      ) : null}

      {editorState.open ? (
        <ProductEditorModal
          key={editorState.product?.id ?? 'new'}
          product={editorState.product}
          defaultSku={`LNG-WUY-${String(products.length + 1).padStart(3, '0')}`}
          onClose={() => setEditorState({ open: false, product: null })}
          onSaved={(saved, isEditing, uploadedCount) => {
            setProducts((prev) => {
              const exists = prev.some((p) => p.id === saved.id);
              return exists
                ? prev.map((p) => (p.id === saved.id ? saved : p))
                : [saved, ...prev];
            });
            setEditorState({ open: false, product: null });
            setBanner({
              type: 'success',
              message:
                uploadedCount > 0
                  ? 'Saved! Photos are live now (site refresh completes in ~45s).'
                  : !isEditing
                    ? `Created "${saved.title}" (${formatKoboToNaira(saved.basePriceKobo)}). Now live on storefront.`
                    : `Updated "${saved.title}". Changes reflected immediately on storefront.`,
            });
            syncAndRefresh();
          }}
        />
      ) : null}

      <AdminConfirmDialog
        isOpen={Boolean(productToDelete)}
        title={`Delete ${productToDelete?.title ?? ''}?`}
        description={
          <>
            Delete <strong>{productToDelete?.title}</strong>? This cannot be
            undone. The item will be removed from the storefront catalog and any
            active shopping bags immediately.
          </>
        }
        confirmLabel="Delete Product"
        isPending={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setProductToDelete(null)}
      />
    </div>
  );
}
