'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import type {
  ConnectivityDeviceCategory,
  ConnectivityGeneration,
  ConnectivityPricingMode,
  ProductCatalogItem,
} from '@/types';
import { koboToNairaWhole } from '@/lib/money';
import { upsertConnectivityDeviceCmsAction } from '@/server/actions/cms';
import {
  MediaPickerField,
  invalidateAdminMediaLibraryCache,
} from '@/components/admin/media-picker-field';
import {
  commitStagedMediaValues,
  resolveStagedUrl,
  revokeStagedMediaTokens,
} from '@/lib/staged-media';

interface DeviceFormState {
  id?: string;
  name: string;
  subtitle: string;
  description: string;
  category: ConnectivityDeviceCategory;
  generation: ConnectivityGeneration;
  pricingMode: ConnectivityPricingMode;
  priceNaira: string;
  badge: string;
  shortSpecsText: string;
  inStock: boolean;
  availableStock: string;
  sku: string;
  featuredOrder: string;
  imageUrl: string;
  secondaryImageUrl: string;
}

function buildInitialDeviceForm(
  device: ProductCatalogItem | null,
  defaultOrder: number
): DeviceFormState {
  if (!device) {
    return {
      name: '',
      subtitle: '',
      description: '',
      category: 'ROUTER_ODU',
      generation: '5G',
      pricingMode: 'FIXED',
      priceNaira: '',
      badge: '5G Device',
      shortSpecsText: '',
      inStock: true,
      availableStock: '15',
      sku: '',
      featuredOrder: String(defaultOrder),
      imageUrl: '',
      secondaryImageUrl: '',
    };
  }

  const primaryVariant = device.variants[0];
  const priceKobo = primaryVariant?.priceKobo ?? device.basePriceKobo;
  const isQuote = device.pricingMode === 'WHATSAPP_QUOTE' || priceKobo <= 0;
  const stock = primaryVariant?.availableStock ?? 0;

  return {
    id: device.id,
    name: device.title,
    subtitle: device.subtitle ?? '',
    description: device.description,
    category: device.connectivityCategory ?? 'ROUTER_ODU',
    generation: device.networkGeneration ?? '5G',
    pricingMode: isQuote ? 'WHATSAPP_QUOTE' : 'FIXED',
    priceNaira: isQuote ? '' : String(koboToNairaWhole(priceKobo)),
    badge: device.badge ?? '',
    shortSpecsText: (device.shortSpecs ?? []).join('\n'),
    inStock: stock > 0,
    availableStock: String(stock),
    sku: primaryVariant?.sku ?? '',
    featuredOrder: String(device.featuredOrder ?? 1),
    imageUrl: device.images[0] ?? '',
    secondaryImageUrl: device.images[1] ?? '',
  };
}

export interface MtnDeviceModalProps {
  device: ProductCatalogItem | null;
  defaultOrder: number;
  onClose: () => void;
  onSaved: (saved: ProductCatalogItem, uploadedCount: number) => void;
}

