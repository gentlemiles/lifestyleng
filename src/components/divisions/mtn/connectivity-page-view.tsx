import {
  getConnectivityFibreXConfig,
  getMtnHardwareCatalog,
  getStorefrontPageConfig,
} from '@/server/queries/catalog';
import { ConnectivityHubClient } from '@/components/divisions/mtn/connectivity-hub-client';
import {
  FibrexCoverageCard,
  MtnB2bDistributionForm,
} from '@/components/divisions/mtn/fibrex-coverage-card';
import { CmsCustomSections } from '@/components/layout/cms-custom-sections';

export async function ConnectivityPageView({
  configPath = '/connectivity',
}: {
  configPath?: '/connectivity' | '/mtn-services/fibrex';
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
      />

      <CmsCustomSections sections={pageConfig.customSections} />

      <section
        id="fibrex-section"
        aria-labelledby="fibrex-section-heading"
        className="space-y-8 border-t border-black/[0.08] pt-12"
      >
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

        <FibrexCoverageCard fibreXConfig={fibreXConfig} />
      </section>

      <section aria-labelledby="mtn-b2b-heading">
        <MtnB2bDistributionForm />
      </section>
    </div>
  );
}
