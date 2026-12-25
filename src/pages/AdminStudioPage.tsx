import React, { useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Building2,
  CheckCircle2,
  Edit3,
  Globe,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { AdminSubNav } from '../components/AdminSubNav';
import { LocationPickerMap, type PickedLocation } from '../components/LocationPickerMap';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type {
  ActiveSessionItem,
  AdminUserItem,
  AuditLogItem,
  BuyerItem,
  PropertyItem,
  PropertyTransactionItem,
  SourcePlatform,
} from '../types';

type StudioTab = 'properties' | 'agencies' | 'buyers' | 'access';

interface AdminAgencyItem {
  id: string;
  agencyCode: string;
  brandName: string;
  licenseNo: string;
  phoneMasked: string;
  planTier: 'STARTER' | 'PRO' | 'ENTERPRISE';
  commissionPct: number;
  province: string;
  city: string;
  colony: string;
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED';
  dealsCount: number;
  propertiesCount: number;
  buyersCount: number;
}

interface AdminBuyerIntel extends BuyerItem {
  transactions: PropertyTransactionItem[];
}

interface AdminStudioPageProps {
  onOpenBuyer: (buyerId: string) => void;
  onNavigate?: (hash: string) => void;
}

const DEFAULT_LOC: PickedLocation = {
  lat: 24.8138,
  lng: 67.0299,
  placeId: 'ChIJ-demo-clifton-blk4',
  formattedAddress: 'Clifton Block 4, Karachi, Sindh',
  city: 'Karachi',
  province: 'Sindh',
};

function formatPkr(amount: number): string {
  if (amount >= 10_000_000) return `PKR ${(amount / 10_000_000).toFixed(2)} Cr`;
  if (amount >= 100_000) return `PKR ${(amount / 100_000).toFixed(1)} Lac`;
  return `PKR ${amount.toLocaleString('en-PK')}`;
}

export function AdminStudioPage({ onOpenBuyer, onNavigate }: AdminStudioPageProps) {
  const { user, isSuperAdmin } = useAuth();
  const [tab, setTab] = useState<StudioTab>('properties');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [overview, setOverview] = useState<{
    counts: Record<string, number>;
    sourceBreakdown: Array<{ platform: string; count: number }>;
  } | null>(null);

  // Properties state
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [agencies, setAgencies] = useState<AdminAgencyItem[]>([]);
  const [editingPropId, setEditingPropId] = useState<string | null>(null);
  const [propForm, setPropForm] = useState({
    title: '',
    unitLabel: '',
    category: 'APARTMENT',
    listingMode: 'SALE',
    pricePkr: '45000000',
    areaLabel: '2,200 sq ft',
    bedrooms: '3',
    bathrooms: '3',
    province: 'Sindh',
    city: 'Karachi',
    colony: 'Clifton Block 4',
    agencyId: 'ag-khi-001',
    status: 'LISTED',
    imageUrl: '',
    description: '',
  });
  const [pickedLoc, setPickedLoc] = useState<PickedLocation>(DEFAULT_LOC);

  // Agencies state
  const [agencyForm, setAgencyForm] = useState({
    brandName: '',
    licenseNo: '',
    phoneMasked: '+92 21 3500 0000',
    planTier: 'PRO',
    commissionPct: '4.5',
    province: 'Sindh',
    city: 'Karachi',
    colony: 'Clifton Block 4',
    status: 'ACTIVE',
  });

  // Buyers intelligence state
  const [buyers, setBuyers] = useState<AdminBuyerIntel[]>([]);
  const [buyerQ, setBuyerQ] = useState('');
  const [buyerAgencyFilter, setBuyerAgencyFilter] = useState('ALL');
  const [buyerSourceFilter, setBuyerSourceFilter] = useState('ALL');
  const [buyerCityFilter, setBuyerCityFilter] = useState('ALL');
  const [selectedBuyer, setSelectedBuyer] = useState<AdminBuyerIntel | null>(null);

  // Access & Governance state
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  // Confirmation modal state
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
    action: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const notify = (kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  const loadAllStudioData = async () => {
    try {
      const [ov, propsRes, agRes, buyerRes, usersRes, sessRes, audRes] = await Promise.all([
        apiRequest<{ counts: Record<string, number>; sourceBreakdown: Array<{ platform: string; count: number }> }>('/api/admin/overview'),
        apiRequest<{ items: PropertyItem[] }>('/api/properties'),
        apiRequest<{ items: AdminAgencyItem[] }>('/api/admin/agencies'),
        apiRequest<{ items: AdminBuyerIntel[] }>('/api/admin/buyers'),
        apiRequest<{ items: AdminUserItem[] }>('/api/admin/users'),
        apiRequest<{ items: ActiveSessionItem[] }>('/api/admin/sessions'),
        apiRequest<{ items: AuditLogItem[] }>('/api/admin/audit-logs'),
      ]);
      setOverview(ov);
      setProperties(propsRes.items);
      setAgencies(agRes.items);
      setBuyers(buyerRes.items);
      setUsers(usersRes.items);
      setSessions(sessRes.items);
      setAuditLogs(audRes.items);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load Studio data.');
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      loadAllStudioData();
    }
  }, [isSuperAdmin]);

  // Hard client-side guard (in addition to HTTP 403 server guard on every /api/admin/* route)
  if (!isSuperAdmin) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-2xl border border-red-200 p-10 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">403 — Super Admin Access Only</h1>
          <p className="text-sm text-slate-600 mt-2">
            Your current role ({user?.role?.replace(/_/g, ' ') || 'Guest'}) is not authorized to
            open the isolated Super Admin Control Studio.
          </p>
        </div>
      </div>
    );
  }

  const runConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.action();
      setConfirmState(null);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setConfirmBusy(false);
    }
  };

  // --- Property Handlers ---
  const handleSaveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...propForm,
        pricePkr: Number(propForm.pricePkr),
        bedrooms: Number(propForm.bedrooms),
        bathrooms: Number(propForm.bathrooms),
        latitude: pickedLoc.lat,
        longitude: pickedLoc.lng,
        placeId: pickedLoc.placeId,
        formattedAddress: pickedLoc.formattedAddress,
        imageUrl: propForm.imageUrl.trim() || undefined,
      };
      if (editingPropId) {
        await apiRequest(`/api/admin/properties/${encodeURIComponent(editingPropId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('ok', 'Property updated and logged to audit trail.');
      } else {
        await apiRequest('/api/admin/properties', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('ok', 'New property published with Google Maps pin.');
      }
      setEditingPropId(null);
      setPropForm({
        ...propForm,
        title: '',
        unitLabel: '',
        description: '',
        imageUrl: '',
      });
      await loadAllStudioData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save property.');
    }
  };

  const startEditProperty = (p: PropertyItem) => {
    setEditingPropId(p.id);
    setPropForm({
      title: p.title,
      unitLabel: p.unitLabel,
      category: p.category,
      listingMode: p.listingMode,
      pricePkr: String(p.pricePkr),
      areaLabel: p.areaLabel,
      bedrooms: String(p.bedrooms),
      bathrooms: String(p.bathrooms),
      province: p.province,
      city: p.city,
      colony: p.colony,
      agencyId: p.agencyId,
      status: p.status,
      imageUrl: p.imageUrl || '',
      description: p.description || '',
    });
    setPickedLoc({
      lat: p.latitude,
      lng: p.longitude,
      placeId: p.placeId || '',
      formattedAddress: p.formattedAddress,
      city: p.city,
      province: p.province,
    });
  };

  const filteredBuyers = buyers.filter((b) => {
    if (buyerAgencyFilter !== 'ALL' && b.primaryAgencyId !== buyerAgencyFilter) return false;
    if (buyerSourceFilter !== 'ALL' && b.sourcePlatform !== buyerSourceFilter) return false;
    if (buyerCityFilter !== 'ALL' && b.city !== buyerCityFilter) return false;
    if (buyerQ.trim()) {
      const hay = `${b.fullName} ${b.email} ${b.city} ${b.primaryAgencyName}`.toLowerCase();
      if (!hay.includes(buyerQ.trim().toLowerCase())) return false;
    }
    return true;
  });

  // --- Agency Handlers ---
  const handleCreateAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/agencies', {
        method: 'POST',
        body: JSON.stringify({
          ...agencyForm,
          commissionPct: Number(agencyForm.commissionPct),
        }),
      });
      notify('ok', `Agency "${agencyForm.brandName}" created.`);
      setAgencyForm({ ...agencyForm, brandName: '', licenseNo: '' });
      await loadAllStudioData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not create agency.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <AdminSubNav
        active="studio"
        onNavigate={onNavigate || ((hash) => { window.location.hash = hash; })}
      />
      {/* Studio Banner */}
      <div className="bg-[#0f2b5b] text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-blue-200">
            <ShieldCheck className="w-4 h-4" />
            Isolated Super Admin Control Studio
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">Platform Command Center</h1>
          <p className="text-sm text-blue-100 mt-1">
            Server-verified control workspace for properties, Google Maps pinning, agencies, buyer
            attribution intelligence, and session governance.
          </p>
        </div>

        {overview && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="bg-white/10 rounded-xl px-3.5 py-2.5 border border-white/15">
              <div className="text-[10px] uppercase tracking-wider text-blue-200">Properties</div>
              <div className="text-lg font-bold">{overview.counts.properties}</div>
            </div>
            <div className="bg-white/10 rounded-xl px-3.5 py-2.5 border border-white/15">
              <div className="text-[10px] uppercase tracking-wider text-blue-200">Agencies</div>
              <div className="text-lg font-bold">{overview.counts.agencies}</div>
            </div>
            <div className="bg-white/10 rounded-xl px-3.5 py-2.5 border border-white/15">
              <div className="text-[10px] uppercase tracking-wider text-blue-200">Deal Vol</div>
              <div className="text-lg font-bold">
                {formatPkr(overview.counts.totalDealVolumePkr || 0)}
              </div>
            </div>
            <div className="bg-white/10 rounded-xl px-3.5 py-2.5 border border-white/15">
              <div className="text-[10px] uppercase tracking-wider text-blue-200">Sessions</div>
              <div className="text-lg font-bold">{overview.counts.activeSessions}</div>
            </div>
          </div>
        )}
      </div>

      {toast && (
        <div
          className={`rounded-xl px-4 py-3 text-sm font-medium border ${
            toast.kind === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Separated Studio Tabs */}
      <div className="flex flex-wrap gap-2 bg-white rounded-2xl border border-slate-200 p-1.5">
        {[
          { id: 'properties' as const, label: 'Add / Edit Property', icon: Building2 },
          { id: 'agencies' as const, label: 'Agencies Manager', icon: Globe },
          { id: 'buyers' as const, label: 'Buyer Intelligence', icon: Users },
          { id: 'access' as const, label: 'Access & Governance', icon: Lock },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ADD / EDIT PROPERTY + GOOGLE MAPS LOCATION PICKER */}
      {tab === 'properties' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveProperty}
            className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingPropId ? 'Edit Property Listing' : 'Add New Property'}
              </h2>
              {editingPropId && (
                <button
                  type="button"
                  onClick={() => setEditingPropId(null)}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Switch to Create Mode
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
                <input
                  required
                  value={propForm.title}
                  onChange={(e) => setPropForm({ ...propForm, title: e.target.value })}
                  placeholder="Palm Vista Penthouse — Unit 12A"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Unit Subtitle
                </label>
                <input
                  required
                  value={propForm.unitLabel}
                  onChange={(e) => setPropForm({ ...propForm, unitLabel: e.target.value })}
                  placeholder="4-Bed Sea-Facing Penthouse"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Price (PKR default)
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={propForm.pricePkr}
                  onChange={(e) => setPropForm({ ...propForm, pricePkr: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={propForm.category}
                  onChange={(e) => setPropForm({ ...propForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="APARTMENT">Apartment</option>
                  <option value="HOUSE">House / Villa</option>
                  <option value="COMMERCIAL">Commercial Office</option>
                  <option value="RETAIL">Retail Shop</option>
                  <option value="PLOT">Plot</option>
                  <option value="WAREHOUSE">Warehouse</option>
                  <option value="SHOWROOM">Showroom</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mode</label>
                <select
                  value={propForm.listingMode}
                  onChange={(e) => setPropForm({ ...propForm, listingMode: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="SALE">For Sale</option>
                  <option value="RENT">For Rent</option>
                  <option value="BOTH">Sale &amp; Rent</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Area Size</label>
                <input
                  required
                  value={propForm.areaLabel}
                  onChange={(e) => setPropForm({ ...propForm, areaLabel: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Beds</label>
                  <input
                    type="number"
                    min={0}
                    value={propForm.bedrooms}
                    onChange={(e) => setPropForm({ ...propForm, bedrooms: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Baths</label>
                  <input
                    type="number"
                    min={0}
                    value={propForm.bathrooms}
                    onChange={(e) => setPropForm({ ...propForm, bathrooms: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Agency
                </label>
                <select
                  value={propForm.agencyId}
                  onChange={(e) => setPropForm({ ...propForm, agencyId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {agencies.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.brandName} ({ag.city})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={propForm.status}
                  onChange={(e) => setPropForm({ ...propForm, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="LISTED">Listed</option>
                  <option value="OCCUPIED">Occupied</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Media URL (Optional https:// or local asset path)
                </label>
                <input
                  value={propForm.imageUrl}
                  onChange={(e) => setPropForm({ ...propForm, imageUrl: e.target.value })}
                  placeholder="Leave blank for curated photorealistic asset"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <LocationPickerMap
              value={pickedLoc}
              onChange={(next) => {
                setPickedLoc(next);
                setPropForm((prev) => ({
                  ...prev,
                  city: next.city || prev.city,
                  province: next.province || prev.province,
                  colony: next.formattedAddress.split(',')[0] || prev.colony,
                }));
              }}
            />

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {editingPropId ? 'Save Property Updates' : 'Publish Property Listing'}
            </button>
          </form>

          {/* Existing Properties List */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-slate-900">
              Flagship Inventory ({properties.length})
            </h3>
            <div className="space-y-2.5 max-h-[760px] overflow-y-auto pr-1">
              {properties.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{p.title}</div>
                    <div className="text-xs text-slate-500">
                      {p.agencyName} · {p.city} · {formatPkr(p.pricePkr)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {p.status} · {p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditProperty(p)}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-blue-50 text-blue-700 cursor-pointer"
                      aria-label={`Edit ${p.title}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {p.status !== 'ARCHIVED' && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: 'Archive Property Listing?',
                            description: `Archive "${p.title}" so it no longer appears in active listings? This action is recorded in the audit log.`,
                            confirmLabel: 'Archive Listing',
                            tone: 'danger',
                            action: async () => {
                              await apiRequest(`/api/admin/properties/${encodeURIComponent(p.id)}`, {
                                method: 'DELETE',
                              });
                              notify('ok', `Archived "${p.title}".`);
                              await loadAllStudioData();
                            },
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 text-red-600 cursor-pointer"
                        aria-label={`Archive ${p.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AGENCIES MANAGER */}
      {tab === 'agencies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateAgency}
            className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-6 space-y-3 h-fit"
          >
            <h2 className="text-lg font-bold text-slate-900">Create Agency</h2>
            <input
              required
              placeholder="Brand Name"
              value={agencyForm.brandName}
              onChange={(e) => setAgencyForm({ ...agencyForm, brandName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              required
              placeholder="License No (e.g. PK-SD-09912)"
              value={agencyForm.licenseNo}
              onChange={(e) => setAgencyForm({ ...agencyForm, licenseNo: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              required
              placeholder="Phone"
              value={agencyForm.phoneMasked}
              onChange={(e) => setAgencyForm({ ...agencyForm, phoneMasked: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={agencyForm.planTier}
                onChange={(e) => setAgencyForm({ ...agencyForm, planTier: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="STARTER">Starter</option>
                <option value="PRO">Pro</option>
                <option value="ENTERPRISE">Enterprise</option>
              </select>
              <input
                type="number"
                step="0.5"
                value={agencyForm.commissionPct}
                onChange={(e) => setAgencyForm({ ...agencyForm, commissionPct: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                placeholder="Fee %"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="City"
                value={agencyForm.city}
                onChange={(e) => setAgencyForm({ ...agencyForm, city: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                required
                placeholder="Province"
                value={agencyForm.province}
                onChange={(e) => setAgencyForm({ ...agencyForm, province: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <input
              required
              placeholder="Area / Colony"
              value={agencyForm.colony}
              onChange={(e) => setAgencyForm({ ...agencyForm, colony: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
            >
              Onboard Agency
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Agency</th>
                    <th className="py-3 px-4">City / Tier</th>
                    <th className="py-3 px-4">Deals</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {agencies.map((ag) => (
                    <tr key={ag.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{ag.brandName}</div>
                        <div className="text-xs text-slate-500">
                          {ag.agencyCode} · {ag.licenseNo}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        {ag.city} · <span className="font-semibold">{ag.planTier}</span> ({ag.commissionPct}%)
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-800">
                        {ag.dealsCount} deals / {ag.propertiesCount} props
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            ag.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700'
                              : ag.status === 'SUSPENDED'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {ag.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {ag.status !== 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/agencies/${encodeURIComponent(ag.id)}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'ACTIVE' }),
                              });
                              notify('ok', `Verified & activated ${ag.brandName}.`);
                              await loadAllStudioData();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Verify
                          </button>
                        )}
                        {ag.status !== 'SUSPENDED' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: `Suspend ${ag.brandName}?`,
                                description:
                                  'Suspending this agency flags its workspace until reactivated by a Super Admin.',
                                confirmLabel: 'Suspend Agency',
                                tone: 'danger',
                                action: async () => {
                                  await apiRequest(`/api/admin/agencies/${encodeURIComponent(ag.id)}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ status: 'SUSPENDED' }),
                                  });
                                  notify('ok', `${ag.brandName} suspended.`);
                                  await loadAllStudioData();
                                },
                              })
                            }
                            className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                          >
                            Suspend
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BUYER INTELLIGENCE & OWNERSHIP CONTROL */}
      {tab === 'buyers' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                value={buyerQ}
                onChange={(e) => setBuyerQ(e.target.value)}
                placeholder="Filter buyers across all agencies…"
                className="w-full pl-10 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <select
              value={buyerAgencyFilter}
              onChange={(e) => setBuyerAgencyFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="ALL">All Agencies</option>
              {agencies.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.brandName}
                </option>
              ))}
            </select>
            <select
              value={buyerSourceFilter}
              onChange={(e) => setBuyerSourceFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="ALL">All Platforms</option>
              {['TIKTOK', 'YOUTUBE', 'GOOGLE', 'WEB', 'FACEBOOK', 'INSTAGRAM', 'DIRECT'].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={buyerCityFilter}
              onChange={(e) => setBuyerCityFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="ALL">All Cities</option>
              {['Karachi', 'Lahore', 'Islamabad', 'Quetta', 'Sialkot', 'Peshawar'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Buyer</th>
                    <th className="py-3 px-4">Agency / City</th>
                    <th className="py-3 px-4">Source Override</th>
                    <th className="py-3 px-4">KYC Control</th>
                    <th className="py-3 px-4">Deal Volume</th>
                    <th className="py-3 px-4 text-right">Lineage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredBuyers.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{b.fullName}</div>
                        <div className="text-xs text-slate-500">{b.email}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div>{b.primaryAgencyName}</div>
                        <div className="text-slate-400">{b.city}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={b.sourcePlatform}
                          onChange={async (e) => {
                            const nextSource = e.target.value as SourcePlatform;
                            await apiRequest(`/api/admin/buyers/${encodeURIComponent(b.id)}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ sourcePlatform: nextSource }),
                            });
                            notify('ok', `Updated attribution source for ${b.fullName}.`);
                            await loadAllStudioData();
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-200 text-xs bg-white font-semibold"
                        >
                          {['WEB', 'TIKTOK', 'YOUTUBE', 'GOOGLE', 'FACEBOOK', 'INSTAGRAM', 'DIRECT', 'CAMPAIGN', 'REFERRAL'].map(
                            (s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={b.kycStatus}
                          onChange={async (e) => {
                            await apiRequest(`/api/admin/buyers/${encodeURIComponent(b.id)}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ kycStatus: e.target.value }),
                            });
                            notify('ok', `Updated KYC status for ${b.fullName}.`);
                            await loadAllStudioData();
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-200 text-xs bg-white font-semibold"
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="VERIFIED">VERIFIED</option>
                          <option value="FLAGGED">FLAGGED</option>
                          <option value="REJECTED">REJECTED</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        {formatPkr(b.totalSpentPkr)}
                        <div className="text-[11px] text-slate-400 font-normal">
                          {b.transactions.length} deal(s)
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedBuyer(b)}
                          className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          Verify Deals
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenBuyer(b.id)}
                          className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Vault →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Inline Deal Lineage Verification Panel */}
          {selectedBuyer && (
            <div className="bg-white rounded-2xl border-2 border-blue-200 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Deal Lineage &amp; Ownership Override — {selectedBuyer.fullName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    All verification actions are permanently logged to the immutable audit trail.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBuyer(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="space-y-3">
                {selectedBuyer.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {tx.referenceNo} · {tx.propertyTitle}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {tx.agencyName} · {tx.sourcePlatform} ({tx.originRegion}) · {tx.ipMasked} ·{' '}
                        {formatPkr(tx.pricePkr)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={tx.ownershipStatus}
                        onChange={(e) => {
                          const nextStatus = e.target.value;
                          setConfirmState({
                            open: true,
                            title: 'Override Ownership Status?',
                            description: `Change ownership status for ${tx.referenceNo} from ${tx.ownershipStatus} to ${nextStatus}?`,
                            confirmLabel: 'Apply Override',
                            tone: 'primary',
                            action: async () => {
                              await apiRequest(`/api/transactions/${encodeURIComponent(tx.id)}`, {
                                method: 'PATCH',
                                body: JSON.stringify({
                                  ownershipStatus: nextStatus,
                                  verify: nextStatus === 'OWNED',
                                  note: `Super Admin override to ${nextStatus}`,
                                }),
                              });
                              notify('ok', `Updated ownership status for ${tx.referenceNo}.`);
                              await loadAllStudioData();
                              setSelectedBuyer(null);
                            },
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-semibold"
                      >
                        <option value="INITIATED">INITIATED</option>
                        <option value="UNDER_VERIFICATION">UNDER_VERIFICATION</option>
                        <option value="RESERVED">RESERVED</option>
                        <option value="OWNED">OWNED</option>
                        <option value="TRANSFERRED">TRANSFERRED</option>
                        <option value="CANCELLED">CANCELLED</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/transactions/${encodeURIComponent(tx.id)}`, {
                            method: 'PATCH',
                            body: JSON.stringify({
                              verify: true,
                              paymentStatus: 'PAID',
                              ownershipStatus: 'OWNED',
                              note: 'Verified payment receipt and deed inside Super Admin Studio.',
                            }),
                          });
                          notify('ok', `Verified ownership for ${tx.referenceNo}.`);
                          await loadAllStudioData();
                          setSelectedBuyer(null);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verify Owned
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ACCESS, ROLE GOVERNANCE, SESSIONS & SECURITY AUDIT LOGS */}
      {tab === 'access' && (
        <div className="space-y-6">
          {/* Users & Roles */}
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-700" />
              <h2 className="text-base font-bold text-slate-900">User Roles &amp; Access Controls</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role Assignment</th>
                    <th className="py-3 px-4">Agency Scope</th>
                    <th className="py-3 px-4">Sessions</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{u.fullName}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.role}
                          disabled={u.id === user?.id}
                          onChange={(e) => {
                            const nextRole = e.target.value;
                            setConfirmState({
                              open: true,
                              title: 'Change User Role?',
                              description: `Change ${u.fullName}'s role to ${nextRole.replace(/_/g, ' ')}? All active sessions for this user will be revoked immediately.`,
                              confirmLabel: 'Change Role',
                              tone: 'primary',
                              action: async () => {
                                await apiRequest(`/api/admin/users/${encodeURIComponent(u.id)}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ role: nextRole }),
                                });
                                notify('ok', `Updated role for ${u.fullName} and revoked old sessions.`);
                                await loadAllStudioData();
                              },
                            });
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-300 text-xs bg-white font-semibold disabled:opacity-60"
                        >
                          {[
                            'CUSTOMER',
                            'TENANT',
                            'LANDLORD',
                            'MAINTENANCE_STAFF',
                            'PROPERTY_MANAGER',
                            'AGENCY_OWNER',
                            'SUPER_ADMIN',
                          ].map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{u.agencyName}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-800">
                        {u.activeSessionsCount} active
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: 'Revoke All User Sessions?',
                              description: `Immediately sign out ${u.fullName} from all active browsers/devices?`,
                              confirmLabel: 'Revoke All',
                              tone: 'danger',
                              action: async () => {
                                await apiRequest(
                                  `/api/admin/users/${encodeURIComponent(u.id)}/revoke-sessions`,
                                  { method: 'POST' }
                                );
                                notify('ok', `Revoked sessions for ${u.fullName}.`);
                                await loadAllStudioData();
                              },
                            })
                          }
                          className="px-2.5 py-1 rounded-lg border border-amber-200 text-amber-800 hover:bg-amber-50 text-xs font-semibold cursor-pointer"
                        >
                          Revoke Sessions
                        </button>
                        {u.id !== user?.id && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: u.isActive ? 'Suspend User Account?' : 'Reactivate User Account?',
                                description: u.isActive
                                  ? `Suspend ${u.fullName} and revoke all active sessions?`
                                  : `Allow ${u.fullName} to sign in again?`,
                                confirmLabel: u.isActive ? 'Suspend' : 'Reactivate',
                                tone: u.isActive ? 'danger' : 'primary',
                                action: async () => {
                                  await apiRequest(`/api/admin/users/${encodeURIComponent(u.id)}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ isActive: !u.isActive }),
                                  });
                                  notify('ok', `${u.fullName} is now ${u.isActive ? 'suspended' : 'active'}.`);
                                  await loadAllStudioData();
                                },
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                              u.isActive
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {u.isActive ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Active Sessions */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Ban className="w-4 h-4 text-red-600" />
                Live Sessions ({sessions.length})
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {sessions.map((s) => (
                  <div
                    key={s.jti}
                    className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {s.fullName} · {s.role}
                      </div>
                      <div className="text-slate-500 font-mono text-[11px] truncate">
                        IP {s.ipMasked} · {s.userAgent.slice(0, 42)}
                      </div>
                    </div>
                    {s.revokedAt ? (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">
                        REVOKED
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/sessions/${encodeURIComponent(s.jti)}/revoke`, {
                            method: 'POST',
                          });
                          notify('ok', `Session revoked for ${s.email}.`);
                          await loadAllStudioData();
                        }}
                        className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Security & Audit Logs */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Activity className="w-4 h-4 text-blue-700" />
                Platform Audit Trail ({auditLogs.length})
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {auditLogs.slice(0, 35).map((log) => (
                  <div key={log.id} className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{log.action}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {log.actorName} ({log.actorRole}) → {log.entityType}:{log.entityId}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {confirmState && (
        <ConfirmModal
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          tone={confirmState.tone}
          busy={confirmBusy}
          onConfirm={runConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
