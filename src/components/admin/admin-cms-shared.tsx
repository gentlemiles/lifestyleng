'use client';

import { X } from 'lucide-react';

export interface AdminFeedback {
  type: 'success' | 'error';
  message: string;
}

export function notifyStorefrontSync(): void {
  try {
    const now = Date.now();
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('lifestyleng_cms_sync');
      channel.postMessage({ type: 'CMS_UPDATED', timestamp: now });
      channel.close();
    }
    window.localStorage.setItem('lifestyleng_cms_sync_ts', String(now));
  } catch {
    // Ignore storage quota or BroadcastChannel errors in restricted browsers.
  }
}

export function AdminFeedbackBanner({
  feedback,
  onDismiss,
}: {
  feedback: AdminFeedback | null;
  onDismiss: () => void;
}) {
  if (!feedback) return null;

  return (
    <div
      role="status"
      className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium ${
        feedback.type === 'success'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
          : 'border-red-200 bg-red-50 text-red-800'
      }`}
    >
      <span>{feedback.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className="shrink-0 opacity-60 hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function AdminConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel = 'Delete',
  pendingLabel = 'Deleting...',
  isPending = false,
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  pendingLabel?: string;
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!isOpen) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-md space-y-4 rounded-xl border border-neutral-200 bg-white p-6 shadow-2xl">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-neutral-950">{title}</h3>
          <div className="text-xs leading-relaxed text-neutral-600">
            {description}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={isPending}
            onClick={onCancel}
            className="rounded-md border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className="rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {isPending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
