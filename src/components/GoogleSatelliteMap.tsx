import { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { Compass, ExternalLink, Layers, MapPin, Navigation, Phone, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import type { AgencyDirectoryItem } from '../types';

export interface MapLocationPoint {
  id: string;
  title: string;
  subtitle?: string;
  address: string;
  city: string;
  colony: string;
  province?: string;
  phone?: string;
  licenseNo?: string;
  ntnMasked?: string;
  lat: number;
  lng: number;
  serviceRadiusKm?: number;
}

interface CameraControllerProps {
  centerLat: number;
  centerLng: number;
  zoom: number;
  tilt: number;
  heading: number;
  mapTypeId: string;
}

function CameraController({
  centerLat,
  centerLng,
  zoom,
  tilt,
  heading,
  mapTypeId,
}: CameraControllerProps) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapTypeId);
    map.moveCamera({
      center: { lat: centerLat, lng: centerLng },
      zoom,
      tilt,
      heading,
    });
  }, [map, centerLat, centerLng, zoom, tilt, heading, mapTypeId]);

  return null;
}

interface PinWithWindowProps {
  point: MapLocationPoint;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

function PinWithWindow({ point, isSelected, onSelect }: PinWithWindowProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: point.lat, lng: point.lng }}
        title={point.title}
        onClick={() => onSelect(point.id)}
      >
        <Pin
          background={isSelected ? '#1D4ED8' : '#2563EB'}
          borderColor={isSelected ? '#FFFFFF' : '#DBEAFE'}
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.3 : 1.0}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={270}>
          <div className="p-1 text-slate-900">
            <p className="text-[11px] font-medium text-blue-700">
              {point.colony}, {point.city}
            </p>
            <h4 className="mt-0.5 text-sm font-bold leading-snug text-slate-900">
              {point.title}
            </h4>
            <p className="mt-1 text-xs leading-snug text-slate-600">{point.address}</p>
            {point.phone && (
              <p className="mt-1.5 font-mono text-xs font-semibold text-blue-800">
                {point.phone}
              </p>
            )}
            <a
              href={`https://www.google.com/maps/@${point.lat},${point.lng},280a,35y,25h,45t/data=!3m1!1e3`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
            >
              Open 3D Earth View
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface GoogleSatelliteMapProps {
  points: MapLocationPoint[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  heightClass?: string;
  showSidebarList?: boolean;
  emptyLabel?: string;
}

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

export function GoogleSatelliteMap({
  points,
  selectedId,
  onSelect,
  heightClass = 'h-[520px]',
  showSidebarList = false,
  emptyLabel = 'Select an agency to view its 3D satellite location.',
}: GoogleSatelliteMapProps) {
  const activePoint = points.find((p) => p.id === selectedId) ?? points[0] ?? null;

  const [mapTypeId, setMapTypeId] = useState<'hybrid' | 'satellite' | 'roadmap' | 'terrain'>('hybrid');
  const [tilt, setTilt] = useState<number>(45);
  const [heading, setHeading] = useState<number>(25);
  const [zoom, setZoom] = useState<number>(17);

  if (!activePoint) {
    return (
      <div className="rounded-xl border border-blue-100 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        {emptyLabel}
      </div>
    );
  }

  const gmaps3dUrl = `https://www.google.com/maps/@${activePoint.lat},${activePoint.lng},280a,35y,${heading}h,${tilt}t/data=!3m1!1e3`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${activePoint.lat},${activePoint.lng}`
  )}`;

  return (
    <div className={`grid grid-cols-1 ${showSidebarList ? 'lg:grid-cols-12' : ''} gap-5 items-stretch eos-fade-up`}>
      {showSidebarList && (
        <div className="lg:col-span-4 flex flex-col rounded-xl border border-blue-100 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 max-h-[640px]">
          <div className="px-4 py-3 border-b border-blue-100 bg-blue-50/70 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Agencies &amp; Branches ({points.length})
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Click any agency to fly to its 3D satellite location
            </p>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {points.map((pt) => {
              const selected = pt.id === activePoint.id;
              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => onSelect(pt.id)}
                  className={`w-full px-4 py-3.5 text-left transition-colors ${
                    selected
                      ? 'bg-blue-50 dark:bg-blue-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {pt.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {pt.colony}, {pt.city}
                      </p>
                      {pt.phone && (
                        <p className="mt-1 inline-flex items-center gap-1 font-mono text-xs font-medium text-blue-700 dark:text-blue-400">
                          <Phone className="w-3 h-3 shrink-0" />
                          {pt.phone}
                        </p>
                      )}
                    </div>
                    <MapPin
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        selected ? 'text-blue-700 dark:text-blue-400' : 'text-slate-400'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className={`${showSidebarList ? 'lg:col-span-8' : ''} flex flex-col rounded-xl border border-blue-100 bg-white overflow-hidden shadow-xs dark:border-slate-800 dark:bg-slate-900`}>
        {/* Map Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-blue-100 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-blue-700 dark:text-blue-400 font-medium">
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>{mapTypeId === 'hybrid' && tilt > 0 ? '3D Satellite View' : mapTypeId.toUpperCase()}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {activePoint.lat.toFixed(4)}° N, {activePoint.lng.toFixed(4)}° E
              </span>
            </div>
            <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
              {activePoint.title}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMapTypeId('hybrid');
                setTilt(45);
                setZoom(18);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mapTypeId === 'hybrid' && tilt === 45
                  ? 'bg-blue-600 text-white'
                  : 'bg-blue-50 text-blue-800 hover:bg-blue-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              3D Satellite
            </button>
            <button
              type="button"
              onClick={() => {
                setMapTypeId('satellite');
                setTilt(0);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mapTypeId === 'satellite'
                  ? 'bg-blue-600 text-white'
                  : 'bg-blue-50 text-blue-800 hover:bg-blue-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Satellite
            </button>
            <button
              type="button"
              onClick={() => {
                setMapTypeId('roadmap');
                setTilt(0);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mapTypeId === 'roadmap'
                  ? 'bg-blue-600 text-white'
                  : 'bg-blue-50 text-blue-800 hover:bg-blue-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Map
            </button>
            <button
              type="button"
              onClick={() => {
                setMapTypeId('terrain');
                setTilt(0);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mapTypeId === 'terrain'
                  ? 'bg-blue-600 text-white'
                  : 'bg-blue-50 text-blue-800 hover:bg-blue-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Terrain
            </button>
            <button
              type="button"
              onClick={() => setHeading((h) => (h + 90) % 360)}
              title="Rotate 3D angle 90 degrees"
              aria-label="Rotate map camera 90 degrees"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(20, z + 1))}
              aria-label="Zoom in"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(5, z - 1))}
              aria-label="Zoom out"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Google Map Canvas (CF2: explicit height) */}
        <div className={`relative w-full ${heightClass} bg-blue-50 dark:bg-slate-950`}>
          {MAPS_API_KEY ? (
            <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']} language="en" region="PK">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={{ lat: activePoint.lat, lng: activePoint.lng }}
                defaultZoom={zoom}
                defaultTilt={tilt}
                defaultHeading={heading}
                mapTypeId={mapTypeId}
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                <CameraController
                  centerLat={activePoint.lat}
                  centerLng={activePoint.lng}
                  zoom={zoom}
                  tilt={tilt}
                  heading={heading}
                  mapTypeId={mapTypeId}
                />
                {points.map((pt) => (
                  <PinWithWindow
                    key={pt.id}
                    point={pt}
                    isSelected={pt.id === activePoint.id}
                    onSelect={onSelect}
                  />
                ))}
              </GoogleMap>
            </APIProvider>
          ) : (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center">
              <Compass className="w-10 h-10 text-blue-600 mb-3" />
              <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {activePoint.title}
              </h4>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {activePoint.address}
              </p>
              <p className="mt-2 font-mono text-xs text-blue-700 dark:text-blue-400">
                {activePoint.lat.toFixed(6)}, {activePoint.lng.toFixed(6)}
              </p>
              <p className="mt-3 max-w-sm text-xs text-slate-500">
                Google Maps API key is not loaded yet. Use the button below to open this exact location in Google Maps 3D Satellite.
              </p>
            </div>
          )}
        </div>

        {/* Selected Agency Details Footer Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-t border-blue-100 bg-blue-50/40 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="space-y-0.5 text-xs">
            <p className="text-slate-700 dark:text-slate-200 font-medium">{activePoint.address}</p>
            <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-400">
              {activePoint.phone && (
                <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                  {activePoint.phone}
                </span>
              )}
              {activePoint.licenseNo && <span>License: {activePoint.licenseNo}</span>}
              {activePoint.ntnMasked && <span>NTN: {activePoint.ntnMasked}</span>}
              {activePoint.serviceRadiusKm && <span>Radius: {activePoint.serviceRadiusKm} km</span>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300"
            >
              <Navigation className="w-3.5 h-3.5" />
              Directions
            </a>
            <a
              href={gmaps3dUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              Open Google Maps 3D
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function agencyToMapPoint(ag: AgencyDirectoryItem): MapLocationPoint {
  return {
    id: ag.id,
    title: ag.brandName,
    subtitle: ag.agencyCode,
    address: ag.formattedAddress,
    city: ag.city,
    colony: ag.colony,
    province: ag.province,
    phone: ag.phoneMasked,
    licenseNo: ag.licenseNo,
    ntnMasked: ag.ntnMasked,
    lat: ag.latitude,
    lng: ag.longitude,
    serviceRadiusKm: ag.serviceRadiusKm,
  };
}
