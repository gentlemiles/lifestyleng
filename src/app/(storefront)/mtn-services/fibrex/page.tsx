import type { Metadata } from 'next';
import { ConnectivityPageView } from '@/components/divisions/mtn/connectivity-page-view';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Lifestyle Connectivity — MTN 5G Routers, Pocket MiFis & FibreX in Abuja',
  description:
    'Order official MTN 5G Broadband Routers, Pocket MiFis, 5G Outdoor ODUs, and smartphones in Abuja, or check MTN FibreX availability in your estate.',
  alternates: {
    canonical: '/connectivity',
  },
};

export default async function MtnFibrexHubPage() {
  return <ConnectivityPageView configPath="/mtn-services/fibrex" />;
}
