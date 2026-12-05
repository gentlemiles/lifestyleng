import type { Metadata } from 'next';
import { ConnectivityPageView } from '@/components/divisions/mtn/connectivity-page-view';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Lifestyle Connectivity — MTN 5G Routers, Pocket MiFis & Devices',
  description:
    'Shop official MTN 5G Broadband Routers, 5G & 4G Pocket MiFis, 5G Outdoor ODUs (ZLT X17U), and MTN smartphones in Abuja, plus MTN FibreX installation support.',
  alternates: {
    canonical: '/connectivity',
  },
};

export default async function ConnectivityHubPage() {
  return <ConnectivityPageView configPath="/connectivity" />;
}
