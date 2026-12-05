'use client';

import { Sparkles } from 'lucide-react';

export function MediaSpecsPanel() {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-700">
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#006A6A]" />
      <p>
        <strong className="font-semibold text-neutral-900">Photo tip:</strong>{' '}
        Upload clear, watermark-free photos. Images are automatically resized
        and optimized when you click <strong>Save</strong>.
      </p>
    </div>
  );
}
