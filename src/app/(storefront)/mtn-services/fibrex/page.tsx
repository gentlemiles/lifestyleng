import type { Metadata } from 'next';
import {
  ConnectivityPageView,
  buildConnectivityHubMetadata,
} from '@/components/divisions/mtn/connectivity-page-view';

export const revalidate = 120;

export async function generateMetadata(): Promise<Metadata> {
  return buildConnectivityHubMetadata({
    canonicalPath: '/mtn-services/fibrex',
  });
}

export default async function MtnFibrexHubPage() {
  return <ConnectivityPageView configPath="/mtn-services/fibrex" />;
}
