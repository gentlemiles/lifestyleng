'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ConnectivityFibreXConfig, ProductCatalogItem } from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import {
  deleteProductCmsAction,
  reorderConnectivityDeviceCmsAction,
  toggleConnectivityDeviceStockCmsAction,
} from '@/server/actions/cms';
import { MediaSpecsPanel } from './media-specs-panel';
import {
  AdminConfirmDialog,
  AdminFeedbackBanner,
  notifyStorefrontSync,
  type AdminFeedback,
} from './admin-cms-shared';
import { MtnDeviceModal } from './mtn-device-modal';
import { MtnFibrexEditor } from './mtn-fibrex-editor';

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

  const [editorState, setEditorState] = useState<{
    open: boolean;
    device: ProductCatalogItem | null;
  }>({ open: false, device: null });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deviceToDelete, setDeviceToDelete] =
    useState<ProductCatalogItem | null>(null);
  const [feedback, setFeedback] = useState<AdminFeedback | null>(null);

  function syncAndRefresh() {
    notifyStorefrontSync();
    router.refresh();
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
      syncAndRefresh();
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
      syncAndRefresh();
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
      syncAndRefresh();
    } finally {
      setBusyId(null);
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
            onClick={() => setEditorState({ open: true, device: null })}
            className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add MTN Device</span>
          </button>
        </div>
      </div>

      <MediaSpecsPanel />

      <AdminFeedbackBanner
        feedback={feedback}
        onDismiss={() => setFeedback(null)}
      />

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
                          onClick={() => void handleReorder(device.id, 'UP')}
                          aria-label={`Move ${device.title} up`}
                          className="rounded border border-neutral-200 p-1 text-neutral-600 hover:bg-neutral-100 disabled:opacity-35"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || index === devices.length - 1}
                          onClick={() => void handleReorder(device.id, 'DOWN')}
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
                          <p className="max-w-[260px] truncate text-[11px] text-neutral-500">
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
                        <span className="inline-block rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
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
                        onClick={() => void handleToggleStock(device)}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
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
                          onClick={() =>
                            setEditorState({ open: true, device })
                          }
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
        <MtnFibrexEditor
          fibreX={fibreX}
          onChange={setFibreX}
          onNotify={setFeedback}
          onSynced={syncAndRefresh}
        />
      )}

      {editorState.open ? (
        <MtnDeviceModal
          key={editorState.device?.id ?? 'new'}
          device={editorState.device}
          defaultOrder={devices.length + 1}
          onClose={() => setEditorState({ open: false, device: null })}
          onSaved={(saved, uploadedCount) => {
            setDevices((prev) => {
              const exists = prev.some((d) => d.id === saved.id);
              const next = exists
                ? prev.map((d) => (d.id === saved.id ? saved : d))
                : [...prev, saved];
              return next.sort(
                (a, b) => (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999)
              );
            });
            setEditorState({ open: false, device: null });
            setFeedback({
              type: 'success',
              message:
                uploadedCount > 0
                  ? 'Saved! Photos are live now (site refresh completes in ~45s).'
                  : `Saved "${saved.title}" and synced to /connectivity.`,
            });
            syncAndRefresh();
          }}
        />
      ) : null}

      <AdminConfirmDialog
        isOpen={Boolean(deviceToDelete)}
        title={`Delete "${deviceToDelete?.title ?? ''}"?`}
        description="This removes the device from Lifestyle Connectivity immediately."
        confirmLabel="Delete Device"
        isPending={busyId === deviceToDelete?.id}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeviceToDelete(null)}
      />
    </div>
  );
}
