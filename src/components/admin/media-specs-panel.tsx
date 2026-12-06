'use client';

import { Image as ImageIcon } from 'lucide-react';

export function MediaSpecsPanel() {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-700">
      <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#006A6A]" />
      <p>
        Upload clear, watermark-free photos. You can crop out borders or icons
        before saving—images are automatically optimized when you click{' '}
        <strong>Save</strong>.
      </p>
    </div>
  );
}
