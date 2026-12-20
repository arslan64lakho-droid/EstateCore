import { useEffect, useState } from 'react';
import { Building2, Home } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatPkr, type AgencyDirectoryItem, type PropertyItem } from '../types';
import {
  GoogleSatelliteMap,
  agencyToMapPoint,
  type MapLocationPoint,
} from '../components/GoogleSatelliteMap';
import type { PublicRoute } from '../components/SiteHeader';

interface MapExplorerPageProps {
  onNavigate: (route: PublicRoute) => void;
}

export function MapExplorerPage({ onNavigate }: MapExplorerPageProps) {
  const [layer, setLayer] = useState<'properties' | 'agencies'>('properties');
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [agencies, setAgencies] = useState<AgencyDirectoryItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cityFilter, setCityFilter] = useState('');

  useEffect(() => {
    const q = cityFilter ? `&city=${encodeURIComponent(cityFilter)}` : '';
    apiRequest<{ items: PropertyItem[] }>(`/api/public/listings?limit=30&sort=featured${q}`)
      .then((res) => {
        setProperties(res.items);
        if (layer === 'properties' && res.items.length > 0) {
          setSelectedId(res.items[0].id);
        }
      })
      .catch(() => {});

    apiRequest<{ items: AgencyDirectoryItem[] }>(`/api/public/agencies?limit=30${cityFilter ? `&q=${encodeURIComponent(cityFilter)}` : ''}`)
      .then((res) => {
        setAgencies(res.items);
        if (layer === 'agencies' && res.items.length > 0) {
          setSelectedId(res.items[0].id);
        }
      })
      .catch(() => {});
  }, [cityFilter, layer]);

  const points: MapLocationPoint[] =
    layer === 'properties'
      ? properties.map((p) => ({
          id: p.id,
          title: p.title,
          subtitle: formatPkr(p.listingMode === 'RENT' ? p.monthlyRentPkr : p.pricePkr),
          address: p.formattedAddress,
          city: p.city,
          colony: p.colony,
          province: p.province,
          phone: p.agencyPhone,
          lat: p.latitude,
          lng: p.longitude,
          serviceRadiusKm: p.serviceRadiusKm,
        }))
      : agencies.map(agencyToMapPoint);

  return (
    <div className="mx-auto max-w-7xl px-5 py-8 space-y-5 eos-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Location Intelligence · Google Maps 3D Satellite
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            3D Satellite Explorer
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-blue-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => {
                setLayer('properties');
                setSelectedId(properties[0]?.id ?? null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                layer === 'properties'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-blue-700 dark:text-slate-300'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              Properties
            </button>
            <button
              type="button"
              onClick={() => {
                setLayer('agencies');
                setSelectedId(agencies[0]?.id ?? null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                layer === 'agencies'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-blue-700 dark:text-slate-300'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Agencies
            </button>
          </div>

          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            aria-label="Filter map by city"
            className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">All Pakistan</option>
            <option value="Karachi">Karachi</option>
            <option value="Lahore">Lahore</option>
            <option value="Islamabad">Islamabad</option>
            <option value="Rawalpindi">Rawalpindi</option>
            <option value="Faisalabad">Faisalabad</option>
            <option value="Peshawar">Peshawar</option>
          </select>

          {selectedId && (
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  layer === 'properties'
                    ? { page: 'property', id: selectedId }
                    : { page: 'agency', id: selectedId }
                )
              }
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
            >
              Open Full {layer === 'properties' ? 'Property' : 'Agency'} Page &rarr;
            </button>
          )}
        </div>
      </div>

      <GoogleSatelliteMap
        points={points}
        selectedId={selectedId}
        onSelect={setSelectedId}
        showSidebarList
        heightClass="h-[580px]"
      />
    </div>
  );
}
