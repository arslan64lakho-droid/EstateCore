import { useEffect, useState } from 'react';
import {
  Building2,
  Compass,
  Database,
  Download,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  Phone,
  Plus,
  Receipt,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest, downloadAuthorizedCsv, setAuthToken } from '../lib/api';
import type {
  AgencyDirectoryItem,
  AuditLogItem,
  CopilotProposalItem,
  DashboardOverview,
  GeographyProvince,
  InquiryItem,
  LeaseItem,
  LeaseStatus,
  LedgerEntryItem,
  LedgerEntryType,
  ListingMode,
  MaintenanceTicketItem,
  MediaManifestEntry,
  PropertyCategory,
  PropertyItem,
  SessionUser,
  TicketPriority,
  TicketStatus,
  UserRole,
} from '../types';
import { formatPkr, formatPkrExact } from '../types';
import { CopilotPanel } from './CopilotPanel';
import { GoogleSatelliteMap, agencyToMapPoint } from './GoogleSatelliteMap';
import { OwnerProfileCard } from './OwnerProfileCard';
import { SafePropertyImage } from './ui/SafePropertyImage';
import { HelperTooltip } from './ui/HelperTooltip';

type TabKey =
  | 'overview'
  | 'properties'
  | 'leases'
  | 'ledger'
  | 'maintenance'
  | 'inquiries'
  | 'directory'
  | 'satellite'
  | 'importer'
  | 'security';

interface DashboardWorkspaceProps {
  user: SessionUser;
  geography: GeographyProvince[];
  darkMode: boolean;
  onToggleTheme: () => void;
  onBackToPortal: () => void;
  onSignedOut: () => void;
}

const LEASE_NEXT_OPTIONS: Record<LeaseStatus, LeaseStatus[]> = {
  DRAFT: ['ACTIVE', 'TERMINATED'],
  ACTIVE: ['EXPIRING', 'TERMINATED'],
  EXPIRING: ['ACTIVE', 'TERMINATED'],
  TERMINATED: [],
};

const ALL_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'AGENCY_OWNER',
  'PROPERTY_MANAGER',
  'LANDLORD',
  'TENANT',
  'MAINTENANCE_STAFF',
];

const SAMPLE_CSV = `agency_code,brand_name,province,city,colony,property_title,category,listing_mode,price_pkr,cnic,ntn,phone
EST-KHI-901,Arabian Sea Homes,Sindh,Karachi,Clifton Block 2,Sunset Terrace Flat 4A,APARTMENT,RENT,165000,42101-1234567-1,1234567-8,03001234567
EST-LHR-902,Canal View Realtors,Punjab,Lahore,Gulberg III,Gulberg Corner Suite 12,COMMERCIAL,RENT,310000,35202-9876543-4,7654321-2,03219876543
EST-KHI-901,Arabian Sea Homes,Sindh,Karachi,Clifton Block 2,Sunset Terrace Flat 4A,APARTMENT,RENT,165000,42101-1234567-1,1234567-8,03001234567`;

