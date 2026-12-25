import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Box,
  Building2,
  Heart,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ESTATE_IMAGES } from '../lib/images';
import type { Estate3DKind } from '../lib/estate3dModels';
import { formatPkr, type AgencyDirectoryItem, type PropertyItem, type SessionUser } from '../types';
import type { PublicRoute } from '../components/SiteHeader';
import { Scroll3DShowcase } from '../components/Scroll3DShowcase';
import { Property3DViewer } from '../components/Property3DViewer';
import { ScrollReveal3D, TiltCard3D } from '../components/motion/Motion3D';

interface HomePageProps {
  user: SessionUser | null;
  savedIds: Set<string>;
  onToggleSave: (propertyId: string) => void;
  onNavigate: (route: PublicRoute) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

const CITY_CARDS = [
  { name: 'Karachi', subtitle: 'Clifton, DHA Phase 8, PECHS', image: ESTATE_IMAGES.khiApartment, count: '950+' },
  { name: 'Lahore', subtitle: 'DHA Phase 5, Gulberg, Bahria', image: ESTATE_IMAGES.lhrVilla, count: '920+' },
  { name: 'Islamabad', subtitle: 'F-7, E-7, Blue Area, F-10', image: ESTATE_IMAGES.isbOffice, count: '680+' },
  { name: 'Rawalpindi', subtitle: 'Bahria Town, Chaklala, Saddar', image: ESTATE_IMAGES.rwpRetail, count: '520+' },
  { name: 'Faisalabad', subtitle: 'Canal Road, Peoples Colony', image: ESTATE_IMAGES.fsdWarehouse, count: '410+' },
  { name: 'Peshawar', subtitle: 'Hayatabad, University Town', image: ESTATE_IMAGES.margallaHouse, count: '380+' },
];

export function HomePage({
  user,
  savedIds,
  onToggleSave,
  onNavigate,
  onOpenAuth,
}: HomePageProps) {
  const [featured, setFeatured] = useState<PropertyItem[]>([]);
  const [agencies, setAgencies] = useState<AgencyDirectoryItem[]>([]);
  const [totalListings, setTotalListings] = useState(5010);
  const [searchCity, setSearchCity] = useState('');
  const [searchMode, setSearchMode] = useState('');
  const [searchCategory, setSearchCategory] = useState('');
  const [showcaseKind, setShowcaseKind] = useState<Estate3DKind>('HOUSE');

  useEffect(() => {
    apiRequest<{ items: PropertyItem[]; total: number }>('/api/public/listings?limit=6&sort=featured')
      .then((res) => {
        setFeatured(res.items);
        setTotalListings(res.total);
      })
      .catch(() => {});

    apiRequest<{ items: AgencyDirectoryItem[] }>('/api/public/agencies?limit=4')
      .then((res) => setAgencies(res.items))
      .catch(() => {});
  }, []);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate({
      page: 'properties',
      city: searchCity || undefined,
      mode: searchMode || undefined,
      category: searchCategory || undefined,
    });
  };

