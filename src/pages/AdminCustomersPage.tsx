import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Mail, MapPin, Phone, RefreshCw, Search, ShieldAlert, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AdminSubNav } from '../components/AdminSubNav';
import { apiRequest } from '../lib/api';
import { formatTimestamp, listAllUsers } from '../lib/firestoreService';
import type { AdminUserItem } from '../types';

interface AdminCustomersPageProps {
  onNavigate: (hash: string) => void;
}

interface UnifiedCustomerRow {
  key: string;
  fullName: string;
  email: string;
  phoneDisplay: string;
  city: string;
  role: string;
  provider: 'Google (Cloud)' | 'Email / Backend';
  source: 'Cloud Database' | 'Session Server';
  joinedAt: string;
}

export const AdminCustomersPage: React.FC<AdminCustomersPageProps> = ({ onNavigate }) => {
  const { isSuperAdmin, firebaseUid } = useAuth();
  const [rows, setRows] = useState<UnifiedCustomerRow[]>([]);
  const [queryText, setQueryText] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'CUSTOMER' | 'AGENCY_OWNER' | 'SUPER_ADMIN'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCustomers = async () => {
    setLoading(true);
    setError(null);
    try {
      const merged = new Map<string, UnifiedCustomerRow>();

      // 1. Load real Google/Cloud users from Firestore when signed in via Firebase
      if (firebaseUid) {
        try {
          const cloudUsers = await listAllUsers();
          for (const u of cloudUsers) {
            const emailKey = u.email.toLowerCase();
            merged.set(emailKey, {
              key: `fb-${u.uid}`,
              fullName: u.fullName,
              email: u.email,
              phoneDisplay: u.phone ? `${u.countryCode ? `${u.countryCode} ` : ''}${u.phone}` : 'Not provided',
              city: u.city || 'Not specified',
              role: u.role,
              provider: u.authProvider === 'google' ? 'Google (Cloud)' : 'Email / Backend',
              source: 'Cloud Database',
              joinedAt: formatTimestamp(u.createdAt),
            });
          }
        } catch (err) {
          console.error('Firestore users fetch skipped:', err);
        }
      }

      // 2. Merge Express backend registered users (email/password signups & demo accounts)
      try {
        const res = await apiRequest<{ users: AdminUserItem[] }>('/api/admin/users');
        for (const u of res.users) {
          const emailKey = u.email.toLowerCase();
          if (!merged.has(emailKey)) {
            merged.set(emailKey, {
              key: `srv-${u.id}`,
              fullName: u.fullName,
              email: u.email,
              phoneDisplay: u.phoneMasked || 'Not provided',
              city: 'Pakistan',
              role: u.role,
              provider: 'Email / Backend',
              source: 'Session Server',
              joinedAt: 'Active Account',
            });
          }
        }
      } catch (err) {
        if (merged.size === 0) {
          setError(err instanceof Error ? err.message : 'Could not load registered customers.');
        }
      }

      setRows(Array.from(merged.values()));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) loadCustomers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, firebaseUid]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return rows.filter((r) => {
      if (roleFilter !== 'ALL' && r.role !== roleFilter) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phoneDisplay.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q)
      );
    });
  }, [rows, queryText, roleFilter]);

  if (!isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-red-200 bg-white p-10 shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">Super Admin Access Only</h1>
          <p className="mt-2 text-sm text-slate-600">
            Customer account records are strictly isolated for Super Admin verification.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <AdminSubNav active="customers" onNavigate={onNavigate} />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
            <Users className="h-6 w-6 text-blue-700" />
            <span>Registered Customers &amp; Signups</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Every client who signs up via Google or Email appears here with full contact details.
          </p>
        </div>
        <button
          type="button"
          onClick={loadCustomers}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh List
        </button>
      </div>

      {!firebaseUid && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Tip: Sign in with your Google account (<span className="font-mono font-bold">brahu008@gmail.com</span>) to also sync live cloud signups from Firestore.
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search by customer name, email, phone, or city..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
        >
          <option value="ALL">All Roles ({rows.length})</option>
          <option value="CUSTOMER">Buyers / Customers</option>
          <option value="AGENCY_OWNER">Approved Agencies</option>
          <option value="SUPER_ADMIN">Super Admins</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-700" />
            Loading customer signups…
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-500">
            No matching customer accounts found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5">Contact</th>
                  <th className="px-5 py-3.5">City</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Source</th>
                  <th className="px-5 py-3.5">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((row) => (
                  <tr key={row.key} className="hover:bg-blue-50/40">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{row.fullName}</div>
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <Mail className="h-3 w-3" /> {row.email}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Phone className="h-3 w-3 text-slate-400" /> {row.phoneDisplay}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-slate-400" /> {row.city}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          row.role === 'SUPER_ADMIN'
                            ? 'bg-indigo-100 text-indigo-800'
                            : row.role === 'AGENCY_OWNER'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {row.role.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-medium text-slate-600">{row.provider}</td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">{row.joinedAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
