import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  getMtnDeviceBySlug,
  getMtnHardwareCatalog,
} from '@/server/queries/catalog';
import { formatKoboToNaira } from '@/lib/money';
import { buildEntityMetadata } from '@/lib/seo-metadata';
import { getConnectivityDevicePath } from '@/lib/share-url';
import { ConnectivityDetailClient } from '@/components/divisions/mtn/connectivity-detail-client';
import { ShareButton } from '@/components/shared/share-button';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const device = await getMtnDeviceBySlug(slug);

  if (!device) {
    return buildEntityMetadata({
      title: 'Device Not Found — Lifestyle Connectivity',
      description:
        'Explore official MTN 5G Routers, Pocket MiFis, Outdoor ODUs, and Smartphones at Lifestyle Connectivity.',
      canonicalPath: '/connectivity',
    });
  }

  const priceKobo = device.variants[0]?.priceKobo ?? device.basePriceKobo;
  const isQuote = device.pricingMode === 'WHATSAPP_QUOTE' || priceKobo <= 0;
  const priceText = isQuote ? 'Request Quote' : formatKoboToNaira(priceKobo);

  return buildEntityMetadata({
    title: `${device.title} — ${priceText}`,
    description: `${priceText} — ${device.subtitle || device.description.slice(0, 150)} Order online or pick up free in Wuye, Abuja.`,
    canonicalPath: getConnectivityDevicePath(device.slug),
    imageUrl: device.images[0],
    imageAlt: device.title,
    imageWidth: 1080,
    imageHeight: 1080,
  });
}

export default async function ConnectivityDeviceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [device, allDevices] = await Promise.all([
    getMtnDeviceBySlug(slug),
    getMtnHardwareCatalog(),
  ]);

  if (!device) {
    notFound();
  }

  const related = allDevices.filter((d) => d.slug !== device.slug).slice(0, 4);

  return (
    <div className="mx-auto max-w-[1200px] space-y-14 px-4 py-8 sm:px-6 sm:py-12">
      <nav aria-label="Breadcrumb" className="text-xs text-[#6E6E73]">
        <Link href="/connectivity" className="hover:text-[#1B1B1D]">
          ← Back to Lifestyle Connectivity
        </Link>
      </nav>

      <ConnectivityDetailClient device={device} />

      {related.length > 0 ? (
        <section className="space-y-5 border-t border-black/[0.08] pt-10">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#1B1B1D]">
                More Official MTN Devices
              </h2>
              <p className="mt-0.5 text-xs text-[#44474E]">
                In stock in Abuja with nationwide delivery and free Wuye pickup.
              </p>
            </div>
            <Link
              href="/connectivity"
              className="text-xs font-semibold text-[#006A6A] hover:underline"
            >
              View All ({allDevices.length}) →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => {
              const itemPriceKobo =
                item.variants[0]?.priceKobo ?? item.basePriceKobo;
              const itemQuote =
                item.pricingMode === 'WHATSAPP_QUOTE' || itemPriceKobo <= 0;
              const itemPriceLabel = itemQuote
                ? 'Request Quote'
                : formatKoboToNaira(itemPriceKobo);
              const itemPath = getConnectivityDevicePath(item.slug);

              return (
                <div
                  key={item.id}
                  className="group relative flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-4 transition hover:shadow-md"
                >
                  <div className="absolute right-6 top-6 z-10">
                    <ShareButton
                      title={item.title}
                      path={itemPath}
                      priceLabel={itemPriceLabel}
                      variant="icon"
                      tone="glass"
                    />
                  </div>
                  <Link href={itemPath} className="space-y-3">
                    <div className="aspect-square overflow-hidden rounded-xl bg-[#F5F5F7]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={
                          item.images[0] ||
                          '/images/connectivity/mtn-5g-router-studio-01.webp'
                        }
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div>
                      <h3 className="line-clamp-2 font-display text-sm font-bold text-[#1B1B1D] group-hover:text-[#0B2545]">
                        {item.title}
                      </h3>
                      <p className="mt-1 font-display text-base font-bold text-[#1B1B1D] tabular-nums">
                        {itemPriceLabel}
                      </p>
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
