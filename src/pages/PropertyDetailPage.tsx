import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Box,
  Calendar,
  Car,
  CheckCircle2,
  Compass,
  Heart,
  Image as ImageIcon,
  Layers,
  MapPin,
  Ruler,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { firebaseAuth } from '../lib/firebase';
import { createCloudBooking } from '../lib/firestoreService';
import { CountryPhoneInput, type CountryPhoneValue } from '../components/CountryPhoneInput';
import {
  formatPkr,
  formatPkrExact,
  type AgencyDirectoryItem,
  type PropertyItem,
  type SessionUser,
} from '../types';
import { AgencyContactCard } from '../components/AgencyContactCard';
import { GoogleSatelliteMap } from '../components/GoogleSatelliteMap';
import { Property3DViewer } from '../components/Property3DViewer';
import { ScrollReveal3D } from '../components/motion/Motion3D';
import type { Estate3DKind } from '../lib/estate3dModels';
import type { PublicRoute } from '../components/SiteHeader';

interface PropertyDetailPageProps {
  propertyId: string;
  initialView?: 'photos' | '3d';
  user: SessionUser | null;
  savedIds: Set<string>;
  onToggleSave: (propertyId: string) => void;
  onNavigate: (route: PublicRoute) => void;
}

const VALID_3D_KINDS: Estate3DKind[] = [
  'HOUSE',
  'APARTMENT',
  'COMMERCIAL',
  'RETAIL',
  'SHOWROOM',
  'PLOT',
  'WAREHOUSE',
];

function toEstate3DKind(category: string): Estate3DKind {
  const upper = category.toUpperCase() as Estate3DKind;
  return VALID_3D_KINDS.includes(upper) ? upper : 'HOUSE';
}

