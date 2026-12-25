import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Crosshair, MapPin, Search } from 'lucide-react';

export interface PickedLocation {
  lat: number;
  lng: number;
  placeId: string;
  formattedAddress: string;
  city?: string;
  province?: string;
}

interface LocationPickerMapProps {
  value: PickedLocation;
  onChange: (next: PickedLocation) => void;
}

const CITY_PRESETS: Array<{
  label: string;
  city: string;
  province: string;
  lat: number;
  lng: number;
  address: string;
}> = [
  {
    label: 'Karachi (Clifton)',
    city: 'Karachi',
    province: 'Sindh',
    lat: 24.8138,
    lng: 67.0299,
    address: 'Clifton Block 4, Karachi, Sindh',
  },
  {
    label: 'Lahore (DHA 5)',
    city: 'Lahore',
    province: 'Punjab',
    lat: 31.4697,
    lng: 74.4071,
    address: 'Sector G, DHA Phase 5, Lahore, Punjab',
  },
  {
    label: 'Islamabad (Blue Area)',
    city: 'Islamabad',
    province: 'Islamabad Capital Territory',
    lat: 33.7105,
    lng: 73.0631,
    address: 'Jinnah Avenue, Blue Area, Islamabad',
  },
  {
    label: 'Rawalpindi (Chaklala)',
    city: 'Rawalpindi',
    province: 'Punjab',
    lat: 33.5912,
    lng: 73.0819,
    address: 'Chaklala Scheme III, Rawalpindi, Punjab',
  },
  {
    label: 'Peshawar (Hayatabad)',
    city: 'Peshawar',
    province: 'Khyber Pakhtunkhwa',
    lat: 33.9974,
    lng: 71.4568,
    address: 'Hayatabad Phase 3, Peshawar, KP',
  },
  {
    label: 'Quetta (Jinnah Town)',
    city: 'Quetta',
    province: 'Balochistan',
    lat: 30.2041,
    lng: 66.9922,
    address: 'Jinnah Town, Quetta, Balochistan',
  },
];

interface PlaceAddressComponent {
  types: string[];
  longText?: string | null;
}

interface PlaceDetailsLike {
  id?: string;
  location?: { lat: () => number; lng: () => number } | null;
  formattedAddress?: string;
  addressComponents?: PlaceAddressComponent[];
}

interface PlacePredictionLike {
  placeId?: string;
  text?: { text?: string };
  toPlace: () => PlaceDetailsLike & {
    fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
  };
}

interface AutocompleteSuggestionLike {
  placePrediction?: PlacePredictionLike;
}