export function DashboardWorkspace({
  user,
  geography,
  darkMode,
  onToggleTheme,
  onBackToPortal,
  onSignedOut,
}: DashboardWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Loaded domain datasets
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [leases, setLeases] = useState<LeaseItem[]>([]);
  const [ledger, setLedger] = useState<LedgerEntryItem[]>([]);
  const [ledgerSummary, setLedgerSummary] = useState({ netBalancePkr: 0, outstandingInvoicedPkr: 0, totalEntries: 0 });
  const [tickets, setTickets] = useState<MaintenanceTicketItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [inquiries, setInquiries] = useState<InquiryItem[]>([]);
  const [proposals, setProposals] = useState<CopilotProposalItem[]>([]);
  const [aiConfigured, setAiConfigured] = useState(false);

  // Directory (10,250+ scale)
  const [directoryItems, setDirectoryItems] = useState<AgencyDirectoryItem[]>([]);
  const [directoryTotal, setDirectoryTotal] = useState(0);
  const [dirPage, setDirPage] = useState(1);
  const [dirQuery, setDirQuery] = useState('');
  const [dirProvince, setDirProvince] = useState('');
  const [dirTier, setDirTier] = useState('ALL');
  const [selectedAgencyId, setSelectedAgencyId] = useState<string | null>(null);
  const [selectedAgency, setSelectedAgency] = useState<AgencyDirectoryItem | null>(null);

  // Importer & Media Manifest
  const [importText, setImportText] = useState(SAMPLE_CSV);
  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv');
  const [importPreview, setImportPreview] = useState<{
    totalRows: number;
    validCount: number;
    duplicateCount: number;
    rejectedCount: number;
    accepted: Array<Record<string, string | number | boolean | null>>;
    errors: Array<{ row: number; reason: string }>;
  } | null>(null);
  const [mediaEntries, setMediaEntries] = useState<MediaManifestEntry[]>([]);
  const [mediaStats, setMediaStats] = useState({ base: 0, total: 0 });
  const [mediaCity, setMediaCity] = useState('');

  // Inline creation forms
  const [showPropForm, setShowPropForm] = useState(false);
  const [newPropTitle, setNewPropTitle] = useState('');
  const [newPropUnit, setNewPropUnit] = useState('');
  const [newPropCat, setNewPropCat] = useState<PropertyCategory>('APARTMENT');
  const [newPropMode, setNewPropMode] = useState<ListingMode>('RENT');
  const [newPropPrice, setNewPropPrice] = useState('175000');
  const [newPropArea, setNewPropArea] = useState('1,850 sq ft');
  const [newPropProvince, setNewPropProvince] = useState('Sindh');
  const [newPropCity, setNewPropCity] = useState('Karachi');
  const [newPropColony, setNewPropColony] = useState('Clifton Block 4');

  const [ledgerType, setLedgerType] = useState<LedgerEntryType>('RENT_PAYMENT');
  const [ledgerAmount, setLedgerAmount] = useState('185000');
  const [ledgerRef, setLedgerRef] = useState('PAY-2026-12');
  const [ledgerNote, setLedgerNote] = useState('December rent bank transfer verified');
  const [ledgerLeaseId, setLedgerLeaseId] = useState('');

  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketCat, setTicketCat] = useState('HVAC');
  const [ticketPrio, setTicketPrio] = useState<TicketPriority>('HIGH');
  const [ticketPropId, setTicketPropId] = useState('');

  const canMutateOps = ['SUPER_ADMIN', 'AGENCY_OWNER', 'PROPERTY_MANAGER'].includes(user.role);
  const canViewAudit = ['SUPER_ADMIN', 'AGENCY_OWNER', 'PROPERTY_MANAGER'].includes(user.role);

  const flash = (msg: string) => {
    setErrorBanner(null);
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 4000);
  };

  const fail = (err: unknown) => {
    setErrorBanner(err instanceof Error ? err.message : 'Operation failed.');
  };

  const loadWorkspace = async () => {
    try {
      const [ov, props, ls, led, tk, cp] = await Promise.all([
        apiRequest<DashboardOverview>('/api/dashboard/overview'),
        apiRequest<{ items: PropertyItem[] }>('/api/properties'),
        apiRequest<{ items: LeaseItem[] }>('/api/leases'),
        apiRequest<{ items: LedgerEntryItem[]; summary: typeof ledgerSummary }>('/api/ledger'),
        apiRequest<{ items: MaintenanceTicketItem[] }>('/api/maintenance'),
        apiRequest<{ items: CopilotProposalItem[]; aiConfigured: boolean }>('/api/copilot/proposals'),
      ]);
      setOverview(ov);
      setProperties(props.items);
      if (props.items[0] && !ticketPropId) setTicketPropId(props.items[0].id);
      setLeases(ls.items);
      if (ls.items[0] && !ledgerLeaseId) setLedgerLeaseId(ls.items[0].id);
      setLedger(led.items);
      setLedgerSummary(led.summary);
      setTickets(tk.items);
      setProposals(cp.items);
      setAiConfigured(cp.aiConfigured);

      if (canViewAudit) {
        const [aud, inq] = await Promise.all([
          apiRequest<{ items: AuditLogItem[] }>('/api/audit-logs'),
          apiRequest<{ items: InquiryItem[] }>('/api/inquiries'),
        ]);
        setAuditLogs(aud.items);
        setInquiries(inq.items);
      }
    } catch (err) {
      fail(err);
    }
  };

  const loadDirectory = async (page = dirPage) => {
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        ...(dirQuery ? { q: dirQuery } : {}),
        ...(dirProvince ? { province: dirProvince } : {}),
        ...(dirTier !== 'ALL' ? { tier: dirTier } : {}),
      });
      const res = await apiRequest<{ total: number; items: AgencyDirectoryItem[] }>(
        `/api/agencies/directory?${params}`
      );
      setDirectoryTotal(res.total);
      setDirectoryItems(res.items);
      if (res.items.length > 0 && !selectedAgencyId) {
        setSelectedAgencyId(res.items[0].id);
        setSelectedAgency(res.items[0]);
      }
    } catch (err) {
      fail(err);
    }
  };

  const handleOpenAgencyOnMap = (ag: AgencyDirectoryItem) => {
    setSelectedAgencyId(ag.id);
    setSelectedAgency(ag);
    setActiveTab('satellite');
  };

  const loadMedia = async (city = mediaCity) => {
    try {
      const params = new URLSearchParams({ page: '1', limit: '12', ...(city ? { city } : {}) });
      const res = await apiRequest<{
        total_base_assets: number;
        total_catalog_entries: number;
        entries: MediaManifestEntry[];
      }>(`/api/media/manifest?${params}`);
      setMediaStats({ base: res.total_base_assets, total: res.total_catalog_entries });
      setMediaEntries(res.entries);
    } catch {
      // silent if manifest absent
    }
  };

  useEffect(() => {
    loadWorkspace();
    loadDirectory(1);
    loadMedia('');
  }, [user.id]);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout error
    }
    setAuthToken(null);
    onSignedOut();
  };

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/properties', {
        method: 'POST',
        body: JSON.stringify({
          title: newPropTitle,
          unitLabel: newPropUnit,
          category: newPropCat,
          listingMode: newPropMode,
          pricePkr: Number(newPropPrice),
          areaLabel: newPropArea,
          province: newPropProvince,
          city: newPropCity,
          colony: newPropColony,
        }),
      });
      setShowPropForm(false);
      setNewPropTitle('');
      setNewPropUnit('');
      flash('Property created inside your isolated agency scope.');
      loadWorkspace();
    } catch (err) {
      fail(err);
    }
  };

  const handleTransitionLease = async (leaseId: string, nextStatus: LeaseStatus) => {
    try {
      await apiRequest(`/api/leases/${leaseId}/transition`, {
        method: 'POST',
        body: JSON.stringify({ nextStatus, reason: `Updated via EstateOS console by ${user.fullName}` }),
      });
      flash(`Lease transitioned to ${nextStatus} and logged.`);
      loadWorkspace();
    } catch (err) {
      fail(err);
    }
  };

  const handleAddLedgerEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/ledger', {
        method: 'POST',
        body: JSON.stringify({
          leaseId: ledgerLeaseId || null,
          entryType: ledgerType,
          amountPkr: Number(ledgerAmount),
          referenceNo: ledgerRef,
          note: ledgerNote,
        }),
      });
      flash('Immutable ledger entry appended successfully.');
      loadWorkspace();
    } catch (err) {
      fail(err);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: ticketPropId,
          title: ticketTitle,
          category: ticketCat,
          priority: ticketPrio,
        }),
      });
      setTicketTitle('');
      flash('Maintenance ticket logged and routed to nearest technician.');
      loadWorkspace();
    } catch (err) {
      fail(err);
    }
  };

  const handleUpdateTicket = async (id: string, body: { status?: TicketStatus; assignNearest?: boolean }) => {
    try {
      await apiRequest(`/api/maintenance/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      flash(body.assignNearest ? 'Dispatched nearest technician by Haversine distance.' : 'Ticket status updated.');
      loadWorkspace();
    } catch (err) {
      fail(err);
    }
  };

  const handleImportPreview = async () => {
    try {
      const res = await apiRequest<typeof importPreview>('/api/import/preview', {
        method: 'POST',
        body: JSON.stringify({ rawInput: importText, format: importFormat }),
      });
      setImportPreview(res);
      flash('Bulk import preview sanitized and deduplicated.');
    } catch (err) {
      fail(err);
    }
  };

  const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof LayoutDashboard }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'properties', label: 'Properties', icon: Building2 },
    { key: 'leases', label: 'Leases', icon: ScrollText },
    { key: 'ledger', label: 'Rent Ledger', icon: Receipt },
    { key: 'maintenance', label: 'Maintenance', icon: Wrench },
    { key: 'inquiries', label: 'Inquiries', icon: MessageSquare },
    { key: 'directory', label: '10k+ Agencies', icon: Globe },
    { key: 'satellite', label: '3D Satellite Map', icon: Compass },
    { key: 'importer', label: 'Importer & Media', icon: FileSpreadsheet },
    { key: 'security', label: 'Audit & RBAC', icon: ShieldCheck },
  ];

  const satellitePoints = (() => {
    const base = directoryItems.map(agencyToMapPoint);
    if (selectedAgency && !base.some((p) => p.id === selectedAgency.id)) {
      return [agencyToMapPoint(selectedAgency), ...base];
    }
    return base;
  })();

  const pendingApprovalsCount = proposals.filter((p) => p.requiresApproval && p.status === 'PROPOSED').length;

  return (
    <div className="min-h-screen flex bg-[#F4F7FC] text-slate-900 dark:bg-[#0B1220] dark:text-slate-100">
      {/* Sidebar (Desktop fixed, Mobile slide-over) */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-blue-100 bg-white transition-transform duration-200 lg:static lg:translate-x-0 dark:border-slate-800 dark:bg-[#0F172A] ${
          sidebarOpen ? 'translate-x-0 eos-slide-in-right' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-blue-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onBackToPortal}
            className="font-display text-lg font-bold tracking-tight text-blue-700 dark:text-white"
          >
            EstateOS
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-blue-100 bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900/40">
          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.fullName}</p>
          <p className="text-[11px] font-medium text-blue-700 dark:text-blue-400 truncate">
            {user.role.replace(/_/g, ' ')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.agencyName}</p>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-all duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 hover:bg-blue-50 hover:text-blue-800 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-blue-100 p-3 space-y-1.5 dark:border-slate-800">
          {['SUPER_ADMIN', 'AGENCY_OWNER', 'PROPERTY_MANAGER'].includes(user.role) && (
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#/buyers';
              }}
              className="w-full rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 transition-colors cursor-pointer"
            >
              Buyer Ownership Vault
            </button>
          )}
          {user.role === 'SUPER_ADMIN' && (
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#/admin/studio';
              }}
              className="w-full rounded-lg bg-[#0f2b5b] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-900 transition-colors cursor-pointer"
            >
              Super Admin Studio
            </button>
          )}
          <button
            type="button"
            onClick={onBackToPortal}
            className="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            Public Listing Portal
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-blue-100 bg-white/95 px-5 py-3.5 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B1220]/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 text-blue-700 dark:border-slate-700 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="truncate text-sm">
              <span className="text-slate-500 dark:text-slate-400">Operations</span>
              <span className="mx-2 text-blue-200 dark:text-slate-600">/</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {NAV_ITEMS.find((i) => i.key === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <HelperTooltip text="Toggle light or dark workspace theme" position="bottom">
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle theme"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </HelperTooltip>

            <button
              type="button"
              onClick={() => setCopilotOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Copilot{pendingApprovalsCount > 0 ? ` (${pendingApprovalsCount})` : ''}
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 md:p-6 max-w-[1400px] w-full mx-auto space-y-6">
          {statusBanner && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-800 eos-scale-in dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
              {statusBanner}
            </div>
          )}
          {errorBanner && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 eos-scale-in dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {errorBanner}
            </div>
          )}

          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && overview && (
            <div className="space-y-6 eos-fade-up">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {overview.scopeLabel}
                </h1>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Tenant-isolated metrics · Direct ledger balance edits disabled · DEMO_DATA sandbox
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Properties in Scope', value: String(overview.metrics.propertiesCount), sub: `${overview.metrics.occupancyRate}% occupied` },
                  { label: 'Active / Expiring Leases', value: String(overview.metrics.activeLeases), sub: `${overview.metrics.pendingViewings} pending viewings` },
                  { label: 'Rent Collected', value: formatPkr(overview.metrics.totalCollectedPkr), sub: `Invoiced ${formatPkr(overview.metrics.totalInvoicedPkr)}` },
                  { label: 'Deposits Held', value: formatPkr(overview.metrics.depositsHeldPkr), sub: `${overview.metrics.openTickets} open maintenance tickets` },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-xl border border-blue-100 bg-white p-5 eos-card-hover hover:border-blue-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
                    <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-blue-950 dark:text-white">
                      {k.value}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{k.sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 rounded-xl border border-blue-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    6-Month Cashflow &amp; Expenses (PKR)
                  </h2>
                  <div className="mt-4 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview.monthlyCashflow}>
                        <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#1e293b' : '#dbeafe'} />
                        <XAxis dataKey="month" stroke={darkMode ? '#94a3b8' : '#64748b'} fontSize={12} />
                        <YAxis stroke={darkMode ? '#94a3b8' : '#64748b'} fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                            borderColor: darkMode ? '#334155' : '#bfdbfe',
                            fontSize: '12px',
                          }}
                          formatter={(val: unknown) => formatPkrExact(Number(val))}
                        />
                        <Bar dataKey="collected" name="Collected" fill="#2563EB" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="expenses" name="Expenses" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-4 space-y-4">
                  <OwnerProfileCard />
                  <div className="rounded-xl border border-blue-100 bg-white p-5 eos-card-hover dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                      <Database className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      Scale Pipeline &amp; 3D Satellite Ready
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      PostgreSQL schema &amp; <span className="font-mono">seed-scale.ts</span> generate {overview.metrics.syntheticAgencyScale.toLocaleString()}+ synthetic agencies with clickable Google Maps 3D Satellite coordinates.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveTab('directory')}
                        className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        10k+ Directory &rarr;
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('satellite')}
                        className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        Open 3D Map &rarr;
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. PROPERTIES */}
          {activeTab === 'properties' && (
            <div className="space-y-5 eos-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Properties &amp; Units ({properties.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Cross-agency property IDs return HTTP 404.
                  </p>
                </div>
                {canMutateOps && (
                  <button
                    type="button"
                    onClick={() => setShowPropForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Property
                  </button>
                )}
              </div>

              {showPropForm && canMutateOps && (
                <form
                  onSubmit={handleCreateProperty}
                  className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-blue-100 bg-white p-5 eos-scale-in dark:border-slate-800 dark:bg-slate-900"
                >
                  <input required value={newPropTitle} onChange={(e) => setNewPropTitle(e.target.value)} placeholder="Property title" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                  <input required value={newPropUnit} onChange={(e) => setNewPropUnit(e.target.value)} placeholder="Unit description" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                  <input required value={newPropArea} onChange={(e) => setNewPropArea(e.target.value)} placeholder="Area (e.g. 1 Kanal)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                  <select value={newPropCat} onChange={(e) => setNewPropCat(e.target.value as PropertyCategory)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950">
                    {['APARTMENT', 'HOUSE', 'COMMERCIAL', 'RETAIL', 'WAREHOUSE', 'SHOWROOM', 'PLOT'].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <select value={newPropMode} onChange={(e) => setNewPropMode(e.target.value as ListingMode)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950">
                    {['RENT', 'SALE', 'BOTH'].map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <input required type="number" min="1" value={newPropPrice} onChange={(e) => setNewPropPrice(e.target.value)} placeholder="Price / Rent PKR" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                  <input required value={newPropProvince} onChange={(e) => setNewPropProvince(e.target.value)} placeholder="Province" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                  <input required value={newPropCity} onChange={(e) => setNewPropCity(e.target.value)} placeholder="City" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                  <input required value={newPropColony} onChange={(e) => setNewPropColony(e.target.value)} placeholder="Colony / Sector / Phase" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                  <div className="md:col-span-3 flex justify-end gap-2">
                    <button type="button" onClick={() => setShowPropForm(false)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700">Cancel</button>
                    <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">Save Property</button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {properties.map((p) => (
                  <div key={p.id} className="overflow-hidden rounded-xl border border-blue-100 bg-white eos-card-hover hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
                    <SafePropertyImage src={p.imageUrl} alt={p.title} category={p.category} enableLightbox />
                    <div className="p-4">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {p.city} · {p.colony} · {p.status}
                      </p>
                      <h3 className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">{p.title}</h3>
                      <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                        {p.listingMode === 'SALE' ? formatPkr(p.pricePkr) : `${formatPkr(p.monthlyRentPkr)}/mo`}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{p.areaLabel} · {p.sourceName}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. LEASES STATE MACHINE */}
          {activeTab === 'leases' && (
            <div className="space-y-4 eos-fade-up">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Lease State Machine
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Validated lifecycle transitions: DRAFT &rarr; ACTIVE &rarr; EXPIRING &rarr; TERMINATED
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-blue-100 bg-blue-50/60 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Property / Unit</th>
                      <th className="px-4 py-3 font-semibold">Tenant</th>
                      <th className="px-4 py-3 font-semibold">Term</th>
                      <th className="px-4 py-3 font-semibold text-right">Monthly Rent</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {leases.map((l) => (
                      <tr key={l.id} className="hover:bg-blue-50/50 transition-colors dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {l.propertyTitle}
                          <div className="font-mono text-[11px] text-slate-500">{l.unitCode}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{l.tenantName}</td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {l.startDate} &rarr; {l.endDate}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {formatPkrExact(l.monthlyRentPkr)}
                        </td>
                        <td className="px-4 py-3 font-mono font-medium text-blue-700 dark:text-blue-400">
                          {l.status}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {canMutateOps && LEASE_NEXT_OPTIONS[l.status].map((next) => (
                              <button
                                key={next}
                                type="button"
                                onClick={() => handleTransitionLease(l.id, next)}
                                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                  next === 'TERMINATED'
                                    ? 'border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50'
                                    : 'border-blue-300 text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950/50'
                                }`}
                              >
                                &rarr; {next}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. APPEND-ONLY RENT LEDGER */}
          {activeTab === 'ledger' && (
            <div className="space-y-5 eos-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Append-Only Financial Ledger
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Balances are computed exclusively from immutable entries; direct edits are disabled.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadAuthorizedCsv('/api/export/ledger.csv', 'estateos-ledger.csv')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-blue-100 bg-white p-4 eos-card-hover dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500">Computed Net Escrow Balance</p>
                  <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                    {formatPkrExact(ledgerSummary.netBalancePkr)}
                  </p>
                </div>
                <div className="rounded-xl border border-blue-100 bg-white p-4 eos-card-hover dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500">Outstanding Rent Invoices</p>
                  <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                    {formatPkrExact(ledgerSummary.outstandingInvoicedPkr)}
                  </p>
                </div>
                <div className="rounded-xl border border-blue-100 bg-white p-4 eos-card-hover dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500">Total Ledger Entries</p>
                  <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                    {ledgerSummary.totalEntries}
                  </p>
                </div>
              </div>

              {canMutateOps && (
                <form
                  onSubmit={handleAddLedgerEntry}
                  className="grid grid-cols-1 md:grid-cols-5 gap-3 rounded-xl border border-blue-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <select value={ledgerLeaseId} onChange={(e) => setLedgerLeaseId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950">
                    <option value="">Portfolio-Level</option>
                    {leases.map((l) => (
                      <option key={l.id} value={l.id}>{l.unitCode} — {l.tenantName}</option>
                    ))}
                  </select>
                  <select value={ledgerType} onChange={(e) => setLedgerType(e.target.value as LedgerEntryType)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950">
                    {['RENT_INVOICE', 'RENT_PAYMENT', 'DEPOSIT_HELD', 'DEPOSIT_REFUND', 'EXPENSE_REPAIR', 'COMMISSION', 'PAYOUT', 'ADJUSTMENT'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <input required type="number" min="1" value={ledgerAmount} onChange={(e) => setLedgerAmount(e.target.value)} placeholder="Amount PKR" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                  <input required value={ledgerRef} onChange={(e) => setLedgerRef(e.target.value)} placeholder="Reference No." className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                  <button type="submit" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors">
                    Append Entry
                  </button>
                  <input required value={ledgerNote} onChange={(e) => setLedgerNote(e.target.value)} placeholder="Audit note explaining this entry" className="md:col-span-5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                </form>
              )}

              <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-blue-100 bg-blue-50/60 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Ref</th>
                      <th className="px-4 py-3 font-semibold">Property</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold">Note</th>
                      <th className="px-4 py-3 font-semibold text-right">Amount</th>
                      <th className="px-4 py-3 font-semibold">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {ledger.map((e) => (
                      <tr key={e.id} className="hover:bg-blue-50/40 transition-colors dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-400">{e.referenceNo}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">{e.propertyTitle}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">{e.entryType}</td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{e.note}</td>
                        <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                          e.direction === 'CREDIT'
                            ? 'text-blue-700 dark:text-blue-400'
                            : e.direction === 'DEBIT'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}>
                          {e.direction === 'DEBIT' ? '-' : ''}{formatPkrExact(e.amountPkr)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">{e.recordedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. MAINTENANCE & ROUTING */}
          {activeTab === 'maintenance' && (
            <div className="space-y-5 eos-fade-up">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Maintenance Tickets &amp; Nearest-Staff Routing
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Routes repair requests using Haversine proximity to active technicians.
                </p>
              </div>

              <form onSubmit={handleCreateTicket} className="grid grid-cols-1 md:grid-cols-5 gap-3 rounded-xl border border-blue-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <select value={ticketPropId} onChange={(e) => setTicketPropId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950">
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
                <input required value={ticketTitle} onChange={(e) => setTicketTitle(e.target.value)} placeholder="Describe repair issue..." className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950" />
                <select value={ticketPrio} onChange={(e) => setTicketPrio(e.target.value as TicketPriority)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-950">
                  {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((pr) => <option key={pr} value={pr}>{pr}</option>)}
                </select>
                <button type="submit" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors">
                  Open Ticket
                </button>
              </form>

              <div className="space-y-3">
                {tickets.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-100 bg-white p-4 eos-card-hover hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.city} · {t.colony} · {t.priority} · {t.status}
                      </p>
                      <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{t.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {t.propertyTitle}
                        {t.assignedToName && ` · Assigned: ${t.assignedToName}`}
                        {t.estimatedDistanceKm !== null && ` (${t.estimatedDistanceKm} km away)`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!t.assignedToName && t.suggestedTech && (
                        <button
                          type="button"
                          onClick={() => handleUpdateTicket(t.id, { assignNearest: true })}
                          className="rounded-lg border border-blue-300 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-50 transition-colors dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950/50"
                        >
                          Dispatch {t.suggestedTech.name} ({t.suggestedTech.distanceKm} km)
                        </button>
                      )}
                      {t.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateTicket(t.id, { status: t.status === 'OPEN' ? 'IN_PROGRESS' : 'RESOLVED' })}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors dark:bg-blue-600 dark:hover:bg-blue-700"
                        >
                          {t.status === 'OPEN' ? 'Start Work' : 'Mark Resolved'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. 10,000+ SYNTHETIC AGENCY DIRECTORY */}
          {activeTab === 'directory' && (
            <div className="space-y-4 eos-fade-up">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Pakistan Agency Directory ({directoryTotal.toLocaleString()} records)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click any agency row or its <span className="font-semibold text-blue-700 dark:text-blue-400">3D Map</span> button to open its exact location in Google Maps 3D Satellite view. All demo numbers are tagged <span className="font-mono">DEMO_DATA</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('satellite')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Open 3D Satellite Map
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setDirPage(1);
                  loadDirectory(1);
                }}
                className="flex flex-wrap gap-3"
              >
                <input
                  value={dirQuery}
                  onChange={(e) => setDirQuery(e.target.value)}
                  placeholder="Search agency name, city, colony, code..."
                  className="flex-1 min-w-[220px] rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-900"
                />
                <select value={dirProvince} onChange={(e) => setDirProvince(e.target.value)} className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-900">
                  <option value="">All Provinces</option>
                  {geography.map((p) => <option key={p.code} value={p.name}>{p.name}</option>)}
                </select>
                <select value={dirTier} onChange={(e) => setDirTier(e.target.value)} className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs focus:border-blue-600 outline-none dark:border-slate-700 dark:bg-slate-900">
                  <option value="ALL">All Tiers</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                  <option value="PRO">PRO</option>
                  <option value="STARTER">STARTER</option>
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                >
                  Apply Filter
                </button>
              </form>

              <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-blue-100 bg-blue-50/70 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Code</th>
                      <th className="px-4 py-3 font-semibold">Agency Name</th>
                      <th className="px-4 py-3 font-semibold">Colony / Area</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Phone (Demo)</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">NTN</th>
                      <th className="px-4 py-3 font-semibold">Tier</th>
                      <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Location</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {directoryItems.map((ag) => (
                      <tr
                        key={ag.id}
                        onClick={() => handleOpenAgencyOnMap(ag)}
                        className="cursor-pointer transition-colors hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                      >
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {ag.agencyCode}
                        </td>
                        <td className="px-4 py-3 min-w-[200px]">
                          <p className="font-semibold text-slate-900 dark:text-white">{ag.brandName}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {ag.city}, {ag.province}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {ag.colony}
                          <div className="text-[10px] font-mono text-amber-700 dark:text-amber-400">
                            {ag.sourceName}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                            <Phone className="w-3.5 h-3.5 shrink-0" />
                            {ag.phoneMasked}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                          {ag.ntnMasked}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] font-medium text-slate-700 dark:text-slate-300">
                          {ag.planTier}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenAgencyOnMap(ag);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 transition-colors"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            3D Map
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>Page {dirPage} of {Math.max(1, Math.ceil(directoryTotal / 15))}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={dirPage <= 1}
                    onClick={() => {
                      const next = dirPage - 1;
                      setDirPage(next);
                      loadDirectory(next);
                    }}
                    className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={dirPage * 15 >= directoryTotal}
                    onClick={() => {
                      const next = dirPage + 1;
                      setDirPage(next);
                      loadDirectory(next);
                    }}
                    className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 6B. GOOGLE MAPS 3D SATELLITE VIEW */}
          {activeTab === 'satellite' && (
            <div className="space-y-4 eos-fade-up">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Google Maps 3D Satellite — Agency Locator
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Inspect any agency office in tilted 3D hybrid satellite view. Rotate 90°, zoom closely, or open directions directly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('directory')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Back to Agency List
                </button>
              </div>

              <GoogleSatelliteMap
                points={satellitePoints}
                selectedId={selectedAgencyId}
                onSelect={(id) => {
                  setSelectedAgencyId(id);
                  const found = directoryItems.find((a) => a.id === id);
                  if (found) setSelectedAgency(found);
                }}
                showSidebarList
                heightClass="h-[540px]"
              />
            </div>
          )}

          {/* 7. IMPORTER & MEDIA MANIFEST */}
          {activeTab === 'importer' && (
            <div className="space-y-8 eos-fade-up">
              <div className="rounded-xl border border-blue-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Bulk CSV / JSON Importer (is_synthetic: false)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Validates with Zod, removes duplicates, normalizes PK phone numbers, and masks CNIC/NTN.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select value={importFormat} onChange={(e) => setImportFormat(e.target.value as 'csv' | 'json')} className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                      <option value="csv">CSV</option>
                      <option value="json">JSON</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleImportPreview}
                      className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                    >
                      Validate &amp; Mask
                    </button>
                  </div>
                </div>

                <textarea
                  rows={5}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  className="mt-4 w-full rounded-lg border border-blue-200 bg-blue-50/40 p-3 font-mono text-xs text-slate-800 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                />

                {importPreview && (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap gap-4 text-xs font-mono tabular-nums">
                      <span>Total: {importPreview.totalRows}</span>
                      <span className="text-blue-700 dark:text-blue-400">Valid: {importPreview.validCount}</span>
                      <span className="text-amber-700 dark:text-amber-400">Duplicates Skipped: {importPreview.duplicateCount}</span>
                      <span className="text-red-700 dark:text-red-400">Rejected: {importPreview.rejectedCount}</span>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-blue-100 dark:border-slate-800">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-blue-50/60 dark:bg-slate-950">
                          <tr>
                            <th className="px-3 py-2">Property</th>
                            <th className="px-3 py-2">City</th>
                            <th className="px-3 py-2">CNIC Masked</th>
                            <th className="px-3 py-2">NTN Masked</th>
                            <th className="px-3 py-2">Phone Masked</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {importPreview.accepted.map((r, i) => (
                            <tr key={i}>
                              <td className="px-3 py-2 font-medium">{String(r.property_title)}</td>
                              <td className="px-3 py-2">{String(r.city)}</td>
                              <td className="px-3 py-2 font-mono">{String(r.cnic_masked)}</td>
                              <td className="px-3 py-2 font-mono">{String(r.ntn_masked)}</td>
                              <td className="px-3 py-2 font-mono text-blue-700 dark:text-blue-400">{String(r.phone_masked)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Smart Media Catalog ({mediaStats.total.toLocaleString()} entries)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {mediaStats.base} core base assets expanded cleanly with zero external URLs.
                    </p>
                  </div>
                  <select
                    value={mediaCity}
                    onChange={(e) => {
                      setMediaCity(e.target.value);
                      loadMedia(e.target.value);
                    }}
                    className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">All Cities</option>
                    {['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Sialkot', 'Quetta', 'Gilgit', 'Muzaffarabad'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {mediaEntries.map((m) => (
                    <div key={m.asset_id} className="overflow-hidden rounded-lg border border-blue-100 bg-white eos-card-hover dark:border-slate-800 dark:bg-slate-900">
                      <SafePropertyImage src={m.local_path} alt={`${m.city} ${m.category}`} category={m.category} enableLightbox />
                      <div className="p-2.5 text-[11px]">
                        <p className="font-mono font-semibold text-slate-800 dark:text-slate-200">{m.asset_id}</p>
                        <p className="text-slate-500 truncate">{m.city} · {m.variant_tag}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* CUSTOMER INQUIRIES */}
          {activeTab === 'inquiries' && (
            <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white eos-fade-up dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between px-5 py-4 border-b border-blue-100 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Customer Inquiries &amp; Callbacks ({inquiries.length})
                  </h2>
                  <p className="text-xs text-slate-500">Messages submitted from property and agency pages.</p>
                </div>
              </div>
              {inquiries.length === 0 ? (
                <p className="p-6 text-xs text-slate-500">
                  {canViewAudit ? 'No customer inquiries received yet.' : 'Inquiries are visible to Super Admin, Agency Owner, and Property Manager roles.'}
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-blue-50/60 text-slate-700 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Sender</th>
                      <th className="px-4 py-3 font-semibold">Agency / Property</th>
                      <th className="px-4 py-3 font-semibold">Channel</th>
                      <th className="px-4 py-3 font-semibold">Message</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {inquiries.map((inq) => (
                      <tr key={inq.id}>
                        <td className="px-4 py-3 align-top">
                          <p className="font-semibold text-slate-900 dark:text-white">{inq.senderName}</p>
                          <p className="text-slate-500">{inq.senderEmail}</p>
                          <p className="font-mono text-[11px] text-blue-700 dark:text-blue-400">{inq.senderPhoneMasked}</p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-slate-900 dark:text-white">{inq.agencyName}</p>
                          <p className="text-slate-500">{inq.propertyTitle || 'General agency inquiry'}</p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                            {inq.channel}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-top max-w-xs text-slate-600 dark:text-slate-300">
                          {inq.message}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <select
                            value={inq.status}
                            onChange={async (e) => {
                              const nextStatus = e.target.value as 'NEW' | 'REPLIED' | 'RESOLVED';
                              try {
                                await apiRequest(`/api/inquiries/${encodeURIComponent(inq.id)}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: nextStatus }),
                                });
                                setInquiries((prev) =>
                                  prev.map((row) => (row.id === inq.id ? { ...row, status: nextStatus } : row))
                                );
                                flash(`Inquiry marked ${nextStatus}.`);
                              } catch (err) {
                                fail(err);
                              }
                            }}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          >
                            <option value="NEW">NEW</option>
                            <option value="REPLIED">REPLIED</option>
                            <option value="RESOLVED">RESOLVED</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* 8. SECURITY, AUDIT LOGS & RBAC */}
          {activeTab === 'security' && (
            <div className="space-y-6 eos-fade-up">
              {overview && (
                <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <div className="px-5 py-4 border-b border-blue-100 dark:border-slate-800">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      RBAC Permissions Matrix (6 Roles)
                    </h2>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-blue-50/60 dark:bg-slate-950 text-slate-700 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Capability</th>
                        {ALL_ROLES.map((r) => (
                          <th key={r} className="px-3 py-3 font-mono text-[10px] text-center">{r.replace('_', ' ')}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {overview.rbacMatrix.map((row) => (
                        <tr key={row.permission}>
                          <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">{row.permission}</td>
                          {ALL_ROLES.map((r) => (
                            <td key={r} className={`px-3 py-2.5 text-center font-mono ${row.roles[r] ? 'text-blue-700 dark:text-blue-400 font-semibold' : 'text-slate-400'}`}>
                              {row.roles[r] ? 'ALLOW' : '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="px-5 py-4 border-b border-blue-100 dark:border-slate-800">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Immutable Audit Logs ({auditLogs.length})
                  </h2>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500">
                    Audit logs are restricted to Super Admin, Agency Owner, and Property Manager roles.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-blue-50/60 dark:bg-slate-950 text-slate-700 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Timestamp</th>
                        <th className="px-4 py-3 font-semibold">Actor</th>
                        <th className="px-4 py-3 font-semibold">Action</th>
                        <th className="px-4 py-3 font-semibold">Entity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {auditLogs.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-2.5 font-mono text-[11px] tabular-nums text-slate-500">
                            {new Date(a.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                            {a.actorName} <span className="text-slate-400">({a.actorRole})</span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-blue-700 dark:text-blue-400">{a.action}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-500">{a.entityType}:{a.entityId}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      <CopilotPanel
        open={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        user={user}
        proposals={proposals}
        aiConfigured={aiConfigured}
        onRefresh={loadWorkspace}
      />
    </div>
  );
}