  return (
    <div className="space-y-20 pb-20">
      {/* Scroll-Driven 3D Hero Section */}
      <section className="relative overflow-hidden bg-[#061329] text-white min-h-[600px] lg:min-h-[650px] flex items-center">
        <Scroll3DShowcase />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#061329]/90 via-[#081a38]/65 to-[#081a38]/25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#061329] to-transparent"
        />
        <div className="relative z-10 mx-auto grid max-w-7xl w-full grid-cols-1 items-center gap-10 px-5 py-16 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-7 space-y-6 eos-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-300/35 bg-white/10 px-3.5 py-1 text-xs font-medium text-sky-100 backdrop-blur-md">
              <ShieldCheck className="w-3.5 h-3.5" />
              Pakistan&apos;s Multi-Tenant 3D Real Estate Platform
            </span>
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Find Verified Properties &amp; Trusted Agencies Across Pakistan
            </h1>
            <p className="max-w-xl text-base text-blue-100/90 leading-relaxed">
              Browse {totalListings.toLocaleString()}+ residential, commercial, retail, plot, and industrial listings.
              Inspect locations in 3D satellite view, compare full pricing details, and contact agencies directly.
            </p>

            {/* Quick Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="grid grid-cols-1 gap-2.5 rounded-2xl bg-white p-3 text-slate-900 shadow-xl sm:grid-cols-4"
            >
              <select
                value={searchCity}
                onChange={(e) => setSearchCity(e.target.value)}
                aria-label="Filter by city"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-blue-600"
              >
                <option value="">All Cities</option>
                <option value="Karachi">Karachi</option>
                <option value="Lahore">Lahore</option>
                <option value="Islamabad">Islamabad</option>
                <option value="Rawalpindi">Rawalpindi</option>
                <option value="Faisalabad">Faisalabad</option>
                <option value="Multan">Multan</option>
                <option value="Peshawar">Peshawar</option>
                <option value="Quetta">Quetta</option>
              </select>
              <select
                value={searchMode}
                onChange={(e) => setSearchMode(e.target.value)}
                aria-label="Rent or sale"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-blue-600"
              >
                <option value="">Rent or Sale</option>
                <option value="RENT">For Rent</option>
                <option value="SALE">For Sale</option>
              </select>
              <select
                value={searchCategory}
                onChange={(e) => setSearchCategory(e.target.value)}
                aria-label="Property category"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-blue-600"
              >
                <option value="">All Types</option>
                <option value="APARTMENT">Apartment</option>
                <option value="HOUSE">House / Villa</option>
                <option value="COMMERCIAL">Commercial Office</option>
                <option value="RETAIL">Retail Shop</option>
                <option value="SHOWROOM">Showroom</option>
                <option value="PLOT">Residential Plot</option>
                <option value="WAREHOUSE">Warehouse</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
              >
                <Search className="w-4 h-4" />
                Search
              </button>
            </form>

            {/* Quick Key Stats */}
            <div className="grid grid-cols-3 gap-4 pt-2 max-w-md">
              <div>
                <p className="font-display text-2xl font-bold tabular-nums">{totalListings.toLocaleString()}+</p>
                <p className="text-xs text-blue-200">Catalog Listings</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold tabular-nums">10,250+</p>
                <p className="text-xs text-blue-200">Partner Agencies</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold tabular-nums">7</p>
                <p className="text-xs text-blue-200">PK Regions</p>
              </div>
            </div>
          </div>

          {/* Floating 3D Perspective Preview Card */}
          <div className="lg:col-span-5 hidden lg:flex flex-col items-end justify-end">
            <TiltCard3D maxTiltDeg={6} className="w-full max-w-sm rounded-2xl">
              <div className="rounded-2xl border border-white/20 bg-slate-950/45 p-4 backdrop-blur-xl shadow-2xl space-y-3">
                <div className="relative overflow-hidden rounded-xl">
                  <img
                    src={ESTATE_IMAGES.spanishVilla}
                    alt="Modern Spanish Villa in Lahore DHA"
                    className="h-44 w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />
                  <span className="absolute left-3 bottom-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-white">
                    <Box className="w-3.5 h-3.5 text-sky-300" />
                    Live Scroll 3D Skyline
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-white">DHA Phase 5 · Luxury Villa</p>
                    <p className="text-[11px] text-sky-200/90">Scroll down to fly around the city</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('interactive-3d-studio');
                      el?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-500 transition-colors cursor-pointer"
                  >
                    Open 3D
                  </button>
                </div>
              </div>
            </TiltCard3D>
          </div>
        </div>
      </section>

      {/* Interactive 3D Architecture Studio */}
      <section id="interactive-3d-studio" className="mx-auto max-w-7xl px-5 space-y-6">
        <ScrollReveal3D variant="tilt">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                Interactive 3D Studio
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
                Inspect Properties in Live 3D View
              </h2>
            </div>
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-blue-100 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  { id: 'HOUSE', label: 'Modern Villa' },
                  { id: 'APARTMENT', label: 'Sky Tower' },
                  { id: 'COMMERCIAL', label: 'Commercial HQ' },
                  { id: 'PLOT', label: 'Corner Plot' },
                ] as Array<{ id: Estate3DKind; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setShowcaseKind(item.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    showcaseKind === item.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-blue-50 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </ScrollReveal3D>

        <ScrollReveal3D variant="zoom" delayMs={80}>
          <Property3DViewer
            kind={showcaseKind}
            title={
              showcaseKind === 'HOUSE'
                ? 'Modern Cantilevered Luxury Villa'
                : showcaseKind === 'APARTMENT'
                  ? 'Terraced Sky Residences Tower'
                  : showcaseKind === 'COMMERCIAL'
                    ? 'Flagship Glass Commercial HQ'
                    : 'Master-Planned Residential Corner Plot'
            }
            subtitle="Orbit 360° · Switch Day / Golden / Night · Explode Floors"
            heightClass="h-[420px] sm:h-[480px]"
            initialPreset="golden"
          />
        </ScrollReveal3D>
      </section>

      {/* Featured Properties */}
      <section className="mx-auto max-w-7xl px-5 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Featured Listings
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
              Explore Handpicked Properties
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'properties' })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-400"
          >
            Browse all {totalListings.toLocaleString()} listings
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((prop, idx) => {
            const isSaved = savedIds.has(prop.id);
            return (
              <ScrollReveal3D key={prop.id} variant="tilt" delayMs={idx * 65}>
                <TiltCard3D maxTiltDeg={4.5} className="h-full rounded-2xl">
                  <article className="group h-full overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-xs transition-shadow duration-200 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    <div className="relative h-52 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'property', id: prop.id })}
                        className="block h-full w-full text-left"
                      >
                        <img
                          src={prop.imageUrl}
                          alt={prop.title}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </button>
                      <span className="absolute left-3 top-3 rounded-lg bg-blue-700/95 px-2.5 py-1 text-[11px] font-semibold text-white">
                        {prop.listingMode === 'SALE' ? 'For Sale' : prop.listingMode === 'RENT' ? 'For Rent' : 'Rent / Sale'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'property', id: prop.id, view: '3d' })}
                        className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md hover:bg-blue-600 transition-colors cursor-pointer"
                      >
                        <Box className="w-3 h-3 text-sky-300" />
                        3D View
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSave(prop.id)}
                        aria-label={isSaved ? 'Remove from saved' : 'Save property'}
                        className={`absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm transition-colors cursor-pointer ${
                          isSaved ? 'text-rose-600' : 'text-slate-500 hover:text-rose-600'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                    <div className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-lg font-bold text-blue-700 dark:text-blue-400">
                            {prop.listingMode === 'RENT' ? `${formatPkr(prop.monthlyRentPkr)}/mo` : formatPkr(prop.pricePkr)}
                          </p>
                          <button
                            type="button"
                            onClick={() => onNavigate({ page: 'property', id: prop.id })}
                            className="mt-0.5 text-left font-display text-base font-bold text-slate-900 hover:text-blue-700 transition-colors line-clamp-1 dark:text-white dark:hover:text-blue-400 cursor-pointer"
                          >
                            {prop.title}
                          </button>
                        </div>
                      </div>
                      <p className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400">
                        <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="truncate">{prop.colony}, {prop.city}</span>
                      </p>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                        <span>{prop.areaLabel}{prop.bedrooms > 0 ? ` · ${prop.bedrooms} Bed` : ''}</span>
                        <button
                          type="button"
                          onClick={() => onNavigate({ page: 'property', id: prop.id })}
                          className="font-semibold text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
                        >
                          Details &rarr;
                        </button>
                      </div>
                    </div>
                  </article>
                </TiltCard3D>
              </ScrollReveal3D>
            );
          })}
        </div>
      </section>

      {/* Browse by City */}
      <section className="mx-auto max-w-7xl px-5 space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Top Markets
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Search by Major Pakistani City
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CITY_CARDS.map((city, idx) => (
            <ScrollReveal3D key={city.name} variant="rise" delayMs={idx * 55}>
              <TiltCard3D maxTiltDeg={5} className="h-44 rounded-2xl">
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'properties', city: city.name })}
                  className="group relative h-44 w-full overflow-hidden rounded-2xl text-left shadow-sm cursor-pointer"
                >
                  <img
                    src={city.image}
                    alt={city.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-xl font-bold">{city.name}</h3>
                      <span className="rounded-md bg-blue-600/90 px-2 py-0.5 text-[11px] font-semibold">
                        {city.count}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-blue-100/90">{city.subtitle}</p>
                  </div>
                </button>
              </TiltCard3D>
            </ScrollReveal3D>
          ))}
        </div>
      </section>

      {/* Top Agencies Preview */}
      <section className="mx-auto max-w-7xl px-5 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Agency Directory
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
              Verified Real Estate Agencies
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'agencies' })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-400"
          >
            View all 10,250+ agencies
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {agencies.map((ag, idx) => (
            <ScrollReveal3D key={ag.id} variant="tilt" delayMs={idx * 60}>
              <TiltCard3D maxTiltDeg={4} className="h-full rounded-2xl">
                <div className="h-full rounded-2xl border border-blue-100 bg-white p-5 space-y-3 shadow-xs transition-shadow hover:shadow-lg dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'agency', id: ag.id })}
                        className="block truncate text-left font-display text-sm font-bold text-slate-900 hover:text-blue-700 dark:text-white cursor-pointer"
                      >
                        {ag.brandName}
                      </button>
                      <p className="text-xs text-slate-500 truncate">{ag.colony}, {ag.city}</p>
                    </div>
                  </div>
                  <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                    <Phone className="w-3.5 h-3.5" />
                    {ag.phoneMasked}
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs dark:border-slate-800">
                    <span className="text-slate-500">{ag.planTier}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'agency', id: ag.id })}
                      className="font-semibold text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
                    >
                      Contact &rarr;
                    </button>
                  </div>
                </div>
              </TiltCard3D>
            </ScrollReveal3D>
          ))}
        </div>
      </section>

      {/* Account CTA */}
      {!user && (
        <section className="mx-auto max-w-7xl px-5">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-blue-600 px-8 py-12 text-white shadow-lg md:flex-row md:items-center">
            <div className="space-y-2 max-w-xl">
              <h2 className="font-display text-2xl font-bold sm:text-3xl">
                Create Your Free EstateOS Account
              </h2>
              <p className="text-sm text-blue-100">
                Save your favorite properties, keep your session signed in across visits, track direct agency inquiries, and manage scheduled viewings in one place.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Create Free Account
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'map' })}
                className="rounded-xl border border-white/40 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                Explore 3D Satellite Map
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Meet the Founder Spotlight */}
      <section className="mx-auto max-w-7xl px-5 pb-4">
        <ScrollReveal3D variant="zoom">
          <TiltCard3D maxTiltDeg={2.5} className="rounded-3xl">
            <div className="flex flex-col items-center gap-6 rounded-3xl bg-gradient-to-r from-[#0f2b5b] via-[#133b7a] to-blue-700 p-7 text-white shadow-xl md:flex-row md:p-9">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-20_at_12.27.39_AM_0c517b2a.jpeg"
                alt="Muhammad Rizwan — Founder of EstateOS"
                className="h-28 w-24 shrink-0 rounded-2xl border-2 border-white/40 object-cover object-top shadow-xl"
              />
              <div className="flex-1 text-center md:text-left">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-sky-200">
                  Founder, Chief Architect &amp; Sole Developer
                </p>
                <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
                  Muhammad Rizwan
                </h2>
                <p className="mt-2 max-w-2xl text-xs leading-relaxed text-blue-100 sm:text-sm">
                  Every line of code, every security layer, and every workflow behind EstateOS was designed, engineered, and built end to end in Nawabshah, Sindh, Pakistan (QUEST).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'founder' })}
                className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-xs font-extrabold text-blue-950 shadow-md transition hover:bg-sky-50 cursor-pointer"
              >
                <span>Founder / About</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </TiltCard3D>
        </ScrollReveal3D>
      </section>
    </div>
  );
}
