import { useEffect, useState } from 'react';
import {
  Calendar,
  Heart,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatPkr, type AccountDashboard, type SessionUser } from '../types';
import type { PublicRoute } from '../components/SiteHeader';

interface AccountPageProps {
  user: SessionUser | null;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onLogout: () => void;
  onToggleSave: (propertyId: string) => void;
  onNavigate: (route: PublicRoute) => void;
}

export function AccountPage({
  user,
  onOpenAuth,
  onLogout,
  onToggleSave,
  onNavigate,
}: AccountPageProps) {
  const [data, setData] = useState<AccountDashboard | null>(null);
  const [tab, setTab] = useState<'saved' | 'inquiries' | 'viewings' | 'profile'>('saved');
  const [loading, setLoading] = useState(false);

  const loadDashboard = () => {
    if (!user) return;
    setLoading(true);
    apiRequest<AccountDashboard>('/api/account/dashboard')
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-20 text-center space-y-5 eos-fade-up">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
          <User className="w-7 h-7" />
        </div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Sign In to Access Your Account
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Create a free regular account or sign in to view your saved properties, track messages sent to agencies, and manage scheduled viewings across visits.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenAuth('register')}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Create Free Account
          </button>
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="rounded-xl border border-blue-200 bg-white px-5 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const isStaff = ['SUPER_ADMIN', 'AGENCY_OWNER', 'PROPERTY_MANAGER', 'LANDLORD', 'MAINTENANCE_STAFF', 'TENANT'].includes(user.role);

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 space-y-6 eos-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white font-display text-lg font-bold">
            {user.fullName.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {user.fullName}
            </h1>
            <p className="text-xs text-slate-500">
              {user.email} · <span className="font-semibold text-blue-700 dark:text-blue-400">{user.role}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isStaff && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'console' })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Open Operations Console
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-blue-100 pb-3 dark:border-slate-800">
        {[
          { key: 'saved' as const, label: `Saved Properties (${data?.savedProperties.length ?? 0})`, icon: Heart },
          { key: 'inquiries' as const, label: `My Inquiries (${data?.inquiries.length ?? 0})`, icon: MessageSquare },
          { key: 'viewings' as const, label: `My Viewings (${data?.viewings.length ?? 0})`, icon: Calendar },
          { key: 'profile' as const, label: 'Account Info', icon: User },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === key
                ? 'bg-blue-600 text-white'
                : 'bg-white border border-blue-100 text-slate-700 hover:bg-blue-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-blue-50 dark:bg-slate-800" />
      ) : tab === 'saved' ? (
        data && data.savedProperties.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.savedProperties.map((prop) => (
              <div
                key={prop.id}
                className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'property', id: prop.id })}
                  className="block w-full"
                >
                  <img src={prop.imageUrl} alt={prop.title} className="h-44 w-full object-cover" />
                </button>
                <div className="p-4 space-y-2">
                  <p className="font-display text-base font-bold text-blue-700 dark:text-blue-400">
                    {prop.listingMode === 'RENT' ? `${formatPkr(prop.monthlyRentPkr)}/mo` : formatPkr(prop.pricePkr)}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'property', id: prop.id })}
                    className="block text-left font-display text-sm font-bold text-slate-900 hover:text-blue-700 line-clamp-1 dark:text-white"
                  >
                    {prop.title}
                  </button>
                  <p className="text-xs text-slate-500">{prop.colony}, {prop.city}</p>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'property', id: prop.id })}
                      className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Open Details &rarr;
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleSave(prop.id);
                        setData((prev) =>
                          prev
                            ? {
                                ...prev,
                                savedProperties: prev.savedProperties.filter((p) => p.id !== prop.id),
                              }
                            : prev
                        );
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-blue-100 bg-white p-10 text-center space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">No saved properties yet</p>
            <p className="text-xs text-slate-500">Tap the heart icon on any listing to save it here.</p>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'properties' })}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Browse Properties
            </button>
          </div>
        )
      ) : tab === 'inquiries' ? (
        data && data.inquiries.length > 0 ? (
          <div className="space-y-3">
            {data.inquiries.map((inq) => (
              <div
                key={inq.id}
                className="rounded-2xl border border-blue-100 bg-white p-5 space-y-2 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {inq.agencyName}
                    </p>
                    {inq.propertyTitle && (
                      <p className="text-xs text-blue-700 dark:text-blue-400">{inq.propertyTitle}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      {inq.channel}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {inq.status}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{inq.message}</p>
                <p className="text-[11px] font-mono text-slate-400">
                  Agency Phone: {inq.agencyPhone} · Sent {new Date(inq.createdAt).toLocaleDateString()}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-blue-100 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            You haven&apos;t sent any inquiries yet. Open any property or agency to message them directly.
          </div>
        )
      ) : tab === 'viewings' ? (
        data && data.viewings.length > 0 ? (
          <div className="space-y-3">
            {data.viewings.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {v.propertyTitle}
                  </p>
                  <p className="text-xs text-slate-500">
                    {v.city} · Preferred Date: {v.preferredDate}
                  </p>
                </div>
                <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  {v.status}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-blue-100 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            No scheduled viewings yet. Open any property and click &ldquo;Book Viewing&rdquo;.
          </div>
        )
      ) : (
        <div className="rounded-2xl border border-blue-100 bg-white p-6 space-y-3 max-w-xl dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Profile Details
          </h3>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <dt className="text-slate-500">Full Name</dt>
            <dd className="font-semibold text-slate-900 dark:text-white">{user.fullName}</dd>
            <dt className="text-slate-500">Email</dt>
            <dd className="font-semibold text-slate-900 dark:text-white">{user.email}</dd>
            <dt className="text-slate-500">Account Role</dt>
            <dd className="font-semibold text-blue-700 dark:text-blue-400">{user.role}</dd>
            <dt className="text-slate-500">Workspace</dt>
            <dd className="font-semibold text-slate-900 dark:text-white">{user.agencyName}</dd>
          </dl>
          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
            Your login session is securely persisted with an HttpOnly cookie when &ldquo;Keep me signed in&rdquo; is enabled.
          </p>
        </div>
      )}
    </div>
  );
}
