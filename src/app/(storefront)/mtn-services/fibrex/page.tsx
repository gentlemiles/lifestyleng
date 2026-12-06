import type { Metadata } from 'next';
import {
  ConnectivityPageView,
  buildConnectivityHubMetadata,
  type ConnectivitySearchParams,
} from '@/components/divisions/mtn/connectivity-page-view';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<ConnectivitySearchParams>;
}): Promise<Metadata> {
  return buildConnectivityHubMetadata({
    searchParams,
    canonicalPath: '/mtn-services/fibrex',
  });
}

export default async function MtnFibrexHubPage({
  searchParams,
}: {
  searchParams: Promise<ConnectivitySearchParams>;
}) {
  const sp = await searchParams;
  return (
    <ConnectivityPageView
      configPath="/mtn-services/fibrex"
      initialItemSlug={sp.item ?? sp.device ?? sp.sku}
      initialPlanSlug={sp.plan}
    />
  );
}
