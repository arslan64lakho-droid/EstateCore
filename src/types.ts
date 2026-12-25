export type UserRole =
  | 'SUPER_ADMIN'
  | 'AGENCY_OWNER'
  | 'PROPERTY_MANAGER'
  | 'LANDLORD'
  | 'TENANT'
  | 'MAINTENANCE_STAFF'
  | 'CUSTOMER';

export type PropertyCategory =
  | 'APARTMENT'
  | 'HOUSE'
  | 'COMMERCIAL'
  | 'RETAIL'
  | 'PLOT'
  | 'WAREHOUSE'
  | 'SHOWROOM';

export type ListingMode = 'RENT' | 'SALE' | 'BOTH';

export type LeaseStatus = 'DRAFT' | 'ACTIVE' | 'EXPIRING' | 'TERMINATED';

export type LedgerEntryType =
  | 'RENT_INVOICE'
  | 'RENT_PAYMENT'
  | 'DEPOSIT_HELD'
  | 'DEPOSIT_REFUND'
  | 'EXPENSE_REPAIR'
  | 'COMMISSION'
  | 'PAYOUT'
  | 'ADJUSTMENT';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface GeographyCity {
  name: string;
  district: string;
  lat: number;
  lng: number;
  colonies: Array<{ name: string; zoneType: string }>;
}

export interface GeographyProvince {
  code: string;
  name: string;
  cities: GeographyCity[];
}

export interface PropertyItem {
  id: string;
  agencyId: string;
  agencyName: string;
  title: string;
  unitLabel: string;
  category: PropertyCategory;
  listingMode: ListingMode;
  pricePkr: number;
  monthlyRentPkr: number;
  areaLabel: string;
  bedrooms: number;
  bathrooms: number;
  province: string;
  city: string;
  colony: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  placeId: string;
  serviceRadiusKm: number;
  imageUrl: string;
  fallbackCategory: PropertyCategory;
  landlordName: string;
  tenantName?: string | null;
  status: 'LISTED' | 'OCCUPIED' | 'MAINTENANCE' | 'ARCHIVED';
  highlightNote: string;
  nearbyAmenities: string[];
  isSynthetic: boolean;
  sourceName: string;
  createdAt: string;
  description?: string;
  gallery?: string[];
  parkingSpaces?: number;
  floorLevel?: string;
  yearBuilt?: number;
  furnishing?: 'FURNISHED' | 'SEMI_FURNISHED' | 'UNFURNISHED';
  utilities?: string[];
  features?: string[];
  securityDepositPkr?: number;
  agencyPhone?: string;
  agencyWhatsapp?: string;
  agencyEmail?: string;
  agencyLicense?: string;
}

export interface AgencyDirectoryItem {
  id: string;
  agencyCode: string;
  brandName: string;
  legalName: string;
  licenseNo: string;
  ntnMasked: string;
  phoneMasked: string;
  planTier: 'STARTER' | 'PRO' | 'ENTERPRISE';
  commissionPct: number;
  province: string;
  city: string;
  colony: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  serviceRadiusKm: number;
  status: string;
  isSynthetic: boolean;
  sourceName: string;
  email?: string;
  whatsapp?: string;
  officeHours?: string;
  activeListingsCount?: number;
}

export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  agencyId: string | null;
  agencyName: string;
  cnicMasked: string;
  mfaEnabled: boolean;
}

export interface LeaseItem {
  id: string;
  agencyId: string;
  propertyId: string;
  propertyTitle: string;
  unitCode: string;
  tenantUserId: string;
  tenantName: string;
  landlordName: string;
  status: LeaseStatus;
  startDate: string;
  endDate: string;
  monthlyRentPkr: number;
  securityDepositPkr: number;
  isSynthetic: boolean;
  updatedAt: string;
}

export interface LedgerEntryItem {
  id: string;
  agencyId: string;
  leaseId: string | null;
  propertyTitle: string;
  entryType: LedgerEntryType;
  amountPkr: number;
  direction: 'CREDIT' | 'DEBIT' | 'CHARGE';
  referenceNo: string;
  note: string;
  recordedBy: string;
  isSynthetic: boolean;
  createdAt: string;
}

