import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  MapPin,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { BuyerItem } from '../types';

interface BuyersPageProps {
  onOpenBuyer: (buyerId: string) => void;
  onOpenStudio?: () => void;
}

const SOURCE_BADGES: Record<string, string> = {
  TIKTOK: 'bg-slate-900 text-white',
  YOUTUBE: 'bg-red-50 text-red-700 border border-red-200',
  GOOGLE: 'bg-blue-50 text-blue-700 border border-blue-200',
  WEB: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  FACEBOOK: 'bg-sky-50 text-sky-700 border border-sky-200',
  INSTAGRAM: 'bg-pink-50 text-pink-700 border border-pink-200',
  DIRECT: 'bg-slate-100 text-slate-700 border border-slate-200',
  CAMPAIGN: 'bg-amber-50 text-amber-800 border border-amber-200',
  REFERRAL: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
};

const KYC_BADGES: Record<string, string> = {
  VERIFIED: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  PENDING: 'bg-amber-50 text-amber-800 border border-amber-200',
  FLAGGED: 'bg-red-50 text-red-700 border border-red-200',
  REJECTED: 'bg-slate-100 text-slate-600 border border-slate-200',
};

function formatPkr(amount: number): string {
  if (amount >= 10_000_000) return `PKR ${(amount / 10_000_000).toFixed(2)} Cr`;
  if (amount >= 100_000) return `PKR ${(amount / 100_000).toFixed(1)} Lac`;
  return `PKR ${amount.toLocaleString('en-PK')}`;
}

export function BuyersPage({ onOpenBuyer, onOpenStudio }: BuyersPageProps) {
  const { user, isSuperAdmin, isBuyer } = useAuth();
  const [items, setItems] = useState<BuyerItem[]>([]);
  const [summary, setSummary] = useState({
    totalBuyers: 0,
    totalTransactions: 0,
    totalVolumePkr: 0,
    verifiedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [kycFilter, setKycFilter] = useState('ALL');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (cityFilter !== 'ALL') params.set('city', cityFilter);
    if (sourceFilter !== 'ALL') params.set('sourcePlatform', sourceFilter);
    if (kycFilter !== 'ALL') params.set('kycStatus', kycFilter);

    setLoading(true);
    apiRequest<{
      items: BuyerItem[];
      summary: {
        totalBuyers: number;
        totalTransactions: number;
        totalVolumePkr: number;
        verifiedCount: number;
      };
    }>(`/api/buyers?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setSummary(res.summary);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not load Buyer Vault.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, cityFilter, sourceFilter, kycFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
            <ShieldCheck className="w-4 h-4" />
            Buyer Ownership Vault
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            {isBuyer
              ? 'My Property Purchases & Ownership'
              : isSuperAdmin
                ? 'Cross-Agency Buyer Accounts & Ledger'
                : 'Agency Buyer Accounts & Deals'}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            {isBuyer
              ? 'Your isolated ownership vault displaying verified reservations, purchase deeds, payment receipts, and audit history.'
              : `Scoped to ${user?.agencyName || 'your authorized workspace'}. Buyers only see their own deals; agencies only see linked transactions.`}
          </p>
        </div>

        {isSuperAdmin && onOpenStudio && (
          <button
            type="button"
            onClick={onOpenStudio}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold shadow-sm cursor-pointer shrink-0"
          >
            Open Admin Studio
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{isBuyer ? 'Buyer Profile' : 'Buyer Accounts'}</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{summary.totalBuyers}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Ownership Deals</span>
            <FileText className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{summary.totalTransactions}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Deal Volume</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {formatPkr(summary.totalVolumePkr)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>KYC Verified</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{summary.verifiedCount}</div>
        </div>
      </div>

      {/* Filters (Staff / Super Admin) */}
      {!isBuyer && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search buyer name, email, property, reference #…"
              className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="ALL">All Cities</option>
            <option value="Karachi">Karachi</option>
            <option value="Lahore">Lahore</option>
            <option value="Islamabad">Islamabad</option>
            <option value="Rawalpindi">Rawalpindi</option>
            <option value="Quetta">Quetta</option>
            <option value="Sialkot">Sialkot</option>
            <option value="Peshawar">Peshawar</option>
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="ALL">All Sources</option>
            <option value="TIKTOK">TikTok</option>
            <option value="YOUTUBE">YouTube</option>
            <option value="GOOGLE">Google</option>
            <option value="WEB">Web</option>
            <option value="FACEBOOK">Facebook</option>
            <option value="INSTAGRAM">Instagram</option>
            <option value="DIRECT">Direct</option>
          </select>
          <select
            value={kycFilter}
            onChange={(e) => setKycFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="ALL">All KYC Status</option>
            <option value="VERIFIED">Verified</option>
            <option value="PENDING">Pending</option>
            <option value="FLAGGED">Flagged</option>
          </select>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Buyer List Table / Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-900">No ownership records found</h3>
            <p className="text-sm text-slate-500 mt-1">
              {isBuyer
                ? 'Reserve or purchase a property from any listing page to create your verified ownership ledger.'
                : 'Try adjusting your search or attribution filters.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">Buyer</th>
                  <th className="py-3.5 px-4">Agency &amp; Latest Property</th>
                  <th className="py-3.5 px-4">Location</th>
                  <th className="py-3.5 px-4">Source</th>
                  <th className="py-3.5 px-4">Total Value</th>
                  <th className="py-3.5 px-4">KYC</th>
                  <th className="py-3.5 px-4 text-right">Vault</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {items.map((buyer) => (
                  <tr
                    key={buyer.id}
                    onClick={() => onOpenBuyer(buyer.id)}
                    className="hover:bg-blue-50/40 transition-colors cursor-pointer"
                  >
                    <td className="py-4 px-4">
                      <div className="font-semibold text-slate-900">{buyer.fullName}</div>
                      <div className="text-xs text-slate-500">{buyer.email}</div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="font-medium text-slate-800">{buyer.primaryAgencyName}</div>
                      <div className="text-xs text-slate-500 truncate max-w-[240px]">
                        {buyer.latestPropertyTitle || 'No deals yet'} · {buyer.dealsCount ?? 0} deal(s)
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="inline-flex items-center gap-1 text-slate-700 text-xs">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {buyer.city}
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                          SOURCE_BADGES[buyer.sourcePlatform] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {buyer.sourcePlatform}
                      </span>
                    </td>
                    <td className="py-4 px-4 font-semibold text-slate-900">
                      {formatPkr(buyer.totalSpentPkr)}
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                          KYC_BADGES[buyer.kycStatus] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {buyer.kycStatus}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                        Inspect
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
