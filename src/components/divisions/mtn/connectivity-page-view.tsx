import type { Metadata } from 'next';
import {
  getConnectivityFibreXConfig,
  getMtnDeviceBySlug,
  getMtnHardwareCatalog,
  getStorefrontPageConfig,
} from '@/server/queries/catalog';
import { formatKoboToNaira } from '@/lib/money';
import { buildEntityMetadata } from '@/lib/seo-metadata';
import {
  getConnectivityDevicePath,
  getFibreXPlanPath,
} from '@/lib/share-url';
import { ConnectivityHubClient } from '@/components/divisions/mtn/connectivity-hub-client';
import {
  FibrexCoverageCard,
  MtnB2bDistributionForm,
} from '@/components/divisions/mtn/fibrex-coverage-card';
import { CmsCustomSections } from '@/components/layout/cms-custom-sections';
import { ShareButton } from '@/components/shared/share-button';

export interface ConnectivitySearchParams {
  item?: string;
  device?: string;
  sku?: string;
  plan?: string;
}

export async function buildConnectivityHubMetadata(params: {
  searchParams?: Promise<ConnectivitySearchParams>;
  canonicalPath: '/connectivity' | '/mtn-services/fibrex';
}): Promise<Metadata> {
  const sp = params.searchParams ? await params.searchParams : {};
  const itemSlug = (sp.item ?? sp.device ?? sp.sku ?? '').trim();

  if (itemSlug) {
    const device = await getMtnDeviceBySlug(itemSlug);
    if (device) {
      const priceKobo = device.variants[0]?.priceKobo ?? device.basePriceKobo;
      const isQuote = device.pricingMode === 'WHATSAPP_QUOTE' || priceKobo <= 0;
      const priceText = isQuote ? 'Request Quote' : formatKoboToNaira(priceKobo);
      return buildEntityMetadata({
        title: `${device.title} — ${priceText}`,
        description: `${priceText} — ${device.subtitle || device.description.slice(0, 150)}`,
        canonicalPath: getConnectivityDevicePath(device.slug),
        imageUrl: device.images[0],
        imageAlt: device.title,
        imageWidth: 1080,
        imageHeight: 1080,
      });
    }
  }

  const planSlug = (sp.plan ?? '').trim();
  if (planSlug) {
    const fibreX = await getConnectivityFibreXConfig();
    const matchedPlan = fibreX.plans.find(
      (p) => p.id.toLowerCase() === planSlug.toLowerCase()
    );
    if (matchedPlan) {
      const priceText = `₦${Math.round(matchedPlan.priceNaira).toLocaleString('en-NG')}/mo`;
      return buildEntityMetadata({
        title: `MTN ${matchedPlan.name} (${matchedPlan.speed}) — ${priceText}`,
        description: `${priceText} unlimited fiber plan in Abuja: ${matchedPlan.description}`,
        canonicalPath: getFibreXPlanPath(matchedPlan.id),
        imageUrl: '/images/connectivity/mtn-5g-router-studio-01.webp',
        imageAlt: `MTN ${matchedPlan.name}`,
        imageWidth: 1080,
        imageHeight: 1080,
      });
    }
  }

  return buildEntityMetadata({
    title: 'Lifestyle Connectivity — MTN 5G Routers, Pocket MiFis & FibreX',
    description:
      'Shop official MTN 5G Broadband Routers, 5G & 4G Pocket MiFis, 5G Outdoor ODUs (ZLT X17U), and MTN smartphones in Abuja, plus MTN FibreX installation support.',
    canonicalPath: params.canonicalPath,
    imageUrl: '/images/connectivity/mtn-5g-router-studio-01.webp',
    imageAlt: 'Lifestyle Connectivity — MTN 5G Routers & Pocket MiFis',
    imageWidth: 1080,
    imageHeight: 1080,
  });
}

export async function ConnectivityPageView({
  configPath = '/connectivity',
  initialItemSlug,
  initialPlanSlug,
}: {
  configPath?: '/connectivity' | '/mtn-services/fibrex';
  initialItemSlug?: string;
  initialPlanSlug?: string;
}) {
  const [mtnDevices, fibreXConfig, pageConfig] = await Promise.all([
    getMtnHardwareCatalog(),
    getConnectivityFibreXConfig(),
    getStorefrontPageConfig(configPath),
  ]);

  return (
    <div className="mx-auto max-w-[1200px] space-y-16 px-4 py-8 sm:px-6 sm:py-12">
      <ConnectivityHubClient
        devices={mtnDevices}
        heroEyebrow={pageConfig.heroEyebrow}
        heroHeadline={pageConfig.heroHeadline}
        heroDescription={pageConfig.heroDescription}
        initialItemSlug={initialItemSlug}
      />

      <CmsCustomSections sections={pageConfig.customSections} />

      <section
        id="fibrex-section"
        aria-labelledby="fibrex-section-heading"
        className="space-y-8 border-t border-black/[0.08] pt-12"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-3xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#745B00]">
              {fibreXConfig.eyebrow}
            </p>
            <h2
              id="fibrex-section-heading"
              className="font-display text-2xl font-bold tracking-tight text-[#1B1B1D] sm:text-3xl"
            >
              {fibreXConfig.headline}
            </h2>
            <p className="text-sm leading-relaxed text-[#44474E]">
              {fibreXConfig.description}
            </p>
          </div>

          <ShareButton
            title={fibreXConfig.headline}
            path="/mtn-services/fibrex#fibrex-section"
            summary={fibreXConfig.description}
            variant="button"
            size="sm"
            tone="solid"
            className="self-start sm:self-auto"
          />
        </div>

        <FibrexCoverageCard
          fibreXConfig={fibreXConfig}
          initialPlanSlug={initialPlanSlug}
        />
      </section>

      <section aria-labelledby="mtn-b2b-heading">
        <MtnB2bDistributionForm />
      </section>
    </div>
  );
}
