'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ConnectivityDeviceCategory,
  ConnectivityFibreXConfig,
  ConnectivityGeneration,
  ConnectivityPricingMode,
  ProductCatalogItem,
} from '@/types';
import { formatKoboToNaira, koboToNairaWhole } from '@/lib/money';
import {
  deleteProductCmsAction,
  reorderConnectivityDeviceCmsAction,
  toggleConnectivityDeviceStockCmsAction,
  upsertConnectivityDeviceCmsAction,
  upsertConnectivityFibreXCmsAction,
} from '@/server/actions/cms';
import {
  MediaPickerField,
  invalidateAdminMediaLibraryCache,
} from './media-picker-field';
import { MediaSpecsPanel } from './media-specs-panel';
import {
  commitStagedMediaValues,
  resolveStagedUrl,
  revokeStagedMediaTokens,
} from '@/lib/staged-media';

function notifyStorefrontSync() {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('lifestyleng_cms_sync');
      channel.postMessage({ type: 'CMS_UPDATED', timestamp: Date.now() });
      channel.close();
    }
    window.localStorage.setItem('lifestyleng_cms_sync_ts', String(Date.now()));
  } catch {
    // Ignore broadcast errors
  }
}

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

const EMPTY_DEVICE_FORM: DeviceFormState = {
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
  featuredOrder: '8',
  imageUrl: '/images/connectivity/mtn-5g-router-studio-01.webp',
  secondaryImageUrl: '',
};