export function PropertyDetailPage({
  propertyId,
  initialView = 'photos',
  user,
  savedIds,
  onToggleSave,
  onNavigate,
}: PropertyDetailPageProps) {
  const [property, setProperty] = useState<PropertyItem | null>(null);
  const [agency, setAgency] = useState<AgencyDirectoryItem | null>(null);
  const [similar, setSimilar] = useState<PropertyItem[]>([]);
  const [activePhoto, setActivePhoto] = useState<string>('');
  const [stageMode, setStageMode] = useState<'photos' | '3d'>(initialView);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setStageMode(initialView);
  }, [initialView, propertyId]);

  const [viewingOpen, setViewingOpen] = useState(false);
  const [vName, setVName] = useState(user?.fullName || '');
  const [vEmail, setVEmail] = useState(user?.email || '');
  const [vPhone, setVPhone] = useState('');
  const [vDate, setVDate] = useState(() => new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10));
  const [vNotes, setVNotes] = useState('');
  const [vBusy, setVBusy] = useState(false);
  const [vSuccess, setVSuccess] = useState<string | null>(null);
  const [vError, setVError] = useState('');

  const [dealOpen, setDealOpen] = useState(false);
  const [dealType, setDealType] = useState<'RESERVATION' | 'PURCHASE'>('RESERVATION');
  const [dealPhoneState, setDealPhoneState] = useState<CountryPhoneValue>({
    countryIso: 'PK',
    countryCode: '+92',
    phone: '',
    fullNumber: '+92',
  });
  const [dealSource, setDealSource] = useState<string>(() => {
    try {
      const qs = new URLSearchParams(window.location.search || window.location.hash.split('?')[1] || '');
      const utm = (qs.get('utm_source') || qs.get('ref') || '').toUpperCase();
      if (['TIKTOK', 'YOUTUBE', 'FACEBOOK', 'INSTAGRAM', 'GOOGLE', 'CAMPAIGN', 'REFERRAL', 'DIRECT'].includes(utm)) {
        return utm;
      }
      if (typeof document !== 'undefined') {
        const ref = document.referrer.toLowerCase();
        if (ref.includes('tiktok')) return 'TIKTOK';
        if (ref.includes('youtube')) return 'YOUTUBE';
        if (ref.includes('google')) return 'GOOGLE';
        if (ref.includes('facebook')) return 'FACEBOOK';
        if (ref.includes('instagram')) return 'INSTAGRAM';
      }
    } catch {
      // default WEB
    }
    return 'WEB';
  });
  const [dealNote, setDealNote] = useState('');
  const [dealBusy, setDealBusy] = useState(false);
  const [dealError, setDealError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    apiRequest<{ property: PropertyItem; agency: AgencyDirectoryItem | null; similar: PropertyItem[] }>(
      `/api/public/listings/${encodeURIComponent(propertyId)}`
    )
      .then((res) => {
        setProperty(res.property);
        setAgency(res.agency);
        setSimilar(res.similar || []);
        setActivePhoto(res.property.gallery?.[0] || res.property.imageUrl);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Property not found.');
      })
      .finally(() => setLoading(false));
  }, [propertyId]);

  const handleBookViewing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    setVBusy(true);
    setVError('');
    setVSuccess(null);
    try {
      const res = await apiRequest<{ id: string }>('/api/public/viewings', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: property.id,
          visitorName: vName,
          visitorEmail: vEmail,
          visitorPhone: vPhone,
          preferredDate: vDate,
          notes: vNotes,
          pinLatitude: property.latitude,
          pinLongitude: property.longitude,
        }),
      });
      setVSuccess(`Viewing scheduled (Ref: ${res.id}).`);
    } catch (err) {
      setVError(err instanceof Error ? err.message : 'Unable to book viewing.');
    } finally {
      setVBusy(false);
    }
  };

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    setDealBusy(true);
    setDealError('');
    try {
      const qs = new URLSearchParams(window.location.search || window.location.hash.split('?')[1] || '');
      const campaignTag = qs.get('utm_campaign') || qs.get('campaign') || 'property-detail-cta';
      const res = await apiRequest<{ buyer: { id: string } }>('/api/buyers/transactions', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: property.id,
          dealType,
          buyerPhone: dealPhoneState.phone.trim() ? dealPhoneState.fullNumber.trim() : undefined,
          city: property.city,
          province: property.province,
          sourcePlatform: dealSource,
          campaignTag,
          originRegion: `${property.city}, ${property.province}`,
          note: dealNote.trim() || undefined,
        }),
      });
      if (firebaseAuth.currentUser) {
        try {
          await createCloudBooking({
            propertyId: property.id,
            propertyTitle: property.title,
            pricePkr: property.pricePkr || property.monthlyRentPkr || 0,
            dealType,
            agencyId: property.agencyId || 'platform',
            agencyName: property.agencyName || agency?.brandName || 'EstateOS Agency',
            buyerId: firebaseAuth.currentUser.uid,
            buyerName: user?.fullName || firebaseAuth.currentUser.displayName || 'Buyer',
            buyerEmail: user?.email || firebaseAuth.currentUser.email || '',
            buyerPhone: dealPhoneState.phone.trim() || undefined,
            buyerCountryCode: dealPhoneState.countryCode,
            city: property.city,
            sourcePlatform: dealSource,
            notes: dealNote.trim() || undefined,
          });
        } catch (fbErr) {
          console.error('Could not mirror booking to cloud DB:', fbErr);
        }
      }
      setDealOpen(false);
      window.location.hash = `#/buyers/${encodeURIComponent(res.buyer.id)}`;
    } catch (err) {
      setDealError(err instanceof Error ? err.message : 'Could not initiate property deal.');
    } finally {
      setDealBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-5 py-14 space-y-6">
        <div className="h-96 animate-pulse rounded-2xl bg-blue-50 dark:bg-slate-800" />
        <div className="h-48 animate-pulse rounded-2xl bg-blue-50 dark:bg-slate-800" />
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Property Not Found
        </h1>
        <p className="text-sm text-slate-500">{error}</p>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'properties' })}
          className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Back to Properties
        </button>
      </div>
    );
  }

  const gallery = property.gallery && property.gallery.length > 0 ? property.gallery : [property.imageUrl];
  const isSaved = savedIds.has(property.id);

  return (
    <div className="mx-auto max-w-7xl px-5 py-8 space-y-10 eos-fade-up">
      {/* Top Breadcrumb + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'properties' })}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Properties
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSave(property.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              isSaved
                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                : 'border-blue-200 bg-white text-slate-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            {isSaved ? 'Saved' : 'Save Property'}
          </button>
          <button
            type="button"
            onClick={() => {
              setDealError('');
              setDealOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Reserve / Buy Property
          </button>
          <button
            type="button"
            onClick={() => {
              setVSuccess(null);
              setVError('');
              setViewingOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
            Book Viewing
          </button>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Gallery & A-to-Z Details */}
        <div className="lg:col-span-8 space-y-8">
          {/* Gallery / Interactive 3D Architectural View */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 rounded-xl border border-blue-100 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setStageMode('photos')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    stageMode === 'photos'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:bg-blue-50 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Photos</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStageMode('3d')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    stageMode === '3d'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:bg-blue-50 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Box className="w-3.5 h-3.5" />
                  <span>3D Architectural View</span>
                </button>
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {stageMode === '3d' ? 'Interactive 360° model · Day / Golden / Night · Explode floors' : `${gallery.length} Gallery Photos`}
              </span>
            </div>

            {stageMode === '3d' ? (
              <Property3DViewer
                kind={toEstate3DKind(property.category)}
                title={property.title}
                subtitle={`${property.category} · ${property.areaLabel} · ${property.city}`}
                heightClass="h-[430px] sm:h-[470px]"
                initialPreset="golden"
              />
            ) : (
              <>
                <div className="relative overflow-hidden rounded-2xl border border-blue-100 bg-slate-100 dark:border-slate-800">
                  <img
                    src={activePhoto || property.imageUrl}
                    alt={property.title}
                    className="h-[420px] w-full object-cover"
                  />
                  <span className="absolute left-4 top-4 rounded-lg bg-blue-700/95 px-3 py-1 text-xs font-semibold text-white">
                    {property.listingMode === 'SALE' ? 'For Sale' : property.listingMode === 'RENT' ? 'For Rent' : 'Rent / Sale'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStageMode('3d')}
                    className="absolute right-4 bottom-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-950/80 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-md hover:bg-blue-600 transition-colors cursor-pointer"
                  >
                    <Box className="w-3.5 h-3.5 text-sky-300" />
                    Inspect in 3D
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-3">
                  {gallery.map((imgUrl, idx) => (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setActivePhoto(imgUrl)}
                      className={`overflow-hidden rounded-xl border-2 transition-all cursor-pointer ${
                        activePhoto === imgUrl ? 'border-blue-600 ring-2 ring-blue-200' : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                    >
                      <img src={imgUrl} alt={`${property.title} view ${idx + 1}`} className="h-20 w-full object-cover" />
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Headline & Pricing */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
              <span>{property.category}</span>
              <span aria-hidden="true">·</span>
              <span>{property.unitLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500">{property.status}</span>
            </div>
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
              {property.title}
            </h1>
            <p className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
              <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
              {property.formattedAddress}
            </p>
            <div className="flex flex-wrap items-baseline gap-6 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Sale Valuation</p>
                <p className="font-display text-2xl font-bold text-blue-700 dark:text-blue-400">
                  {formatPkr(property.pricePkr)}
                </p>
                <p className="font-mono text-[11px] text-slate-500">{formatPkrExact(property.pricePkr)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Monthly Rent</p>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {formatPkr(property.monthlyRentPkr)}
                </p>
                <p className="font-mono text-[11px] text-slate-500">{formatPkrExact(property.monthlyRentPkr)} / mo</p>
              </div>
              {property.securityDepositPkr ? (
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Security Deposit</p>
                  <p className="font-display text-lg font-bold text-slate-800 dark:text-slate-200">
                    {formatPkr(property.securityDepositPkr)}
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          {/* Key Specs Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-blue-100 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <Ruler className="w-4 h-4 text-blue-600 mb-1" />
              <p className="text-[11px] text-slate-500">Area Size</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">{property.areaLabel}</p>
            </div>
            <div className="rounded-xl border border-blue-100 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <BedDouble className="w-4 h-4 text-blue-600 mb-1" />
              <p className="text-[11px] text-slate-500">Bedrooms</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {property.bedrooms > 0 ? property.bedrooms : 'N/A'}
              </p>
            </div>
            <div className="rounded-xl border border-blue-100 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <Bath className="w-4 h-4 text-blue-600 mb-1" />
              <p className="text-[11px] text-slate-500">Bathrooms</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {property.bathrooms > 0 ? property.bathrooms : 'N/A'}
              </p>
            </div>
            <div className="rounded-xl border border-blue-100 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <Car className="w-4 h-4 text-blue-600 mb-1" />
              <p className="text-[11px] text-slate-500">Parking</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {property.parkingSpaces ?? 2} Spaces
              </p>
            </div>
          </div>

          {/* Description */}
          <ScrollReveal3D variant="rise">
            <div className="rounded-2xl border border-blue-100 bg-white p-6 space-y-3 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Complete Property Overview
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {property.description || property.highlightNote}
              </p>
              <div className="grid grid-cols-1 gap-3 pt-3 border-t border-slate-100 sm:grid-cols-3 text-xs dark:border-slate-800">
                <div>
                  <span className="text-slate-500">Floor Level:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">{property.floorLevel || 'Ground + 1'}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Year Built:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">{property.yearBuilt || 2022}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Furnishing:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {(property.furnishing || 'SEMI_FURNISHED').replace('_', ' ')}
                  </strong>
                </div>
              </div>
            </div>
          </ScrollReveal3D>

          {/* Features & Utilities */}
          <ScrollReveal3D variant="tilt" delayMs={60}>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="rounded-2xl border border-blue-100 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-white">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  Features &amp; Highlights
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {(property.features || ['24/7 Security', 'Dedicated Parking', 'Tile & Marble Flooring']).map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-blue-100 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-white">
                  <Layers className="w-4 h-4 text-blue-600" />
                  Utilities &amp; Nearby Landmarks
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {(property.utilities || ['Electricity', 'Gas', 'Water', 'Fiber Internet']).map((u) => (
                    <li key={u} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      {u}
                    </li>
                  ))}
                  {property.nearbyAmenities.map((a) => (
                    <li key={a} className="flex items-center gap-2">
                      <Compass className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </ScrollReveal3D>

          {/* 3D Satellite Map */}
          <ScrollReveal3D variant="zoom" delayMs={80}>
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                3D Satellite Location
              </h2>
            <GoogleSatelliteMap
              points={[
                {
                  id: property.id,
                  title: property.title,
                  address: property.formattedAddress,
                  city: property.city,
                  colony: property.colony,
                  province: property.province,
                  phone: property.agencyPhone || agency?.phoneMasked,
                  lat: property.latitude,
                  lng: property.longitude,
                  serviceRadiusKm: property.serviceRadiusKm,
                },
              ]}
              selectedId={property.id}
              onSelect={() => {}}
              heightClass="h-[380px]"
            />
            </div>
          </ScrollReveal3D>
        </div>

        {/* Right: Sticky Direct Agency Contact Card */}
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-24">
            <AgencyContactCard
              agencyId={property.agencyId}
              agencyName={property.agencyName}
              phone={property.agencyPhone || agency?.phoneMasked || '+92 21 3500 0401'}
              whatsapp={property.agencyWhatsapp || agency?.whatsapp}
              email={property.agencyEmail || agency?.email}
              licenseNo={property.agencyLicense || agency?.licenseNo}
              address={agency?.formattedAddress}
              propertyId={property.id}
              propertyTitle={property.title}
              user={user}
              onViewAgency={() => onNavigate({ page: 'agency', id: property.agencyId })}
            />
          </div>
        </div>
      </div>

      {/* Similar Properties */}
      {similar.length > 0 && (
        <section className="pt-6 border-t border-blue-100 space-y-5 dark:border-slate-800">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Similar Properties Nearby
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {similar.map((sim) => (
              <button
                key={sim.id}
                type="button"
                onClick={() => onNavigate({ page: 'property', id: sim.id })}
                className="overflow-hidden rounded-2xl border border-blue-100 bg-white text-left shadow-xs eos-card-hover dark:border-slate-800 dark:bg-slate-900"
              >
                <img src={sim.imageUrl} alt={sim.title} className="h-36 w-full object-cover" />
                <div className="p-3.5 space-y-1">
                  <p className="font-display text-sm font-bold text-blue-700 dark:text-blue-400">
                    {sim.listingMode === 'RENT' ? `${formatPkr(sim.monthlyRentPkr)}/mo` : formatPkr(sim.pricePkr)}
                  </p>
                  <p className="text-xs font-semibold text-slate-900 line-clamp-1 dark:text-white">
                    {sim.title}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{sim.colony}, {sim.city}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Book Viewing Modal */}
      {viewingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-blue-100 bg-white p-6 shadow-2xl eos-scale-in dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Schedule a Property Viewing
                </h3>
                <p className="text-xs text-slate-500 line-clamp-1">{property.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleBookViewing} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={vName}
                onChange={(e) => setVName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <input
                type="email"
                required
                value={vEmail}
                onChange={(e) => setVEmail(e.target.value)}
                placeholder="Email address"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <input
                type="tel"
                required
                value={vPhone}
                onChange={(e) => setVPhone(e.target.value)}
                placeholder="Phone (+92 300 0000000)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <input
                type="date"
                required
                value={vDate}
                onChange={(e) => setVDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <textarea
                rows={2}
                value={vNotes}
                onChange={(e) => setVNotes(e.target.value)}
                placeholder="Preferred time slot or notes (optional)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {vError && <p className="text-xs text-red-600">{vError}</p>}
              {vSuccess && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-2.5 text-xs text-blue-800">
                  {vSuccess}
                </div>
              )}
              <button
                type="submit"
                disabled={vBusy}
                className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {vBusy ? 'Booking...' : 'Confirm Viewing Request'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Reserve / Buy Property Modal (Creates Buyer Profile & Ownership Ledger Entry) */}
      {dealOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-blue-100 bg-white p-6 shadow-2xl eos-scale-in dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Reserve or Purchase Property
                </h3>
                <p className="text-xs text-slate-500 line-clamp-1">
                  {property.title} · {formatPkr(property.pricePkr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDealOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 leading-relaxed">
              Creates a linked Buyer Ownership Vault record with agency attribution, Maps pin
              coordinates, and an immutable audit trail.
            </p>
            <form onSubmit={handleCreateDeal} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDealType('RESERVATION')}
                  className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    dealType === 'RESERVATION'
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Reserve Unit
                </button>
                <button
                  type="button"
                  onClick={() => setDealType('PURCHASE')}
                  className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    dealType === 'PURCHASE'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Purchase Property
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Contact Phone (195+ Countries)
                </label>
                <CountryPhoneInput
                  value={dealPhoneState.phone}
                  countryIso={dealPhoneState.countryIso}
                  onChange={setDealPhoneState}
                  placeholder="300 0000000"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  How did you discover this property?
                </label>
                <select
                  value={dealSource}
                  onChange={(e) => setDealSource(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="WEB">EstateOS Web Portal</option>
                  <option value="TIKTOK">TikTok</option>
                  <option value="YOUTUBE">YouTube</option>
                  <option value="GOOGLE">Google Search / Maps</option>
                  <option value="FACEBOOK">Facebook</option>
                  <option value="INSTAGRAM">Instagram</option>
                  <option value="DIRECT">Direct Link</option>
                  <option value="CAMPAIGN">Marketing Campaign</option>
                  <option value="REFERRAL">Agent / Friend Referral</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Notes / Token Reference (Optional)
                </label>
                <textarea
                  rows={2}
                  value={dealNote}
                  onChange={(e) => setDealNote(e.target.value)}
                  placeholder="Share financing plan or preferred payment schedule"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {dealError && <p className="text-xs text-red-600">{dealError}</p>}

              <button
                type="submit"
                disabled={dealBusy}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {dealBusy
                  ? 'Creating Ownership Record…'
                  : dealType === 'PURCHASE'
                    ? 'Initiate Purchase & Open Vault'
                    : 'Reserve & Open Ownership Vault'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
