import { useEffect, useState } from 'react';
import { ArrowLeft, Building2, Clock, MapPin, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  formatPkr,
  type AgencyDirectoryItem,
  type PropertyItem,
  type SessionUser,
} from '../types';
import { AgencyContactCard } from '../components/AgencyContactCard';
import { GoogleSatelliteMap, agencyToMapPoint } from '../components/GoogleSatelliteMap';
import type { PublicRoute } from '../components/SiteHeader';

interface AgencyDetailPageProps {
  agencyId: string;
  user: SessionUser | null;
  onNavigate: (route: PublicRoute) => void;
}

export function AgencyDetailPage({ agencyId, user, onNavigate }: AgencyDetailPageProps) {
  const [agency, setAgency] = useState<AgencyDirectoryItem | null>(null);
  const [listings, setListings] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    apiRequest<{ agency: AgencyDirectoryItem; listings: PropertyItem[] }>(
      `/api/public/agencies/${encodeURIComponent(agencyId)}`
    )
      .then((res) => {
        setAgency(res.agency);
        setListings(res.listings || []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Agency not found.');
      })
      .finally(() => setLoading(false));
  }, [agencyId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-5 py-14 space-y-6">
        <div className="h-44 animate-pulse rounded-2xl bg-blue-50 dark:bg-slate-800" />
        <div className="h-96 animate-pulse rounded-2xl bg-blue-50 dark:bg-slate-800" />
      </div>
    );
  }

  if (error || !agency) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Agency Not Found
        </h1>
        <p className="text-sm text-slate-500">{error}</p>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'agencies' })}
          className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Back to Agencies
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-8 space-y-8 eos-fade-up">
      <button
        type="button"
        onClick={() => onNavigate({ page: 'agencies' })}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Agency Directory
      </button>

      {/* Header Card */}
      <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-700 to-slate-900 p-7 text-white shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-xs">
              <Building2 className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-blue-200">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {agency.planTier} Partner
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{agency.agencyCode}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-amber-200">DEMO_DATA</span>
              </div>
              <h1 className="font-display text-3xl font-bold">{agency.brandName}</h1>
              <p className="text-sm text-blue-100/90">{agency.legalName}</p>
              <p className="inline-flex items-center gap-1.5 text-xs text-blue-100 pt-1">
                <MapPin className="w-3.5 h-3.5" />
                {agency.formattedAddress}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs bg-white/10 rounded-xl p-3.5 backdrop-blur-xs">
            <div>
              <p className="text-blue-200">License No</p>
              <p className="font-mono font-semibold">{agency.licenseNo}</p>
            </div>
            <div>
              <p className="text-blue-200">NTN (Masked)</p>
              <p className="font-mono font-semibold">{agency.ntnMasked}</p>
            </div>
            <div>
              <p className="text-blue-200">Commission</p>
              <p className="font-semibold">{agency.commissionPct}%</p>
            </div>
            <div>
              <p className="text-blue-200">Service Radius</p>
              <p className="font-semibold">{agency.serviceRadiusKm} km</p>
            </div>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-white/15 flex flex-wrap items-center gap-5 text-xs text-blue-100">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            {agency.officeHours || 'Mon–Sat · 9:00 AM – 7:00 PM PKT'}
          </span>
          <span>Region: {agency.province}</span>
          <span>Status: {agency.status}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-8">
          {/* Embedded 3D Satellite Map */}
          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Office Location (3D Satellite View)
            </h2>
            <GoogleSatelliteMap
              points={[agencyToMapPoint(agency)]}
              selectedId={agency.id}
              onSelect={() => {}}
              heightClass="h-[420px]"
            />
          </div>

          {/* Active Listings */}
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Properties Managed by {agency.brandName} ({listings.length})
            </h2>
            {listings.length === 0 ? (
              <div className="rounded-2xl border border-blue-100 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                No active listings currently indexed for this branch. Use the contact form to ask about off-market inventory.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {listings.map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => onNavigate({ page: 'property', id: prop.id })}
                    className="overflow-hidden rounded-2xl border border-blue-100 bg-white text-left shadow-xs eos-card-hover dark:border-slate-800 dark:bg-slate-900"
                  >
                    <img src={prop.imageUrl} alt={prop.title} className="h-44 w-full object-cover" />
                    <div className="p-4 space-y-1">
                      <p className="font-display text-base font-bold text-blue-700 dark:text-blue-400">
                        {prop.listingMode === 'RENT'
                          ? `${formatPkr(prop.monthlyRentPkr)}/mo`
                          : formatPkr(prop.pricePkr)}
                      </p>
                      <h3 className="font-display text-sm font-bold text-slate-900 line-clamp-1 dark:text-white">
                        {prop.title}
                      </h3>
                      <p className="text-xs text-slate-500 truncate">
                        {prop.colony}, {prop.city} · {prop.areaLabel}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-24">
            <AgencyContactCard
              agencyId={agency.id}
              agencyName={agency.brandName}
              phone={agency.phoneMasked}
              whatsapp={agency.whatsapp}
              email={agency.email}
              licenseNo={agency.licenseNo}
              address={agency.formattedAddress}
              user={user}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
