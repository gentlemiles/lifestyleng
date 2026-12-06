'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import type { ConnectivityFibreXConfig } from '@/types';
import { upsertConnectivityFibreXCmsAction } from '@/server/actions/cms';
import type { AdminFeedback } from '@/components/admin/admin-cms-shared';

export interface MtnFibrexEditorProps {
  fibreX: ConnectivityFibreXConfig;
  onChange: React.Dispatch<React.SetStateAction<ConnectivityFibreXConfig>>;
  onNotify: (feedback: AdminFeedback) => void;
  onSynced: () => void;
}

export function MtnFibrexEditor({
  fibreX,
  onChange,
  onNotify,
  onSynced,
}: MtnFibrexEditorProps) {
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await upsertConnectivityFibreXCmsAction(fibreX);
      if (res.error) {
        onNotify({ type: 'error', message: res.error.message });
        return;
      }
      onChange(res.data);
      onNotify({
        type: 'success',
        message: 'Saved FibreX copy and monthly plans.',
      });
      onSynced();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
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
              onChange((prev) => ({ ...prev, eyebrow: e.target.value }))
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
              onChange((prev) => ({ ...prev, headline: e.target.value }))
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
              onChange((prev) => ({ ...prev, description: e.target.value }))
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
                    onChange((prev) => ({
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
                    onChange((prev) => ({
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
                  onChange((prev) => ({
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
                  onChange((prev) => ({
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
                  onChange((prev) => ({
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
          disabled={isSaving}
          className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" />
          {isSaving ? 'Saving FibreX...' : 'Save FibreX Section'}
        </button>
      </div>
    </form>
  );
}
