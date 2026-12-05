import type { Metadata } from 'next';
import { ConnectivityPageView } from '@/components/divisions/mtn/connectivity-page-view';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Lifestyle Connectivity — MTN 5G Routers, Pocket MiFis & FibreX',
  description:
    'Shop MTN 5G Broadband Routers, Pocket MiFis, 5G Outdoor ODUs, and MTN smartphones in Abuja, plus FibreX home fiber coverage checks.',
  alternates: {
    canonical: '/connectivity',
  },
};

export default async function MtnServicesHubPage() {
  return <ConnectivityPageView configPath="/connectivity" />;
}
