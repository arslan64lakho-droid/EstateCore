import { useMemo } from 'react';
import { ExternalLink, MapPin, Navigation } from 'lucide-react';
import type { PropertyItem } from '../types';
import { formatPkr } from '../types';
import { GoogleSatelliteMap, type MapLocationPoint } from './GoogleSatelliteMap';
import { SafePropertyImage } from './ui/SafePropertyImage';

interface PakistanMapExplorerProps {
  listings: PropertyItem[];
  selectedId: string | null;
  onSelect: (property: PropertyItem) => void;
  onRequestViewing?: (property: PropertyItem, pin?: { lat: number; lng: number }) => void;
}

export function PakistanMapExplorer({
  listings,
  selectedId,
  onSelect,
  onRequestViewing,
}: PakistanMapExplorerProps) {
  const selectedProperty = useMemo(
    () => listings.find((l) => l.id === selectedId) ?? listings[0] ?? null,
    [listings, selectedId]
  );

  const mapPoints = useMemo<MapLocationPoint[]>(
    () =>
      listings.map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: item.agencyName,
        address: item.formattedAddress,
        city: item.city,
        colony: item.colony,
        province: item.province,
        phone: item.listingMode === 'SALE' ? formatPkr(item.pricePkr) : `${formatPkr(item.monthlyRentPkr)}/mo`,
        lat: item.latitude,
        lng: item.longitude,
        serviceRadiusKm: item.serviceRadiusKm,
      })),
    [listings]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-8">
        <GoogleSatelliteMap
          points={mapPoints}
          selectedId={selectedProperty?.id ?? null}
          onSelect={(id) => {
            const match = listings.find((l) => l.id === id);
            if (match) onSelect(match);
          }}
          heightClass="h-[460px]"
        />
      </div>

      {/* Selected Property Details Card */}
      <div className="lg:col-span-4 flex flex-col rounded-xl border border-blue-100 bg-white overflow-hidden shadow-xs dark:border-slate-800 dark:bg-slate-900 eos-card-hover">
        {selectedProperty ? (
          <>
            <SafePropertyImage
              src={selectedProperty.imageUrl}
              alt={selectedProperty.title}
              category={selectedProperty.category}
              aspectClass="aspect-[16/10]"
              enableLightbox
              caption={`${selectedProperty.title} — ${selectedProperty.colony}, ${selectedProperty.city}`}
            />
            <div className="flex flex-1 flex-col p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{selectedProperty.city}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedProperty.colony}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedProperty.listingMode}</span>
              </div>
              <h4 className="mt-1.5 font-display text-lg font-semibold text-slate-900 dark:text-white">
                {selectedProperty.title}
              </h4>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                {selectedProperty.listingMode === 'SALE'
                  ? formatPkr(selectedProperty.pricePkr)
                  : `${formatPkr(selectedProperty.monthlyRentPkr)}/mo`}
              </p>

              <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {selectedProperty.formattedAddress}
              </p>

              <div className="mt-4 pt-4 border-t border-blue-100 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200">Nearby Amenities</p>
                <ul className="mt-2 space-y-1.5">
                  {selectedProperty.nearbyAmenities.map((am) => (
                    <li key={am} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>{am}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-auto pt-5 flex flex-wrap items-center gap-2">
                {onRequestViewing && (
                  <button
                    type="button"
                    onClick={() => onRequestViewing(selectedProperty)}
                    className="flex-1 inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                  >
                    Request Viewing
                  </button>
                )}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    `${selectedProperty.latitude},${selectedProperty.longitude}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 px-3 py-2.5 text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap dark:border-slate-700 dark:text-blue-300 dark:hover:bg-slate-800"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Directions
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
            Select a listing pin to inspect details.
          </div>
        )}
      </div>
    </div>
  );
}
