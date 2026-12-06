'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { ProductCatalogItem } from '@/types';
import { koboToNairaWhole } from '@/lib/money';
import { upsertProductCmsAction } from '@/server/actions/cms';
import {
  MediaPickerField,
  MultiPhotoGalleryField,
  invalidateAdminMediaLibraryCache,
} from '@/components/admin/media-picker-field';
import {
  commitStagedMediaValues,
  resolveStagedUrl,
  revokeStagedMediaTokens,
} from '@/lib/staged-media';

interface ProductFormState {
  id?: string;
  title: string;
  subtitle: string;
  division: 'FASHION_BOUTIQUE' | 'MTN_SERVICES';
  subPillar:
    | 'CLOTHING'
    | 'SHOES'
    | 'BAGS'
    | 'ACCESSORIES'
    | 'MTN_HARDWARE'
    | 'MTN_SERVICE_PLAN';
  priceNaira: string;
  compareAtPriceNaira: string;
  availableStock: string;
  wuyeFloorStock: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  imageUrl: string;
  additionalImages: string[];
  description: string;
  isWuyePickupEligible: boolean;
}

function buildInitialProductForm(
  product: ProductCatalogItem | null,
  defaultSku: string
): ProductFormState {
  if (!product) {
    return {
      title: '',
      subtitle: 'Suite 83 / Block B70, H&A Plaza, Wuye',
      division: 'FASHION_BOUTIQUE',
      subPillar: 'CLOTHING',
      priceNaira: '',
      compareAtPriceNaira: '',
      availableStock: '10',
      wuyeFloorStock: '6',
      sku: defaultSku,
      size: 'L',
      colorName: 'Obsidian Black',
      colorHex: '#1B1B1D',
      imageUrl: '',
      additionalImages: [],
      description: '',
      isWuyePickupEligible: true,
    };
  }

  const primaryVariant = product.variants[0];
  const totalStock = product.variants.reduce(
    (acc, v) => acc + v.availableStock,
    0
  );
  const wuyeStock = product.variants.reduce(
    (acc, v) => acc + v.wuyeFloorStock,
    0
  );

  return {
    id: product.id,
    title: product.title,
    subtitle: product.subtitle ?? '',
    division: product.division,
    subPillar: product.subPillar,
    priceNaira: String(koboToNairaWhole(product.basePriceKobo)),
    compareAtPriceNaira: product.compareAtPriceKobo
      ? String(koboToNairaWhole(product.compareAtPriceKobo))
      : '',
    availableStock: String(primaryVariant?.availableStock ?? totalStock),
    wuyeFloorStock: String(primaryVariant?.wuyeFloorStock ?? wuyeStock),
    sku: primaryVariant?.sku ?? defaultSku,
    size: primaryVariant?.size ?? 'One Size',
    colorName: primaryVariant?.colorName ?? 'Standard',
    colorHex: primaryVariant?.colorHex ?? '#1B1B1D',
    imageUrl: product.images[0] ?? '',
    additionalImages: product.images.slice(1).filter(Boolean),
    description: product.description,
    isWuyePickupEligible: product.isWuyePickupEligible,
  };
}

export interface ProductEditorModalProps {
  product: ProductCatalogItem | null;
  defaultSku: string;
  onClose: () => void;
  onSaved: (
    saved: ProductCatalogItem,
    isEditing: boolean,
    uploadedCount: number
  ) => void;
}

