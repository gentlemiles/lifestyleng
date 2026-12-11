'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Car, Check, Sparkles } from 'lucide-react';
import type {
  StayCarBundleDiscountType,
  StayCarBundleOfferConfig,
} from '@/types';
import { calculateCarBundleEstimate } from '@/lib/stay-availability';
import { upsertStayCarBundleCmsAction } from '@/server/actions/bookings-admin';
import {
  notifyStorefrontSync,
  type AdminFeedback,
} from '@/components/admin/admin-cms-shared';

interface StayBundleSettingsCardProps {
  initialOffer: StayCarBundleOfferConfig;
  onSaved: (next: StayCarBundleOfferConfig) => void;
  onFeedback: (fb: AdminFeedback) => void;
}

export function StayBundleSettingsCard({
  initialOffer,
  onSaved,
  onFeedback,
}: StayBundleSettingsCardProps) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialOffer.enabled);
  const [badgeLabel, setBadgeLabel] = useState(initialOffer.badgeLabel);
  const [headline, setHeadline] = useState(initialOffer.headline);
  const [subtext, setSubtext] = useState(initialOffer.subtext);
  const [discountType, setDiscountType] = useState<StayCarBundleDiscountType>(
    initialOffer.discountType
  );
  const [discountValue, setDiscountValue] = useState(
    String(initialOffer.discountValue)
  );
  const [isSaving, setIsSaving] = useState(false);

  const previewEstimate = calculateCarBundleEstimate({
    baseTotalKobo: 4500000,
    bundle: {
      enabled,
      badgeLabel: badgeLabel.trim() || 'Bundle & Save',
      headline,
      subtext,
      discountType,
      discountValue: Number(discountValue) || 0,
    },
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await upsertStayCarBundleCmsAction({
        enabled,
        badgeLabel,
        headline,
        subtext,
        discountType,
        discountValue:
          discountType === 'label_only' ? 0 : Math.max(0, Number(discountValue) || 0),
      });
      if (res.error) {
        onFeedback({ type: 'error', message: res.error.message });
        return;
      }
      onSaved(res.data);
      onFeedback({
        type: 'success',
        message: 'Saved Stay + Car Bundle offer. Live on /stays and /car-hire.',
      });
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
        <div className="flex items-center gap-2">
          <Car className="h-4 w-4 text-[#006A6A]" />
          <div>
            <h2 className="text-sm font-bold text-neutral-950">
              Stay + Car Bundle Offer Badge
            </h2>
            <p className="text-xs text-neutral-500">
              Controls the cross-booking offer card and savings badge on /stays,
              /stays/[slug], and /car-hire bundle referrals.
            </p>
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-neutral-800">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 accent-neutral-950"
          />
          Offer Active
        </label>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2"
      >
        <label className="block">
          <span className="font-semibold text-neutral-700">Badge Label</span>
          <input
            type="text"
            value={badgeLabel}
            onChange={(e) => setBadgeLabel(e.target.value)}
            required
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
          />
        </label>

        <label className="block">
          <span className="font-semibold text-neutral-700">Section Headline</span>
          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            required
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
          />
        </label>

        <label className="block md:col-span-2">
          <span className="font-semibold text-neutral-700">Offer Subtext</span>
          <input
            type="text"
            value={subtext}
            onChange={(e) => setSubtext(e.target.value)}
            required
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
          />
        </label>

        <label className="block">
          <span className="font-semibold text-neutral-700">Discount Mode</span>
          <select
            value={discountType}
            onChange={(e) =>
              setDiscountType(e.target.value as StayCarBundleDiscountType)
            }
            className="mt-1 w-full rounded border border-neutral-300 bg-white px-3 py-2"
          >
            <option value="label_only">Badge Label Only (No Numeric Preview)</option>
            <option value="percentage">Percentage Discount (%)</option>
            <option value="fixed_ngn">Fixed Discount (₦ Naira)</option>
          </select>
        </label>

        <label className="block">
          <span className="font-semibold text-neutral-700">
            {discountType === 'percentage'
              ? 'Discount Percent (%)'
              : discountType === 'fixed_ngn'
                ? 'Discount Amount (₦)'
                : 'Discount Value (Not Used)'}
          </span>
          <input
            type="number"
            min="0"
            max={discountType === 'percentage' ? 80 : 500000}
            disabled={discountType === 'label_only'}
            value={discountType === 'label_only' ? '0' : discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 disabled:bg-neutral-100"
          />
        </label>

        <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-neutral-500">Live Preview:</span>
            {enabled ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-semibold text-[#047857]">
                <Sparkles className="h-3 w-3" />
                {previewEstimate.badgeText}
              </span>
            ) : (
              <span className="text-neutral-400">Badge hidden on storefront</span>
            )}
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {isSaving ? 'Saving...' : 'Save Bundle Offer'}
          </button>
        </div>
      </form>
    </section>
  );
}
