import { useMemo, useState } from 'react';
import { Calendar, Moon, Search, Sun, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ESTATE_IMAGES } from '../lib/images';
import type { GeographyProvince, PropertyItem, SessionUser } from '../types';
import { formatPkr } from '../types';
import { OwnerProfileCard } from './OwnerProfileCard';
import { PakistanMapExplorer } from './PakistanMapExplorer';
import { SafePropertyImage } from './ui/SafePropertyImage';

interface PublicPortalProps {
  listings: PropertyItem[];
  geography: GeographyProvince[];
  user: SessionUser | null;
  darkMode: boolean;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onEnterConsole: () => void;
}

const CATEGORIES = ['ALL', 'APARTMENT', 'HOUSE', 'COMMERCIAL', 'RETAIL', 'WAREHOUSE', 'SHOWROOM', 'PLOT'] as const;

export function PublicPortal({
  listings,
  geography,
  user,
  darkMode,
  onToggleTheme,
  onOpenAuth,
  onEnterConsole,
}: PublicPortalProps) {
  const [search, setSearch] = useState('');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState<'ALL' | 'RENT' | 'SALE'>('ALL');
  const [selectedMapId, setSelectedMapId] = useState<string | null>(listings[0]?.id ?? null);

  // Viewing modal state
  const [viewingTarget, setViewingTarget] = useState<{
    property: PropertyItem;
    pin?: { lat: number; lng: number };
  } | null>(null);
  const [visitorName, setVisitorName] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [preferredDate, setPreferredDate] = useState('2026-12-26');
  const [notes, setNotes] = useState('');
  const [viewingBusy, setViewingBusy] = useState(false);
  const [viewingSuccess, setViewingSuccess] = useState<string | null>(null);
  const [viewingError, setViewingError] = useState('');

  const availableCities = useMemo(() => {
    if (!provinceFilter) return geography.flatMap((p) => p.cities);
    return geography.find((p) => p.name === provinceFilter)?.cities ?? [];
  }, [geography, provinceFilter]);

  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      if (provinceFilter && item.province !== provinceFilter) return false;
      if (cityFilter && item.city !== cityFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (modeFilter !== 'ALL' && item.listingMode !== modeFilter && item.listingMode !== 'BOTH') return false;
      if (
        search &&
        !`${item.title} ${item.city} ${item.colony} ${item.agencyName} ${item.unitLabel}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [listings, provinceFilter, cityFilter, categoryFilter, modeFilter, search]);

  const handleViewingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingTarget) return;
    setViewingBusy(true);
    setViewingError('');
    setViewingSuccess(null);
    try {
      const res = await apiRequest<{ id: string; visitorPhoneMasked: string }>('/api/public/viewings', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: viewingTarget.property.id,
          visitorName,
          visitorEmail,
          visitorPhone,
          preferredDate,
          pinLatitude: viewingTarget.pin?.lat ?? viewingTarget.property.latitude,
          pinLongitude: viewingTarget.pin?.lng ?? viewingTarget.property.longitude,
          notes,
        }),
      });
      setViewingSuccess(
        `Viewing requested (Ref: ${res.id}). Phone masked as ${res.visitorPhoneMasked} for privacy.`
      );
      setVisitorName('');
      setVisitorEmail('');
      setVisitorPhone('');
      setNotes('');
    } catch (err) {
      setViewingError(err instanceof Error ? err.message : 'Unable to submit viewing request.');
    } finally {
      setViewingBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-slate-900 dark:bg-[#0B1220] dark:text-slate-100">
      {/* Top Bar Contract: 3 zones strictly (Brand wordmark — 4 single-line links — 1 primary action) */}
      <header className="sticky top-0 z-30 border-b border-blue-100 bg-white/95 backdrop-blur-sm dark:border-slate-800/90 dark:bg-[#0B1220]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            EstateOS
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#listings" className="hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0">
              Listings
            </a>
            <a href="#map" className="hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0">
              Map Explorer
            </a>
            <a href="#geography" className="hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0">
              Geography
            </a>
            <a href="#architecture" className="hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0">
              Architecture
            </a>
          </nav>

          <button
            type="button"
            onClick={user ? onEnterConsole : onOpenAuth}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-500"
          >
            {user ? 'Open Console' : 'Sign In'}
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="mx-auto max-w-7xl px-6 pt-12 pb-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center eos-fade-up">
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                  Pakistan Multi-Tenant Property Operations
                </p>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Toggle light and dark theme"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {darkMode ? 'Light' : 'Dark'}
                </button>
              </div>

              <h1
                className="mt-4 font-display font-bold tracking-tight text-slate-950 dark:text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
              >
                Unified Leasing, Ledgers, and Portfolio Control for Pakistan.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
                Built for multi-branch agencies across Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, and beyond. Enforce tenant-isolated operations, append-only PKR rent ledgers, geospatial routing, and approval-gated AI workflows in one platform.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={user ? onEnterConsole : onOpenAuth}
                  className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-500"
                >
                  {user ? 'Go to Operations Console' : 'Launch Demo Console'}
                </button>
                <a
                  href="#listings"
                  className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Browse Verified Listings
                </a>
              </div>

              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                Demo sandbox · All seeded records carry <span className="font-mono">DEMO_DATA</span> / <span className="font-mono">is_synthetic: true</span> attribution.
              </p>
            </div>

            <div className="lg:col-span-6 flex eos-fade-up-delay-1">
              <div className="w-full overflow-hidden rounded-2xl border border-blue-100 shadow-sm dark:border-slate-800">
                <SafePropertyImage
                  src={ESTATE_IMAGES.khiApartment}
                  alt="Sea-facing apartment overlooking Clifton coastline in Karachi at golden hour"
                  category="APARTMENT"
                  aspectClass="aspect-[16/10] lg:aspect-auto lg:h-full"
                  enableLightbox
                  caption="Ocean View Tower — Apt 14B · Clifton Block 4, Karachi"
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-column proof strip directly below hero */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-b border-blue-100 py-6 dark:border-slate-800 eos-fade-up-delay-2">
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                10,250+
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Synthetic agencies ready for scale tests
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                7 Regions
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Provinces, ICT, Gilgit-Baltistan &amp; AJK
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                1,120
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Smart catalog media manifest entries
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                6 Roles
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Strict RBAC &amp; cross-agency 404 isolation
              </p>
            </div>
          </div>
        </section>

        {/* Public Property Listings */}
        <section id="listings" className="mx-auto max-w-7xl px-6 py-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Featured Portfolio Listings
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Filter across provinces, cities, categories, and rent or sale inventory.
              </p>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800/80 self-start">
              {(['ALL', 'RENT', 'SALE'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModeFilter(m)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    modeFilter === m
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {m === 'ALL' ? 'All Modes' : m === 'RENT' ? 'For Rent' : 'For Sale'}
                </button>
              ))}
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, colony, agency..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              value={provinceFilter}
              onChange={(e) => {
                setProvinceFilter(e.target.value);
                setCityFilter('');
              }}
              aria-label="Filter by province"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">All Provinces &amp; Regions</option>
              {geography.map((p) => (
                <option key={p.code} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              aria-label="Filter by city"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">All Cities</option>
              {availableCities.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by property category"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? 'All Property Types' : c}
                </option>
              ))}
            </select>
          </div>

          {filteredListings.length === 0 ? (
            <div className="mt-8 rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No listings match these filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setProvinceFilter('');
                  setCityFilter('');
                  setCategoryFilter('ALL');
                  setModeFilter('ALL');
                }}
                className="mt-3 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
              >
                Reset all filters
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredListings.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-blue-100 bg-white eos-card-hover hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-700"
                >
                  <SafePropertyImage
                    src={item.imageUrl}
                    alt={item.title}
                    category={item.category}
                    aspectClass="aspect-[4/3]"
                    enableLightbox
                    caption={`${item.title} · ${item.colony}, ${item.city}`}
                  />
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{item.city}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.colony}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                    </div>

                    <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {item.unitLabel} · {item.areaLabel}
                    </p>

                    <p className="mt-3 font-mono text-base font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                      {item.listingMode === 'SALE'
                        ? formatPkr(item.pricePkr)
                        : `${formatPkr(item.monthlyRentPkr)}/mo`}
                    </p>

                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                      {item.agencyName} · {item.highlightNote}
                    </p>

                    <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-slate-200/80 dark:border-slate-800">
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {item.isSynthetic ? 'DEMO_DATA' : 'VERIFIED'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewingTarget({ property: item })}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        Book Viewing
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Interactive Geospatial Map Section */}
        <section id="map" className="mx-auto max-w-7xl px-6 py-12 border-t border-slate-200 dark:border-slate-800">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Location Intelligence &amp; Map Explorer
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Inspect property coordinates, drop custom viewing pins, and open route directions with clean offline resilience.
            </p>
          </div>

          <PakistanMapExplorer
            listings={filteredListings.length ? filteredListings : listings}
            selectedId={selectedMapId}
            onSelect={(p) => setSelectedMapId(p.id)}
            onRequestViewing={(property, pin) => setViewingTarget({ property, pin })}
          />
        </section>

        {/* Pakistan Geography Hierarchy */}
        <section id="geography" className="mx-auto max-w-7xl px-6 py-12 border-t border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Structured Pakistan Geography
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Normalized Province &rarr; City / District &rarr; Colony / Sector / Phase hierarchy backing both listings and 10,000+ agency scaling.
          </p>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {geography.map((prov) => (
              <div
                key={prov.code}
                className="rounded-xl border border-blue-100 bg-white p-5 eos-card-hover hover:border-blue-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {prov.name}
                  </h3>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{prov.code}</span>
                </div>

                <div className="mt-4 space-y-3">
                  {prov.cities.map((c) => (
                    <div key={c.name} className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => {
                          setProvinceFilter(prov.name);
                          setCityFilter(c.name);
                          document.getElementById('listings')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-400"
                      >
                        {c.name}
                      </button>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {c.colonies.map((col) => col.name).join(' · ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Architecture, Security & Founder Profile */}
        <section id="architecture" className="mx-auto max-w-7xl px-6 py-12 border-t border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Platform Architecture &amp; Safeguards
              </h2>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    01. Strict Multi-Tenant Isolation
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Every business table is keyed by <span className="font-mono">agency_id</span>. Session claims determine tenant scope on the server, returning <span className="font-mono">404</span> on cross-agency record lookups.
                  </p>
                </div>
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    02. Append-Only Financial Ledger
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Direct balance edits are blocked by design and PostgreSQL trigger. Every rent invoice, payment, deposit, commission, repair expense, and payout is an immutable ledger entry.
                  </p>
                </div>
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    03. Privacy-Safe Ingestion &amp; Masking
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    CSV/JSON bulk imports validate fields with Zod, deduplicate entries, normalize Pakistani phone formats, and mask CNIC/NTN identifiers before storage.
                  </p>
                </div>
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    04. Human-in-the-Loop AI Copilot
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Drafts reminders and triages repairs via server-side Gemini calls, while requiring explicit Owner confirmation modals before lease terminations, waivers, or payouts.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4">
              <OwnerProfileCard />
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-blue-100 bg-white dark:border-slate-800 dark:bg-[#0B1220]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-slate-900 dark:text-white">EstateOS</span>
            <span aria-hidden="true">·</span>
            <span>Pakistan Property Operations Platform</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#listings" className="hover:text-slate-900 dark:hover:text-white">Listings</a>
            <a href="#map" className="hover:text-slate-900 dark:hover:text-white">Map</a>
            <a href="#architecture" className="hover:text-slate-900 dark:hover:text-white">Security</a>
            <button type="button" onClick={user ? onEnterConsole : onOpenAuth} className="hover:text-slate-900 dark:hover:text-white">
              {user ? 'Operations Console' : 'Sign In'}
            </button>
          </div>
        </div>
      </footer>

      {/* Public Viewing Inquiry Modal */}
      {viewingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => {
            setViewingTarget(null);
            setViewingSuccess(null);
            setViewingError('');
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Request property viewing"
        >
          <div
            className="w-full max-w-md rounded-xl border border-blue-100 bg-white p-6 shadow-xl eos-scale-in dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                  Schedule Viewing
                </p>
                <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {viewingTarget.property.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {viewingTarget.property.colony}, {viewingTarget.property.city}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewingTarget(null);
                  setViewingSuccess(null);
                  setViewingError('');
                }}
                aria-label="Close viewing modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-blue-50 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {viewingTarget.pin && (
              <p className="mt-3 rounded-lg bg-blue-50 px-3 py-1.5 font-mono text-[11px] tabular-nums text-blue-800 dark:bg-slate-800 dark:text-blue-300">
                Pin attached: {viewingTarget.pin.lat}, {viewingTarget.pin.lng}
              </p>
            )}

            <form onSubmit={handleViewingSubmit} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <input
                type="email"
                required
                value={visitorEmail}
                onChange={(e) => setVisitorEmail(e.target.value)}
                placeholder="Email address"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <input
                type="tel"
                required
                value={visitorPhone}
                onChange={(e) => setVisitorPhone(e.target.value)}
                placeholder="Pakistan phone (e.g. +92 300 0000000)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <input
                type="date"
                required
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional preferences (time of day, parking, etc.)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />

              {viewingError && (
                <p className="text-xs text-red-600 dark:text-red-400">{viewingError}</p>
              )}
              {viewingSuccess && (
                <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                  {viewingSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={viewingBusy}
                className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
              >
                {viewingBusy ? 'Submitting...' : 'Submit Viewing Request'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
