import {
  getConnectivityFibreXConfig,
  getMtnHardwareCatalog,
} from '@/server/queries/catalog';
import { MtnCmsClient } from '@/components/admin/mtn-cms-client';

export const dynamic = 'force-dynamic';

export default async function AdminMtnPage() {
  const [devices, fibreXConfig] = await Promise.all([
    getMtnHardwareCatalog(),
    getConnectivityFibreXConfig(),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <MtnCmsClient initialDevices={devices} initialFibreX={fibreXConfig} />
    </div>
  );
}