export function MtnCmsClient({
  initialDevices,
  initialFibreX,
}: {
  initialDevices: ProductCatalogItem[];
  initialFibreX: ConnectivityFibreXConfig;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'DEVICES' | 'FIBREX'>('DEVICES');
  const [devices, setDevices] = useState<ProductCatalogItem[]>(initialDevices);
  const [fibreX, setFibreX] = useState<ConnectivityFibreXConfig>(initialFibreX);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formState, setFormState] = useState<DeviceFormState>(EMPTY_DEVICE_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('Saving...');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deviceToDelete, setDeviceToDelete] =
    useState<ProductCatalogItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [isSavingFibreX, setIsSavingFibreX] = useState(false);

  function closeDeviceModal() {
    revokeStagedMediaTokens([formState.imageUrl, formState.secondaryImageUrl]);
    setIsModalOpen(false);
  }

  function openCreateModal() {
    revokeStagedMediaTokens([formState.imageUrl, formState.secondaryImageUrl]);
    setFormState({
      ...EMPTY_DEVICE_FORM,
      featuredOrder: String(devices.length + 1),
    });
    setFormError(null);
    setIsModalOpen(true);
  }

  function openEditModal(device: ProductCatalogItem) {
    revokeStagedMediaTokens([formState.imageUrl, formState.secondaryImageUrl]);
    const primaryVariant = device.variants[0];
    const priceKobo = primaryVariant?.priceKobo ?? device.basePriceKobo;
    const isQuote = device.pricingMode === 'WHATSAPP_QUOTE' || priceKobo <= 0;
    const stock = primaryVariant?.availableStock ?? 0;

    setFormState({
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
    });
    setFormError(null);
    setIsModalOpen(true);
  }

  async function handleSaveDevice(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);
    setFeedback(null);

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
        'Please upload a device photo or select one from Browse Existing Library.'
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
        availableStock: Math.max(0, Math.floor(Number(formState.availableStock) || 0)),
        sku: formState.sku || undefined,
        featuredOrder: Math.max(1, Math.floor(Number(formState.featuredOrder) || 1)),
        imageUrl: resolvedPrimaryImage,
        secondaryImageUrl: resolvedSecondaryImage,
      });

      if (res.error) {
        setFormError(res.error.message);
        return;
      }

      const saved = res.data;
      setDevices((prev) => {
        const exists = prev.some((d) => d.id === saved.id);
        const next = exists
          ? prev.map((d) => (d.id === saved.id ? saved : d))
          : [...prev, saved];
        return next.sort(
          (a, b) => (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999)
        );
      });

      setIsModalOpen(false);
      setFeedback({
        type: 'success',
        message:
          uploadedCount > 0
            ? 'Saved! Changes are live now (site refresh completes in ~45s).'
            : `Saved "${saved.title}" and synced to /connectivity.`,
      });
      notifyStorefrontSync();
      router.refresh();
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

  async function handleReorder(id: string, direction: 'UP' | 'DOWN') {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await reorderConnectivityDeviceCmsAction({ id, direction });
      if (res.error) {
        setFeedback({ type: 'error', message: res.error.message });
        return;
      }
      setDevices(res.data);
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleStock(device: ProductCatalogItem) {
    const currentStock = device.variants[0]?.availableStock ?? 0;
    const nextInStock = currentStock <= 0;
    setBusyId(device.id);
    setFeedback(null);
    try {
      const res = await toggleConnectivityDeviceStockCmsAction({
        id: device.id,
        inStock: nextInStock,
      });
      if (res.error) {
        setFeedback({ type: 'error', message: res.error.message });
        return;
      }
      setDevices((prev) =>
        prev.map((d) => (d.id === device.id ? res.data : d))
      );
      setFeedback({
        type: 'success',
        message: `"${device.title}" marked ${
          nextInStock ? 'In Stock' : 'Out of Stock'
        }.`,
      });
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deviceToDelete) return;
    setBusyId(deviceToDelete.id);
    try {
      const res = await deleteProductCmsAction({ id: deviceToDelete.id });
      if (res.error) {
        setFeedback({ type: 'error', message: res.error.message });
        return;
      }
      setDevices((prev) => prev.filter((d) => d.id !== deviceToDelete.id));
      setFeedback({
        type: 'success',
        message: `Deleted "${deviceToDelete.title}".`,
      });
      setDeviceToDelete(null);
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveFibreX(e: React.FormEvent) {
    e.preventDefault();
    setIsSavingFibreX(true);
    setFeedback(null);
    try {
      const res = await upsertConnectivityFibreXCmsAction(fibreX);
      if (res.error) {
        setFeedback({ type: 'error', message: res.error.message });
        return;
      }
      setFibreX(res.data);
      setFeedback({
        type: 'success',
        message: 'Saved FibreX copy and monthly plans.',
      });
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setIsSavingFibreX(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#006A6A]">
            Lifestyle Connectivity CMS
          </span>
          <h1 className="font-display text-2xl font-bold text-neutral-950">
            MTN 5G Routers, Pocket MiFis &amp; FibreX
          </h1>
          <p className="mt-0.5 text-xs text-neutral-500">
            Manage purchasable MTN hardware devices first, then customize
            secondary FibreX broadband plans below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/connectivity"
            className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
          >
            <span>View /connectivity</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add MTN Device</span>
          </button>
        </div>
      </div>

      <MediaSpecsPanel />

      {feedback ? (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.message}
        </div>
      ) : null}

      <div className="flex items-center gap-2 border-b border-neutral-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('DEVICES')}
          className={`rounded-md px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'DEVICES'
              ? 'bg-neutral-950 text-white'
              : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          1. MTN Hardware Devices ({devices.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('FIBREX')}
          className={`rounded-md px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'FIBREX'
              ? 'bg-neutral-950 text-white'
              : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          2. Secondary: FibreX Copy &amp; Plans ({fibreX.plans.length})
        </button>
      </div>

      {activeTab === 'DEVICES' ? (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-[11px] uppercase text-neutral-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Order</th>
                <th className="px-4 py-3 font-semibold">Device</th>
                <th className="px-4 py-3 font-semibold">Type / Gen</th>
                <th className="px-4 py-3 font-semibold">Price (NGN)</th>
                <th className="px-4 py-3 font-semibold">Stock</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {devices.map((device, index) => {
                const primaryVariant = device.variants[0];
                const priceKobo =
                  primaryVariant?.priceKobo ?? device.basePriceKobo;
                const isQuote =
                  device.pricingMode === 'WHATSAPP_QUOTE' || priceKobo <= 0;
                const stock = primaryVariant?.availableStock ?? 0;
                const isBusy = busyId === device.id;

                return (
                  <tr key={device.id} className="hover:bg-neutral-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <span className="w-5 font-bold text-neutral-700 tabular-nums">
                          #{index + 1}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy || index === 0}
                          onClick={() => handleReorder(device.id, 'UP')}
                          aria-label={`Move ${device.title} up`}
                          className="rounded border border-neutral-200 p-1 text-neutral-600 hover:bg-neutral-100 disabled:opacity-35"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || index === devices.length - 1}
                          onClick={() => handleReorder(device.id, 'DOWN')}
                          aria-label={`Move ${device.title} down`}
                          className="rounded border border-neutral-200 p-1 text-neutral-600 hover:bg-neutral-100 disabled:opacity-35"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-md border border-neutral-200 bg-neutral-100">
                          {device.images[0] ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={device.images[0]}
                              alt={device.title}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-neutral-950">
                            {device.title}
                          </p>
                          <p className="truncate max-w-[260px] text-[11px] text-neutral-500">
                            {device.images[0] || 'No image assigned'}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <span className="inline-block rounded bg-[#FFCC00]/35 px-2 py-0.5 text-[10px] font-bold text-[#001026]">
                        {device.networkGeneration ?? '5G'}
                      </span>
                      <span className="ml-1.5 text-[11px] text-neutral-600">
                        {device.connectivityCategory ?? 'ROUTER_ODU'}
                      </span>
                    </td>

                    <td className="px-4 py-3 tabular-nums">
                      {isQuote ? (
                        <span className="inline-block rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                          WhatsApp Quote
                        </span>
                      ) : (
                        <span className="font-bold text-neutral-950">
                          {formatKoboToNaira(priceKobo)}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleStock(device)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition ${
                          stock > 0
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        {stock > 0 ? `In Stock (${stock})` : 'Out of Stock'}
                      </button>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(device)}
                          className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-50"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeviceToDelete(device)}
                          className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <form
          onSubmit={handleSaveFibreX}
          className="space-y-6 rounded-lg border border-neutral-200 bg-white p-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Section Eyebrow
              </label>
              <input
                type="text"
                value={fibreX.eyebrow}
                onChange={(e) =>
                  setFibreX((prev) => ({ ...prev, eyebrow: e.target.value }))
                }
                required
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700">
                Section Headline
              </label>
              <input
                type="text"
                value={fibreX.headline}
                onChange={(e) =>
                  setFibreX((prev) => ({ ...prev, headline: e.target.value }))
                }
                required
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700">
                Section Description
              </label>
              <textarea
                rows={2}
                value={fibreX.description}
                onChange={(e) =>
                  setFibreX((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                required
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-4 border-t border-neutral-200 pt-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-700">
              Monthly FibreX Plans ({fibreX.plans.length})
            </h2>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {fibreX.plans.map((plan, idx) => (
                <div
                  key={plan.id}
                  className="space-y-2.5 rounded-md border border-neutral-200 bg-neutral-50 p-4 text-xs"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={plan.name}
                      onChange={(e) =>
                        setFibreX((prev) => ({
                          ...prev,
                          plans: prev.plans.map((p, i) =>
                            i === idx ? { ...p, name: e.target.value } : p
                          ),
                        }))
                      }
                      placeholder="Plan Name"
                      className="rounded border border-neutral-300 bg-white px-2.5 py-1.5 font-semibold"
                    />
                    <input
                      type="text"
                      value={plan.speed}
                      onChange={(e) =>
                        setFibreX((prev) => ({
                          ...prev,
                          plans: prev.plans.map((p, i) =>
                            i === idx ? { ...p, speed: e.target.value } : p
                          ),
                        }))
                      }
                      placeholder="100 Mbps"
                      className="rounded border border-neutral-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <input
                    type="number"
                    min={1000}
                    value={plan.priceNaira}
                    onChange={(e) =>
                      setFibreX((prev) => ({
                        ...prev,
                        plans: prev.plans.map((p, i) =>
                          i === idx
                            ? { ...p, priceNaira: Number(e.target.value) || 0 }
                            : p
                        ),
                      }))
                    }
                    placeholder="Monthly NGN Price"
                    className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5"
                  />
                  <textarea
                    rows={2}
                    value={plan.description}
                    onChange={(e) =>
                      setFibreX((prev) => ({
                        ...prev,
                        plans: prev.plans.map((p, i) =>
                          i === idx ? { ...p, description: e.target.value } : p
                        ),
                      }))
                    }
                    className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5"
                  />
                  <textarea
                    rows={3}
                    value={plan.features.join('\n')}
                    onChange={(e) =>
                      setFibreX((prev) => ({
                        ...prev,
                        plans: prev.plans.map((p, i) =>
                          i === idx
                            ? {
                                ...p,
                                features: e.target.value
                                  .split('\n')
                                  .map((line) => line.trim())
                                  .filter(Boolean),
                              }
                            : p
                        ),
                      }))
                    }
                    placeholder="One feature per line"
                    className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSavingFibreX}
              className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {isSavingFibreX ? 'Saving FibreX...' : 'Save FibreX Section'}
            </button>
          </div>
        </form>
      )}

      {isModalOpen ? (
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
                onClick={() => setIsModalOpen(false)}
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
                    setFormState((prev) => ({
                      ...prev,
                      subtitle: e.target.value,
                    }))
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
                  className="sm:col-span-2 font-semibold text-red-700"
                >
                  {formError}
                </p>
              ) : null}

              <div className="sm:col-span-2 flex justify-end gap-2 border-t border-neutral-200 pt-4">
                <button
                  type="button"
                  onClick={closeDeviceModal}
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
      ) : null}

      {deviceToDelete ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-lg border border-neutral-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-neutral-950">
              Delete &ldquo;{deviceToDelete.title}&rdquo;?
            </h3>
            <p className="text-xs text-neutral-600">
              This removes the device from Lifestyle Connectivity immediately.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeviceToDelete(null)}
                className="rounded border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Delete Device
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
