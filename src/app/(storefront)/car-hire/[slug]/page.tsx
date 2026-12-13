import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Briefcase, MessageCircle, ShieldCheck, Users } from 'lucide-react';
import {
  getFleetVehicleBySlug,
  getFleetVehiclesCatalog,
  getStayCarBundleOffer,
} from '@/server/queries/catalog';
import { formatKoboToNaira } from '@/lib/money';
import {
  formatInterstateRateLabel,
  getVehicleAirportDropoffKobo,
  getVehicleAirportPickupKobo,
} from '@/lib/car-hire-pricing';
import { buildEntityMetadata } from '@/lib/seo-metadata';
import {
  buildCanonicalUrl,
  getFleetVehiclePath,
} from '@/lib/share-url';
import { buildWhatsAppUrl } from '@/lib/whatsapp';
import { CarHireConsole } from '@/components/divisions/logistics/car-hire-console';
import { ShareButton } from '@/components/shared/share-button';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const vehicle = await getFleetVehicleBySlug(slug);

  if (!vehicle) {
    return buildEntityMetadata({
      title: 'Vehicle Not Found — Lifestyle Logistics',
      description:
        'Explore chauffeur-driven sedans, Prado SUVs, and executive vans in Abuja through Lifestyle Logistics.',
      canonicalPath: '/car-hire',
    });
  }

  const dailyRate = formatKoboToNaira(vehicle.dailyIntraCityRateKobo);
  const airportPickupRate = formatKoboToNaira(
    getVehicleAirportPickupKobo(vehicle)
  );
  const airportDropoffRate = formatKoboToNaira(
    getVehicleAirportDropoffKobo(vehicle)
  );

  return buildEntityMetadata({
    title: `${vehicle.name} — ${dailyRate}/day`,
    description: `${dailyRate} Full-Day Service • ${airportPickupRate} Airport Pickup • ${airportDropoffRate} Airport Drop-off • ${formatInterstateRateLabel(vehicle)} Interstate.`,
    canonicalPath: getFleetVehiclePath(vehicle.slug),
    imageUrl: vehicle.imageUrl,
    imageAlt: vehicle.name,
    imageWidth: 1600,
    imageHeight: 1067,
  });
}