export function MtnDeviceModal({
  device,
  defaultOrder,
  onClose,
  onSaved,
}: MtnDeviceModalProps) {
  const [formState, setFormState] = useState<DeviceFormState>(() =>
    buildInitialDeviceForm(device, defaultOrder)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('Saving...');
  const [formError, setFormError] = useState<string | null>(null);

  function handleClose() {
    revokeStagedMediaTokens([formState.imageUrl, formState.secondaryImageUrl]);
    onClose();
  }

  async function handleSaveDevice(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);

    const parsedPrice =
      formState.pricingMode === 'WHATSAPP_QUOTE'
        ? 0
        : Number(formState.priceNaira);

    if (
      formState.pricingMode === 'FIXED' &&
      (!Number.isFinite(parsedPrice) || parsedPrice <= 0)
    ) {
      setFormError(
        'Enter a valid NGN price above ₦0, or switch to Request Quote on WhatsApp.'
      );
      setIsSaving(false);
      return;
    }

    if (!formState.imageUrl.trim()) {
      setFormError(
        'Please upload a device photo or select one from Browse Library.'
      );
      setIsSaving(false);
      return;
    }

    const shortSpecs = formState.shortSpecsText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    try {
      setSaveStatus('Saving...');
      const { urlMap, uploadedCount } = await commitStagedMediaValues(
        [formState.imageUrl, formState.secondaryImageUrl],
        setSaveStatus
      );
      if (uploadedCount > 0) {
        invalidateAdminMediaLibraryCache();
      }
      setSaveStatus('Saving...');

      const resolvedPrimaryImage = resolveStagedUrl(
        formState.imageUrl.trim(),
        urlMap
      );
      const resolvedSecondaryImage = formState.secondaryImageUrl.trim()
        ? resolveStagedUrl(formState.secondaryImageUrl.trim(), urlMap)
        : undefined;

      const res = await upsertConnectivityDeviceCmsAction({
        id: formState.id,
        name: formState.name,
        subtitle: formState.subtitle,
        description: formState.description,
        category: formState.category,
        generation: formState.generation,
        pricingMode: formState.pricingMode,
        priceNaira: parsedPrice,
        badge: formState.badge,
        shortSpecs,
        inStock: formState.inStock,
        availableStock: Math.max(
          0,
          Math.floor(Number(formState.availableStock) || 0)
        ),
        sku: formState.sku || undefined,
        featuredOrder: Math.max(
          1,
          Math.floor(Number(formState.featuredOrder) || 1)
        ),
        imageUrl: resolvedPrimaryImage,
        secondaryImageUrl: resolvedSecondaryImage,
      });

      if (res.error) {
        setFormError(res.error.message);
        return;
      }

      onSaved(res.data, uploadedCount);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to save device right now. Please try again.'
      );
    } finally {
      setIsSaving(false);
      setSaveStatus('Saving...');
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit MTN Device"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-neutral-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <h2 className="text-base font-bold text-neutral-950">
            {formState.id ? 'Edit MTN Device' : 'Add New MTN Device'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close device modal"
            className="rounded p-1 text-neutral-500 hover:bg-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSaveDevice}
          className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <label className="block font-semibold text-neutral-700">
              Device Name *
            </label>
            <input
              type="text"
              required
              value={formState.name}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, name: e.target.value }))
              }
              placeholder="e.g. MTN 5G Broadband Router"
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-semibold text-neutral-700">
              Device Category *
            </label>
            <select
              value={formState.category}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  category: e.target.value as ConnectivityDeviceCategory,
                }))
              }
              className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2"
            >
              <option value="ROUTER_ODU">Router / Outdoor ODU</option>
              <option value="MIFI">Pocket MiFi</option>
              <option value="SMARTPHONE">Smartphone</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-neutral-700">
              Network Generation *
            </label>
            <select
              value={formState.generation}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  generation: e.target.value as ConnectivityGeneration,
                }))
              }
              className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2"
            >
              <option value="5G">5G</option>
              <option value="4G">4G</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-neutral-700">
              Pricing Mode *
            </label>
            <select
              value={formState.pricingMode}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  pricingMode: e.target.value as ConnectivityPricingMode,
                }))
              }
              className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2"
            >
              <option value="FIXED">Fixed Price (NGN — Add to Cart)</option>
              <option value="WHATSAPP_QUOTE">
                WhatsApp Quote (Price on Request)
              </option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-neutral-700">
              Price in Naira (₦)
            </label>
            <input
              type="number"
              min={0}
              disabled={formState.pricingMode === 'WHATSAPP_QUOTE'}
              value={formState.priceNaira}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  priceNaira: e.target.value,
                }))
              }
              placeholder={
                formState.pricingMode === 'WHATSAPP_QUOTE'
                  ? 'Quote on WhatsApp'
                  : 'e.g. 63000'
              }
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 disabled:bg-neutral-100"
            />
          </div>

          <div>
            <label className="block font-semibold text-neutral-700">
              Badge Label
            </label>
            <input
              type="text"
              value={formState.badge}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, badge: e.target.value }))
              }
              placeholder="e.g. Flagship • 5G"
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-neutral-700">
                Display Order
              </label>
              <input
                type="number"
                min={1}
                value={formState.featuredOrder}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    featuredOrder: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-neutral-700">
                Stock Units
              </label>
              <input
                type="number"
                min={0}
                value={formState.availableStock}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormState((prev) => ({
                    ...prev,
                    availableStock: val,
                    inStock: Number(val) > 0,
                  }));
                }}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold text-neutral-700">
              Short Subtitle
            </label>
            <input
              type="text"
              value={formState.subtitle}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, subtitle: e.target.value }))
              }
              placeholder="e.g. Wi-Fi 6 Dual-Band • Connects up to 64 devices"
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2"
            />
          </div>

          <div className="sm:col-span-2">
            <MediaPickerField
              label="Primary Device Photo"
              value={formState.imageUrl}
              onChange={(nextUrl) =>
                setFormState((prev) => ({ ...prev, imageUrl: nextUrl }))
              }
              onAdditionalPhotosStaged={(extraTokens) => {
                const second = extraTokens[0];
                if (second) {
                  setFormState((prev) => ({
                    ...prev,
                    secondaryImageUrl: second,
                  }));
                }
              }}
              defaultFolder="connectivity"
              nameHint={formState.name}
              required
            />
          </div>

          <div className="sm:col-span-2">
            <MediaPickerField
              label="Secondary Photo (Optional)"
              value={formState.secondaryImageUrl}
              onChange={(nextUrl) =>
                setFormState((prev) => ({
                  ...prev,
                  secondaryImageUrl: nextUrl,
                }))
              }
              defaultFolder="connectivity"
              nameHint={formState.name ? `${formState.name}-alt` : undefined}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold text-neutral-700">
              Key Specs (One Bullet Per Line)
            </label>
            <textarea
              rows={3}
              value={formState.shortSpecsText}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  shortSpecsText: e.target.value,
                }))
              }
              placeholder="5G NR + Wi-Fi 6 Dual-Band&#10;Connects up to 64 devices"
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold text-neutral-700">
              Description *
            </label>
            <textarea
              rows={2}
              required
              value={formState.description}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2"
            />
          </div>

          {formError ? (
            <p
              role="alert"
              className="font-semibold text-red-700 sm:col-span-2"
            >
              {formError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-4 sm:col-span-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-md border border-neutral-300 px-4 py-2 font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-5 py-2 font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {isSaving ? saveStatus : 'Save Device'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