export function ProductEditorModal({
  product,
  defaultSku,
  onClose,
  onSaved,
}: ProductEditorModalProps) {
  const [formState, setFormState] = useState<ProductFormState>(() =>
    buildInitialProductForm(product, defaultSku)
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState('Saving...');
  const [formError, setFormError] = useState<string | null>(null);

  const isEditing = Boolean(product);
  const mediaFolder =
    formState.subPillar === 'MTN_HARDWARE' ||
    formState.subPillar === 'MTN_SERVICE_PLAN'
      ? 'connectivity'
      : 'products';

  function handleClose() {
    revokeStagedMediaTokens([formState.imageUrl, ...formState.additionalImages]);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsedPrice = Number(formState.priceNaira);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Please enter a valid positive price in Naira (₦).');
      return;
    }

    const parsedCompare = formState.compareAtPriceNaira.trim()
      ? Number(formState.compareAtPriceNaira)
      : null;
    if (
      parsedCompare !== null &&
      (!Number.isFinite(parsedCompare) || parsedCompare <= 0)
    ) {
      setFormError('Compare-at price must be a positive number or left blank.');
      return;
    }

    const parsedStock = Number(formState.availableStock);
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setFormError('Stock quantity must be a whole number (0 or greater).');
      return;
    }

    const parsedWuyeStock = Number(formState.wuyeFloorStock);
    if (!Number.isInteger(parsedWuyeStock) || parsedWuyeStock < 0) {
      setFormError('Wuye floor stock must be a whole number (0 or greater).');
      return;
    }

    if (!formState.imageUrl.trim()) {
      setFormError(
        'Please upload a primary photo or select one from Browse Library.'
      );
      return;
    }

    setIsSubmitting(true);
    setSubmitStatus('Saving...');

    const divisionForCategory: 'FASHION_BOUTIQUE' | 'MTN_SERVICES' =
      formState.subPillar === 'MTN_HARDWARE' ||
      formState.subPillar === 'MTN_SERVICE_PLAN'
        ? 'MTN_SERVICES'
        : 'FASHION_BOUTIQUE';

    try {
      const { urlMap, uploadedCount } = await commitStagedMediaValues(
        [formState.imageUrl, ...formState.additionalImages],
        setSubmitStatus
      );
      if (uploadedCount > 0) {
        invalidateAdminMediaLibraryCache();
      }
      setSubmitStatus('Saving...');

      const resolvedPrimaryImage = resolveStagedUrl(
        formState.imageUrl.trim(),
        urlMap
      );
      const resolvedAdditionalImages = formState.additionalImages
        .map((url) => resolveStagedUrl(url.trim(), urlMap))
        .filter((url) => url.length > 0);

      const response = await upsertProductCmsAction({
        id: formState.id,
        title: formState.title.trim(),
        subtitle: formState.subtitle.trim(),
        division: divisionForCategory,
        subPillar: formState.subPillar,
        priceNaira: parsedPrice,
        compareAtPriceNaira: parsedCompare,
        availableStock: parsedStock,
        wuyeFloorStock: Math.min(parsedWuyeStock, parsedStock),
        sku: formState.sku.trim() || `LNG-SKU-${Date.now().toString().slice(-4)}`,
        variantTitle: `${formState.size.trim() || 'Standard'} • ${
          formState.colorName.trim() || 'Standard'
        }`,
        size: formState.size.trim() || 'One Size',
        colorName: formState.colorName.trim() || 'Standard',
        colorHex: formState.colorHex.trim() || '#1B1B1D',
        imageUrl: resolvedPrimaryImage,
        additionalImages: resolvedAdditionalImages,
        description: formState.description.trim(),
        isWuyePickupEligible: formState.isWuyePickupEligible,
      });

      if (response.error) {
        setFormError(response.error.message);
        return;
      }

      onSaved(response.data, isEditing, uploadedCount);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to save product right now. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
      setSubmitStatus('Saving...');
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-heading"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
    >
      <div className="my-8 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-neutral-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-4">
          <h2
            id="product-modal-heading"
            className="text-base font-bold text-neutral-950"
          >
            {isEditing ? `Edit Product: ${formState.title}` : 'Add New Product'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="rounded p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700">
                Product Title *
              </label>
              <input
                type="text"
                value={formState.title}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="e.g. Senator Kaftan Set — Midnight Black"
                required
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Category *
              </label>
              <select
                value={formState.subPillar}
                onChange={(e) => {
                  const nextCat = e.target
                    .value as ProductFormState['subPillar'];
                  const nextDiv =
                    nextCat === 'MTN_HARDWARE' ||
                    nextCat === 'MTN_SERVICE_PLAN'
                      ? 'MTN_SERVICES'
                      : 'FASHION_BOUTIQUE';
                  setFormState((prev) => ({
                    ...prev,
                    subPillar: nextCat,
                    division: nextDiv,
                  }));
                }}
                className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900"
              >
                <option value="CLOTHING">Clothing (Lifestyle Collections)</option>
                <option value="SHOES">Shoes (Lifestyle Collections)</option>
                <option value="BAGS">Bags (Lifestyle Collections)</option>
                <option value="ACCESSORIES">
                  Accessories (Lifestyle Collections)
                </option>
                <option value="MTN_HARDWARE">
                  MTN 5G Routers &amp; MiFis (Lifestyle Connectivity)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Subtitle / Store Location Note
              </label>
              <input
                type="text"
                value={formState.subtitle}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    subtitle: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Price in Naira (₦) *
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={formState.priceNaira}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    priceNaira: e.target.value,
                  }))
                }
                placeholder="e.g. 145000"
                required
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-semibold text-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Compare-At Price in Naira (₦) (Optional)
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={formState.compareAtPriceNaira}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    compareAtPriceNaira: e.target.value,
                  }))
                }
                placeholder="e.g. 165000"
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Total Available Stock *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={formState.availableStock}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    availableStock: e.target.value,
                  }))
                }
                required
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Wuye Store Floor Stock (Suite 83)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={formState.wuyeFloorStock}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    wuyeFloorStock: e.target.value,
                  }))
                }
                required
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                SKU *
              </label>
              <input
                type="text"
                value={formState.sku}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, sku: e.target.value }))
                }
                required
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Size / Variant Label
              </label>
              <input
                type="text"
                value={formState.size}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, size: e.target.value }))
                }
                placeholder="M, L, XL, EU 42, or One Size"
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Color Name
              </label>
              <input
                type="text"
                value={formState.colorName}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    colorName: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
              />
            </div>

            <div className="sm:col-span-2">
              <MediaPickerField
                label="Primary Image"
                value={formState.imageUrl}
                onChange={(nextUrl) =>
                  setFormState((prev) => ({ ...prev, imageUrl: nextUrl }))
                }
                onAdditionalPhotosStaged={(extraTokens) =>
                  setFormState((prev) => ({
                    ...prev,
                    additionalImages: [
                      ...prev.additionalImages,
                      ...extraTokens,
                    ].slice(0, 9),
                  }))
                }
                defaultFolder={mediaFolder}
                nameHint={formState.title}
                required
              />
            </div>

            <div className="sm:col-span-2">
              <MultiPhotoGalleryField
                label="Additional Gallery Photos (Optional)"
                values={formState.additionalImages}
                onChange={(nextUrls) =>
                  setFormState((prev) => ({
                    ...prev,
                    additionalImages: nextUrls,
                  }))
                }
                defaultFolder={mediaFolder}
                nameHint={formState.title}
                maxPhotos={9}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700">
                Product Description *
              </label>
              <textarea
                rows={3}
                value={formState.description}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                placeholder="Write clear details on fabric, fit, or hardware specs..."
                required
                className="mt-1 w-full rounded-md border border-neutral-300 p-3 text-xs text-neutral-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-800">
                <input
                  type="checkbox"
                  checked={formState.isWuyePickupEligible}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      isWuyePickupEligible: e.target.checked,
                    }))
                  }
                />
                Eligible for Free In-Store Pickup at Suite 83, H&amp;A Plaza,
                Wuye (₦0)
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-neutral-200 pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-md border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {isSubmitting
                ? submitStatus
                : isEditing
                  ? 'Save Changes'
                  : 'Create Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
