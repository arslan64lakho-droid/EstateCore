import { useEffect, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageCircle,
  Phone,
  Search,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AgencyDirectoryItem } from '../types';
import type { PublicRoute } from '../components/SiteHeader';

interface AgenciesPageProps {
  onNavigate: (route: PublicRoute) => void;
}

const PAGE_SIZE = 18;

export function AgenciesPage({ onNavigate }: AgenciesPageProps) {
  const [items, setItems] = useState<AgencyDirectoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [province, setProvince] = useState('');
  const [tier, setTier] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(PAGE_SIZE));
    if (q.trim()) params.set('q', q.trim());
    if (province) params.set('province', province);
    if (tier) params.set('tier', tier);

    apiRequest<{ items: AgencyDirectoryItem[]; total: number }>(`/api/public/agencies?${params.toString()}`)
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch(() => {
        setItems([]);
        setTotal(0);
      })
      .finally(() => setLoading(false));
  }, [page, q, province, tier]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 space-y-6 eos-fade-up">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
          Verified Directory · DEMO_DATA
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
          {total.toLocaleString()} Real Estate Agencies in Pakistan
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Call directly, chat on WhatsApp, open any agency&apos;s full profile, or jump straight to its 3D satellite office location.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-xs sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search agency name, city, colony, license..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>
        <select
          value={province}
          onChange={(e) => {
            setProvince(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
          value={tier}
          onChange={(e) => {
            setTier(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        >
          <option value="">All Tiers</option>
          <option value="ENTERPRISE">Enterprise</option>
          <option value="PRO">Pro</option>
          <option value="STARTER">Starter</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-52 animate-pulse rounded-2xl bg-blue-50 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((ag) => {
            const waDigits = (ag.whatsapp || ag.phoneMasked).replace(/[^\d]/g, '');
            return (
              <div
                key={ag.id}
                className="flex flex-col justify-between rounded-2xl border border-blue-100 bg-white p-5 shadow-xs eos-card-hover space-y-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onNavigate({ page: 'agency', id: ag.id })}
                          className="block truncate text-left font-display text-base font-bold text-slate-900 hover:text-blue-700 dark:text-white dark:hover:text-blue-400"
                        >
                          {ag.brandName}
                        </button>
                        <p className="text-[11px] font-mono text-slate-500">{ag.licenseNo}</p>
                      </div>
                    </div>
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 shrink-0 dark:bg-blue-950/60 dark:text-blue-300">
                      {ag.planTier}
                    </span>
                  </div>

                  <p className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                    <span className="line-clamp-2">{ag.formattedAddress}</span>
                  </p>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                      {ag.phoneMasked}
                    </span>
                    <span className="text-slate-500">
                      {ag.officeHours || 'Mon–Sat · 9am–7pm'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <a
                    href={`tel:${ag.phoneMasked.replace(/\s+/g, '')}`}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 py-2 text-[11px] font-semibold text-white hover:bg-blue-700 transition-colors"
                  >
                    <Phone className="w-3 h-3" />
                    Call
                  </a>
                  <a
                    href={`https://wa.me/${waDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-blue-50 py-2 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 transition-colors dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                  >
                    <MessageCircle className="w-3 h-3" />
                    WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'agency', id: ag.id })}
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors dark:border-slate-700 dark:text-slate-200"
                  >
                    Profile
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            Page {page} of {totalPages.toLocaleString()}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => {
              setPage((p) => Math.min(totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
