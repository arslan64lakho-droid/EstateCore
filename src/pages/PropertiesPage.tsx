import { useEffect, useState } from 'react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  Heart,
  List,
  MapPin,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatPkr, type PropertyItem } from '../types';
import type { PublicRoute } from '../components/SiteHeader';
import { ScrollReveal3D, TiltCard3D } from '../components/motion/Motion3D';

interface PropertiesPageProps {
  initialCity?: string;
  initialCategory?: string;
  initialMode?: string;
  savedIds: Set<string>;
  onToggleSave: (propertyId: string) => void;
  onNavigate: (route: PublicRoute) => void;
}

const PAGE_SIZE = 24;

export function PropertiesPage({
  initialCity = '',
  initialCategory = '',
  initialMode = '',
  savedIds,
  onToggleSave,
  onNavigate,
}: PropertiesPageProps) {
  const [items, setItems] = useState<PropertyItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [q, setQ] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState(initialCity);
  const [category, setCategory] = useState(initialCategory);
  const [mode, setMode] = useState(initialMode);
  const [minBeds, setMinBeds] = useState('');
  const [sort, setSort] = useState('featured');

  useEffect(() => {
    setCity(initialCity);
    setCategory(initialCategory);
    setMode(initialMode);
    setPage(1);
  }, [initialCity, initialCategory, initialMode]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(PAGE_SIZE));
    params.set('sort', sort);
    if (q.trim()) params.set('q', q.trim());
    if (province) params.set('province', province);
    if (city) params.set('city', city);
    if (category) params.set('category', category);
    if (mode) params.set('mode', mode);
    if (minBeds) params.set('minBeds', minBeds);

    apiRequest<{ items: PropertyItem[]; total: number }>(`/api/public/listings?${params.toString()}`)
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch(() => {
        setItems([]);
        setTotal(0);
      })
      .finally(() => setLoading(false));
  }, [page, q, province, city, category, mode, minBeds, sort]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const resetFilters = () => {
    setQ('');
    setProvince('');
    setCity('');
    setCategory('');
    setMode('');
    setMinBeds('');
    setSort('featured');
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 space-y-6 eos-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Pakistan Property Catalog · DEMO_DATA
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            {total.toLocaleString()} Properties Available
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
              viewMode === 'grid'
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <Grid2x2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="List view"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
              viewMode === 'list'
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="rounded-2xl border border-blue-100 bg-white p-4 shadow-xs space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
            Filter Listings
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="text-blue-700 hover:underline dark:text-blue-400"
          >
            Reset all
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, colony, agency..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <select
            value={province}
            onChange={(e) => {
              setProvince(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="">All Provinces</option>
            <option value="Sindh">Sindh</option>
            <option value="Punjab">Punjab</option>
            <option value="Islamabad Capital Territory">Islamabad CT</option>
            <option value="Khyber Pakhtunkhwa">Khyber Pakhtunkhwa</option>
            <option value="Balochistan">Balochistan</option>
            <option value="Gilgit-Baltistan">Gilgit-Baltistan</option>
            <option value="Azad Jammu & Kashmir">AJK</option>
          </select>
          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="">All Cities</option>
            <option value="Karachi">Karachi</option>
            <option value="Hyderabad">Hyderabad</option>
            <option value="Lahore">Lahore</option>
            <option value="Islamabad">Islamabad</option>
            <option value="Rawalpindi">Rawalpindi</option>
            <option value="Faisalabad">Faisalabad</option>
            <option value="Multan">Multan</option>
            <option value="Peshawar">Peshawar</option>
            <option value="Abbottabad">Abbottabad</option>
            <option value="Quetta">Quetta</option>
            <option value="Gilgit">Gilgit</option>
            <option value="Muzaffarabad">Muzaffarabad</option>
          </select>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="">All Categories</option>
            <option value="APARTMENT">Apartment</option>
            <option value="HOUSE">House / Villa</option>
            <option value="COMMERCIAL">Commercial</option>
            <option value="RETAIL">Retail Shop</option>
            <option value="SHOWROOM">Showroom</option>
            <option value="PLOT">Plot</option>
            <option value="WAREHOUSE">Warehouse</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">All</option>
              <option value="RENT">Rent</option>
              <option value="SALE">Sale</option>
            </select>
            <select
              value={minBeds}
              onChange={(e) => {
                setMinBeds(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Beds</option>
              <option value="2">2+</option>
              <option value="3">3+</option>
              <option value="4">4+</option>
              <option value="5">5+</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
          <span>
            Showing page {page} of {totalPages.toLocaleString()}
          </span>
          <div className="flex items-center gap-2">
            <label htmlFor="sort-select">Sort:</label>
            <select
              id="sort-select"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="featured">Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Newest First</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl bg-blue-50 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-blue-100 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
            No properties matched your filters
          </p>
          <p className="mt-1 text-xs text-slate-500">Try clearing a city, category, or keyword filter.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3'
              : 'space-y-4'
          }
        >
          {items.map((prop, idx) => {
            const isSaved = savedIds.has(prop.id);
            return (
              <ScrollReveal3D key={prop.id} variant="tilt" delayMs={Math.min(idx * 35, 240)}>
                <TiltCard3D maxTiltDeg={viewMode === 'grid' ? 4.2 : 2} className="h-full rounded-2xl">
                  <article
                    className={`group h-full overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-xs transition-shadow hover:shadow-lg dark:border-slate-800 dark:bg-slate-900 ${
                      viewMode === 'list' ? 'flex flex-col sm:flex-row' : ''
                    }`}
                  >
                    <div
                      className={`relative overflow-hidden shrink-0 ${
                        viewMode === 'list' ? 'h-48 sm:h-auto sm:w-64' : 'h-48'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'property', id: prop.id })}
                        className="block h-full w-full"
                      >
                        <img
                          src={prop.imageUrl}
                          alt={prop.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </button>
                      <span className="absolute left-3 top-3 rounded-lg bg-blue-700/95 px-2 py-0.5 text-[10px] font-semibold text-white">
                        {prop.listingMode === 'SALE' ? 'Sale' : prop.listingMode === 'RENT' ? 'Rent' : 'Rent / Sale'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'property', id: prop.id, view: '3d' })}
                        className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-950/75 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-md hover:bg-blue-600 transition-colors cursor-pointer"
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
                    <div className="flex-1 p-4 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                            {prop.category}
                          </span>
                          <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400">
                            DEMO_DATA
                          </span>
                        </div>
                        <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
                          {prop.listingMode === 'RENT' ? `${formatPkr(prop.monthlyRentPkr)}/mo` : formatPkr(prop.pricePkr)}
                        </p>
                        <button
                          type="button"
                          onClick={() => onNavigate({ page: 'property', id: prop.id })}
                          className="text-left font-display text-sm font-bold text-slate-800 hover:text-blue-700 line-clamp-1 dark:text-slate-100 cursor-pointer"
                        >
                          {prop.title}
                        </button>
                        <p className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="truncate">{prop.colony}, {prop.city}</span>
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {prop.areaLabel}
                          {prop.bedrooms > 0 ? ` · ${prop.bedrooms} Bed · ${prop.bathrooms} Bath` : ''}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 text-xs dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => onNavigate({ page: 'agency', id: prop.agencyId })}
                          className="truncate max-w-[65%] text-slate-600 hover:text-blue-700 dark:text-slate-400 cursor-pointer"
                        >
                          {prop.agencyName}
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate({ page: 'property', id: prop.id })}
                          className="font-semibold text-blue-700 hover:underline shrink-0 dark:text-blue-400 cursor-pointer"
                        >
                          View &rarr;
                        </button>
                      </div>
                    </div>
                  </article>
                </TiltCard3D>
              </ScrollReveal3D>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Page {page} of {totalPages.toLocaleString()}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => {
              setPage((p) => Math.min(totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
