'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, FileImage } from 'lucide-react';

const MEDIA_SPEC_ROWS = [
  {
    vertical: 'Connectivity (MTN Devices)',
    folder: 'public/images/connectivity/',
    dimensions: '1080 × 1080 px (1:1)',
    maxSize: 'Under 120 KB',
    naming: 'mtn-5g-router-studio-01.webp',
  },
  {
    vertical: 'Lifestyle Collections (Products)',
    folder: 'public/images/products/',
    dimensions: '1080 × 1080 or 1000 × 1250 px',
    maxSize: 'Under 120 KB',
    naming: 'classic-leather-loafers-01.webp',
  },
  {
    vertical: 'Lifestyle Home (Apartments & Rooms)',
    folder: 'public/images/stays/<slug>/',
    dimensions: '1600 × 1067 px (3:2)',
    maxSize: 'Under 180 KB',
    naming: 'deluxe-room-1.webp',
  },
  {
    vertical: 'Lifestyle Logistics (Car Hire Fleet)',
    folder: 'public/images/fleet/',
    dimensions: '1600 × 1067 px (3:2)',
    maxSize: 'Under 180 KB',
    naming: 'toyota-prado-vx-01.webp',
  },
  {
    vertical: 'Hero & Page Banners',
    folder: 'public/images/pages/',
    dimensions: '1920 × 1080 px (16:9)',
    maxSize: 'Under 220 KB',
    naming: 'homepage-banner-01.webp',
  },
] as const;

export function MediaSpecsPanel() {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-lg border border-neutral-200 bg-white">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-neutral-900 hover:bg-neutral-50"
      >
        <span className="inline-flex items-center gap-2">
          <FileImage className="h-4 w-4 text-[#006A6A]" />
          <span>Image Prep &amp; WebP Specs (Git + Hostinger Media Rules)</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-500">
          {expanded ? 'Hide' : 'Show Specs'}
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {expanded ? (
        <div className="space-y-3 border-t border-neutral-200 px-4 py-4 text-xs text-neutral-600">
          <p>
            Commit compressed <strong>WebP</strong> files (78–82% quality via{' '}
            <strong>Squoosh.app</strong>, <strong>Birme.net</strong>, or{' '}
            <strong>XnConvert</strong>) into the target folder below, push to{' '}
            <code>main</code>, then pick them via{' '}
            <strong>Browse public/images/</strong>. Strip EXIF/GPS metadata,
            crop out Google Lens/screenshot icons, and never commit watermarked
            photos (e.g., Jiji).
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-700">
                <tr>
                  <th className="px-2.5 py-2 font-semibold">Vertical</th>
                  <th className="px-2.5 py-2 font-semibold">Target Folder</th>
                  <th className="px-2.5 py-2 font-semibold">Dimensions</th>
                  <th className="px-2.5 py-2 font-semibold">Target Size</th>
                  <th className="px-2.5 py-2 font-semibold">Example Name</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {MEDIA_SPEC_ROWS.map((row) => (
                  <tr key={row.vertical}>
                    <td className="px-2.5 py-2 font-semibold text-neutral-900">
                      {row.vertical}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[11px]">
                      {row.folder}
                    </td>
                    <td className="px-2.5 py-2">{row.dimensions}</td>
                    <td className="px-2.5 py-2 font-medium text-[#006A6A]">
                      {row.maxSize}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[11px] text-neutral-500">
                      {row.naming}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-neutral-500">
            Before committing new images, run{' '}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-800">
              pnpm media:check
            </code>{' '}
            locally. Full guide: <code>docs/MEDIA_GUIDELINES.md</code>.
          </p>
        </div>
      ) : null}
    </div>
  );
}