export default async function FleetVehicleDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    pickupDate?: string;
    returnDate?: string;
    from?: string;
    bundle?: string;
  }>;
}) {
  const [{ slug }, sp, allVehicles, bundleOffer] = await Promise.all([
    params,
    searchParams,
    getFleetVehiclesCatalog(),
    getStayCarBundleOffer(),
  ]);
  const vehicle = await getFleetVehicleBySlug(slug);
  const isStayBundle = sp.bundle === '1' || sp.from === 'stays';

  if (!vehicle) {
    notFound();
  }

  const canonicalPath = getFleetVehiclePath(vehicle.slug);
  const canonicalUrl = buildCanonicalUrl(canonicalPath);
  const dailyRate = formatKoboToNaira(vehicle.dailyIntraCityRateKobo);
  const airportPickupRate = formatKoboToNaira(
    getVehicleAirportPickupKobo(vehicle)
  );
  const airportDropoffRate = formatKoboToNaira(
    getVehicleAirportDropoffKobo(vehicle)
  );
  const interstateLabel = formatInterstateRateLabel(vehicle);
  const otherVehicles = allVehicles.filter((v) => v.slug !== vehicle.slug);

  const whatsappBookUrl = buildWhatsAppUrl(
    `Hello Lifestyle Logistics,\n\nI would like to book:\n• Vehicle: ${vehicle.name}\n• Full-Day Service: ${dailyRate}\n• Airport Pickup (ABV): ${airportPickupRate}\n• Airport Drop-off (ABV): ${airportDropoffRate}\n• Interstate: ${interstateLabel}\n• Link: ${canonicalUrl}`
  );

  return (
    <div className="mx-auto max-w-[1200px] space-y-12 px-4 py-8 sm:px-6 sm:py-12">
      <nav aria-label="Breadcrumb" className="text-xs text-[#6E6E73]">
        <Link href="/car-hire" className="hover:text-[#1B1B1D]">
          ← Back to Lifestyle Logistics Fleet
        </Link>
      </nav>

      <section className="grid grid-cols-1 gap-8 rounded-[28px] border border-black/[0.06] bg-white p-6 sm:p-8 lg:grid-cols-12">
        <div className="aspect-[16/10] overflow-hidden rounded-2xl bg-[#F5F5F7] lg:col-span-7">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={vehicle.imageUrl}
            alt={vehicle.name}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex flex-col justify-between space-y-6 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-[#006A6A]">
                Chauffeur Included • Abuja &amp; 36 States
              </span>
              <ShareButton
                title={vehicle.name}
                path={canonicalPath}
                priceLabel={`${dailyRate}/day`}
                variant="button"
                size="sm"
                tone="solid"
              />
            </div>

            <h1 className="font-display text-2xl font-bold text-[#1B1B1D] sm:text-3xl">
              {vehicle.name}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#44474E]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1B1B1D]">
                <Users className="h-4 w-4 text-[#006A6A]" />
                Up to {vehicle.passengerCapacity} Passengers
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1B1B1D]">
                <Briefcase className="h-4 w-4 text-[#006A6A]" />
                {vehicle.luggageCapacity} Luggage Bags
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#FAFAFC] p-4 text-xs">
              <div>
                <span className="block text-[11px] text-[#74777F]">
                  Airport Pickup (ABV)
                </span>
                <span className="font-display text-lg font-bold text-[#1B1B1D] tabular-nums">
                  {airportPickupRate}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#74777F]">
                  Airport Drop-off (ABV)
                </span>
                <span className="font-display text-lg font-bold text-[#1B1B1D] tabular-nums">
                  {airportDropoffRate}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#74777F]">
                  Full-Day Service
                </span>
                <span className="font-display text-lg font-bold text-[#1B1B1D] tabular-nums">
                  {dailyRate}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#74777F]">
                  Interstate Travel
                </span>
                <span className="font-display text-sm font-bold text-[#006A6A]">
                  {interstateLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <a
              href="#book-this-vehicle"
              className="flex w-full items-center justify-center rounded-full bg-[#001026] py-3.5 text-xs font-semibold text-white transition hover:bg-[#0B2545]"
            >
              Book This Vehicle Online
            </a>
            <a
              href={whatsappBookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#ECFDF5] py-3.5 text-xs font-semibold text-[#047857] transition hover:bg-[#D1FAE5]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Book Immediately via WhatsApp</span>
            </a>
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#6E6E73]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#006A6A]" />
              2-hour advance notice recommended for vehicle staging.
            </p>
          </div>
        </div>
      </section>

      <section id="book-this-vehicle" className="scroll-mt-24">
        <CarHireConsole
          vehicles={allVehicles}
          initialVehicleId={vehicle.id}
          initialPickupDate={sp.pickupDate}
          initialReturnDate={sp.returnDate}
          isStayBundle={isStayBundle}
          bundleOffer={bundleOffer}
          hideVehicleGrid
        />
      </section>

      {otherVehicles.length > 0 ? (
        <section className="space-y-5 border-t border-black/[0.08] pt-10">
          <h2 className="font-display text-2xl font-bold text-[#1B1B1D]">
            More Fleet Vehicles
          </h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {otherVehicles.map((item) => {
              const itemPath = getFleetVehiclePath(item.slug);
              const itemDaily = formatKoboToNaira(item.dailyIntraCityRateKobo);
              return (
                <div
                  key={item.id}
                  className="relative flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-4"
                >
                  <div className="absolute right-6 top-6 z-10">
                    <ShareButton
                      title={item.name}
                      path={itemPath}
                      priceLabel={`${itemDaily}/day`}
                      variant="icon"
                      tone="glass"
                    />
                  </div>
                  <Link href={itemPath} className="space-y-3">
                    <div className="aspect-[16/10] overflow-hidden rounded-xl bg-[#F5F5F7]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-[#1B1B1D]">
                        {item.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#44474E]">
                        {item.passengerCapacity} seats • {item.luggageCapacity}{' '}
                        bags •{' '}
                        <strong className="text-[#1B1B1D] tabular-nums">
                          {itemDaily}/day
                        </strong>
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
