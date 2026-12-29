import type { Metadata } from 'next';
import {
  ConnectivityPageView,
  buildConnectivityHubMetadata,
} from '@/components/divisions/mtn/connectivity-page-view';

export const revalidate = 120;

export async function generateMetadata(): Promise<Metadata> {
  return buildConnectivityHubMetadata({
    canonicalPath: '/connectivity',
  });
}

export default async function ConnectivityHubPage() {
  return <ConnectivityPageView configPath="/connectivity" />;
}