function PlacesAutocompleteAndRecenter({
  value,
  onChange,
}: {
  value: PickedLocation;
  onChange: (next: PickedLocation) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionLike[]>([]);
  const [searching, setSearching] = useState(false);
  const sessionTokenRef = useRef<unknown>(null);

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: value.lat, lng: value.lng });
  }, [map, value.lat, value.lng]);

  // Modern Places API (New): AutocompleteSuggestion with debouncing & session token
  useEffect(() => {
    if (!placesLib || !query.trim() || query.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        setSearching(true);
        const placesDynamic = placesLib as unknown as {
          AutocompleteSessionToken?: new () => unknown;
          AutocompleteSuggestion?: {
            fetchAutocompleteSuggestions: (req: Record<string, unknown>) => Promise<{
              suggestions?: AutocompleteSuggestionLike[];
            }>;
          };
        };
        if (!sessionTokenRef.current && placesDynamic.AutocompleteSessionToken) {
          sessionTokenRef.current = new placesDynamic.AutocompleteSessionToken();
        }
        if (!placesDynamic.AutocompleteSuggestion) {
          setSuggestions([]);
          return;
        }
        const res = await placesDynamic.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query.trim(),
          includedRegionCodes: ['pk'],
          sessionToken: sessionTokenRef.current ?? undefined,
        });
        setSuggestions(res.suggestions ?? []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [placesLib, query]);

  const handleSelectSuggestion = async (suggestion: AutocompleteSuggestionLike) => {
    try {
      const prediction = suggestion.placePrediction;
      if (!prediction) return;
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ['id', 'location', 'formattedAddress', 'addressComponents'],
      });
      const loc = place.location;
      if (!loc) return;
      let city: string | undefined;
      let province: string | undefined;
      for (const comp of place.addressComponents ?? []) {
        if (comp.types.includes('locality')) city = comp.longText ?? undefined;
        if (comp.types.includes('administrative_area_level_1')) province = comp.longText ?? undefined;
      }
      const fallbackLabel = prediction.text?.text || '';
      onChange({
        lat: Number(loc.lat().toFixed(6)),
        lng: Number(loc.lng().toFixed(6)),
        placeId: place.id || '',
        formattedAddress: place.formattedAddress || fallbackLabel,
        city,
        province,
      });
      setQuery(place.formattedAddress || fallbackLabel);
      setSuggestions([]);
      sessionTokenRef.current = null;
    } catch {
      setSuggestions([]);
    }
  };

  return (
    <div className="relative">
      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search address or society in Pakistan (Google Places New)…"
        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
      />
      {searching && (
        <span className="text-[11px] text-slate-400 absolute right-3 top-3">Searching…</span>
      )}
      {suggestions.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full bg-white rounded-xl border border-slate-200 shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
          {suggestions.map((s, idx) => {
            const label = s.placePrediction?.text?.text || 'Unnamed location';
            const placeId = s.placePrediction?.placeId || String(idx);
            return (
              <li key={placeId}>
                <button
                  type="button"
                  onClick={() => handleSelectSuggestion(s)}
                  className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-blue-50 flex items-center gap-2 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="truncate text-slate-800">{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function LocationPickerMap({ value, onChange }: LocationPickerMapProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [mapLoadError, setMapLoadError] = useState(false);

  const handlePreset = (preset: (typeof CITY_PRESETS)[number]) => {
    onChange({
      lat: preset.lat,
      lng: preset.lng,
      placeId: `ChIJ-preset-${preset.city.toLowerCase()}`,
      formattedAddress: preset.address,
      city: preset.city,
      province: preset.province,
    });
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-800">
          <Crosshair className="w-4 h-4" />
          Google Maps Location Picker
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CITY_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handlePreset(preset)}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-500 text-[11px] font-medium text-slate-700 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {apiKey && !mapLoadError ? (
        <APIProvider apiKey={apiKey} onError={() => setMapLoadError(true)}>
          <div className="space-y-2.5">
            <PlacesAutocompleteAndRecenter value={value} onChange={onChange} />
            <div className="h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <GoogleMap
                defaultCenter={{ lat: value.lat, lng: value.lng }}
                defaultZoom={13}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                onClick={(ev) => {
                  const latLng = ev.detail.latLng;
                  if (!latLng) return;
                  onChange({
                    ...value,
                    lat: Number(latLng.lat.toFixed(6)),
                    lng: Number(latLng.lng.toFixed(6)),
                    placeId: value.placeId || `ChIJ-pin-${Date.now().toString().slice(-5)}`,
                  });
                }}
              >
                <AdvancedMarker
                  position={{ lat: value.lat, lng: value.lng }}
                  draggable
                  onDragEnd={(ev) => {
                    const pos = ev.latLng;
                    if (!pos) return;
                    onChange({
                      ...value,
                      lat: Number(pos.lat().toFixed(6)),
                      lng: Number(pos.lng().toFixed(6)),
                    });
                  }}
                >
                  <Pin background="#1d4ed8" borderColor="#1e3a8a" glyphColor="#ffffff" />
                </AdvancedMarker>
              </GoogleMap>
            </div>
            <p className="text-[11px] text-slate-500">
              Click anywhere on the map or drag the blue pin to adjust exact property coordinates.
            </p>
          </div>
        </APIProvider>
      ) : (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800">
          Interactive Google Maps preview requires <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code>.
          Use the quick Pakistan city presets above or edit exact coordinates below.
        </div>
      )}

      {/* Explicit lat / lng / Place ID / Formatted Address fields */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Formatted Address
          </label>
          <input
            type="text"
            value={value.formattedAddress}
            onChange={(e) => onChange({ ...value, formattedAddress: e.target.value })}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Latitude</label>
          <input
            type="number"
            step="0.000001"
            value={value.lat}
            onChange={(e) => onChange({ ...value, lat: Number(e.target.value) })}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Longitude</label>
          <input
            type="number"
            step="0.000001"
            value={value.lng}
            onChange={(e) => onChange({ ...value, lng: Number(e.target.value) })}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
          />
        </div>
      </div>
      <div className="text-[11px] text-slate-500 font-mono truncate">
        Place ID: {value.placeId || 'Auto-assigned on save'}
      </div>
    </div>
  );
}