export interface MaintenanceTicketItem {
  id: string;
  agencyId: string;
  propertyId: string;
  propertyTitle: string;
  city: string;
  colony: string;
  title: string;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  assignedToId: string | null;
  assignedToName: string | null;
  latitude: number;
  longitude: number;
  estimatedDistanceKm: number | null;
  suggestedTech?: { id: string; name: string; distanceKm: number } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ViewingItem {
  id: string;
  agencyId: string;
  propertyId: string;
  propertyTitle: string;
  city: string;
  visitorName: string;
  visitorEmail: string;
  visitorPhoneMasked: string;
  preferredDate: string;
  pinLatitude: number | null;
  pinLongitude: number | null;
  status: string;
  notes: string;
  createdAt: string;
  userId?: string | null;
}

export interface InquiryItem {
  id: string;
  agencyId: string;
  agencyName: string;
  agencyPhone: string;
  propertyId: string | null;
  propertyTitle: string | null;
  userId: string | null;
  senderName: string;
  senderEmail: string;
  senderPhoneMasked: string;
  channel: 'MESSAGE' | 'WHATSAPP' | 'CALLBACK' | 'EMAIL';
  message: string;
  status: 'NEW' | 'REPLIED' | 'RESOLVED';
  createdAt: string;
}

export interface AccountDashboard {
  user: SessionUser;
  savedProperties: PropertyItem[];
  inquiries: InquiryItem[];
  viewings: ViewingItem[];
}

export interface AuditLogItem {
  id: string;
  agencyId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CopilotProposalItem {
  id: string;
  agencyId: string;
  kind: string;
  title: string;
  summary: string;
  draftContent: string;
  targetEntityId: string | null;
  amountPkr: number | null;
  requiresApproval: boolean;
  status: 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'INFORMATIONAL';
  createdAt: string;
}

export interface RbacRow {
  permission: string;
  roles: Record<UserRole, boolean>;
}

export interface DashboardOverview {
  scopeLabel: string;
  metrics: {
    propertiesCount: number;
    activeLeases: number;
    occupancyRate: number;
    totalCollectedPkr: number;
    totalInvoicedPkr: number;
    depositsHeldPkr: number;
    openTickets: number;
    pendingViewings: number;
    syntheticAgencyScale: number;
  };
  monthlyCashflow: Array<{ month: string; collected: number; expenses: number }>;
  rbacMatrix: RbacRow[];
}

export interface MediaManifestEntry {
  asset_id: string;
  province: string;
  city: string;
  colony: string;
  category: string;
  listing_mode: string;
  variant_tag: string;
  aspect_ratio: string;
  base_asset: string;
  local_path: string;
  fallback_path: string;
  is_synthetic: boolean;
}

export function formatPkr(amount: number): string {
  if (!Number.isFinite(amount)) return 'PKR 0';
  if (amount >= 10000000) {
    return `PKR ${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `PKR ${(amount / 100000).toFixed(2)} Lac`;
  }
  return `PKR ${amount.toLocaleString('en-PK')}`;
}

export function formatPkrExact(amount: number): string {
  return `PKR ${Math.round(amount).toLocaleString('en-PK')}`;
}

export type SourcePlatform =
  | 'WEB'
  | 'TIKTOK'
  | 'YOUTUBE'
  | 'FACEBOOK'
  | 'INSTAGRAM'
  | 'GOOGLE'
  | 'DIRECT'
  | 'CAMPAIGN'
  | 'REFERRAL';

export type PaymentStatus =
  | 'PENDING'
  | 'DEPOSIT_PAID'
  | 'PARTIAL'
  | 'PAID'
  | 'REFUNDED'
  | 'CANCELLED';

export type OwnershipStatus =
  | 'INITIATED'
  | 'UNDER_VERIFICATION'
  | 'RESERVED'
  | 'OWNED'
  | 'TRANSFERRED'
  | 'CANCELLED';

export interface TransactionDocument {
  id: string;
  label: string;
  fileName: string;
  url: string;
  uploadedAt: string;
}

export interface TransactionStatusEvent {
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  note: string;
}

export interface BuyerItem {
  id: string;
  userId: string | null;
  primaryAgencyId: string | null;
  primaryAgencyName: string;
  fullName: string;
  email: string;
  phoneMasked: string;
  cnicMasked: string;
  province: string;
  city: string;
  kycStatus: 'PENDING' | 'VERIFIED' | 'FLAGGED' | 'REJECTED';
  totalSpentPkr: number;
  sourcePlatform: SourcePlatform;
  verifiedById: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  dealsCount?: number;
  latestPropertyTitle?: string | null;
}

export interface PropertyTransactionItem {
  id: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  propertyId: string;
  propertyTitle: string;
  agencyId: string;
  agencyName: string;
  agentUserId: string | null;
  agentName: string;
  dealType: 'PURCHASE' | 'RESERVATION';
  pricePkr: number;
  currency: string;
  paymentStatus: PaymentStatus;
  ownershipStatus: OwnershipStatus;
  referenceNo: string;
  documents: TransactionDocument[];
  sourcePlatform: SourcePlatform;
  campaignTag: string;
  originRegion: string;
  ipMasked: string;
  countryCode: string;
  mapsPlaceId: string;
  lat: number;
  lng: number;
  formattedAddress: string;
  statusHistory: TransactionStatusEvent[];
  verifiedById: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BuyerDetailResponse {
  buyer: BuyerItem;
  transactions: PropertyTransactionItem[];
}

export interface ActiveSessionItem {
  jti: string;
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  agencyId: string | null;
  userAgent: string;
  ipMasked: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface AdminUserItem {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  agencyId: string | null;
  agencyName: string;
  cnicMasked: string;
  phoneMasked: string;
  mfaEnabled: boolean;
  isActive: boolean;
  activeSessionsCount: number;
}

export interface AuthConfig {
  googleOAuthEnabled: boolean;
  googleClientId: string | null;
  demoMode: boolean;
}
