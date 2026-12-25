export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  AGENCY_OWNER = 'AGENCY_OWNER',
  PROPERTY_MANAGER = 'PROPERTY_MANAGER',
  LANDLORD = 'LANDLORD',
  TENANT = 'TENANT',
  MAINTENANCE_STAFF = 'MAINTENANCE_STAFF',
  CUSTOMER = 'CUSTOMER',
}

export enum LeaseStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  EXPIRING = 'EXPIRING',
  TERMINATED = 'TERMINATED',
}

export enum LedgerEntryType {
  RENT_INVOICE = 'RENT_INVOICE',
  RENT_PAYMENT = 'RENT_PAYMENT',
  DEPOSIT_HELD = 'DEPOSIT_HELD',
  DEPOSIT_REFUND = 'DEPOSIT_REFUND',
  EXPENSE_REPAIR = 'EXPENSE_REPAIR',
  COMMISSION = 'COMMISSION',
  PAYOUT = 'PAYOUT',
  ADJUSTMENT = 'ADJUSTMENT',
}

export enum PropertyCategory {
  APARTMENT = 'APARTMENT',
  HOUSE = 'HOUSE',
  COMMERCIAL = 'COMMERCIAL',
  RETAIL = 'RETAIL',
  PLOT = 'PLOT',
  WAREHOUSE = 'WAREHOUSE',
  SHOWROOM = 'SHOWROOM',
}

export enum ListingMode {
  RENT = 'RENT',
  SALE = 'SALE',
  BOTH = 'BOTH',
}

export enum TicketPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export enum TicketStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
}

export interface GeographyCity {
  name: string;
  district: string;
  lat: number;
  lng: number;
  colonies: Array<{ name: string; zoneType: 'PHASE' | 'BLOCK' | 'SECTOR' | 'SOCIETY' }>;
}

export interface GeographyProvince {
  code: string;
  name: string;
  cities: GeographyCity[];
}

export interface AgencyRecord {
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
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED';
  isSynthetic: boolean;
  sourceName: string;
}

export interface UserRecord {
  id: string;
  agencyId: string | null; // null only for SUPER_ADMIN
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  cnicMasked: string;
  phoneMasked: string;
  mfaEnabled: boolean;
  isActive: boolean;
  baseLat?: number;
  baseLng?: number;
}

export interface PropertyRecord {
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
  tenantName: string | null;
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

export interface LeaseRecord {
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

export interface LedgerEntryRecord {
  id: string;
  agencyId: string;
  leaseId: string | null;
  propertyTitle: string;
  entryType: LedgerEntryType;
  amountPkr: number; // positive credit/inflow or invoice depending on type; explicit direction below
  direction: 'CREDIT' | 'DEBIT' | 'CHARGE';
  referenceNo: string;
  note: string;
  recordedBy: string;
  isSynthetic: boolean;
  createdAt: string;
}

export interface MaintenanceTicketRecord {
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
  isSynthetic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ViewingRecord {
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
  status: 'REQUESTED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
  notes: string;
  createdAt: string;
  userId?: string | null;
}

export interface InquiryRecord {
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

export interface ContactMessageRecord {
  id: string;
  fullName: string;
  email: string;
  phoneMasked: string;
  topic: string;
  message: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  agencyId: string;
  actorUserId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CopilotProposal {
  id: string;
  agencyId: string;
  kind:
    | 'LEASE_TERMINATION'
    | 'RENT_WAIVER'
    | 'PAYOUT_RELEASE'
    | 'ROLE_CHANGE'
    | 'REMINDER_DRAFT'
    | 'MAINTENANCE_TRIAGE'
    | 'YIELD_SUMMARY'
    | 'PROPERTY_MATCH';
  title: string;
  summary: string;
  draftContent: string;
  targetEntityId: string | null;
  amountPkr: number | null;
  requiresApproval: boolean;
  status: 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'INFORMATIONAL';
  createdAt: string;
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

export type TransactionDealType = 'PURCHASE' | 'RESERVATION';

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

export interface BuyerRecord {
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
}

export interface PropertyTransactionRecord {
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
  dealType: TransactionDealType;
  pricePkr: number;
  currency: string;
  paymentStatus: PaymentStatus;
  ownershipStatus: OwnershipStatus;
  referenceNo: string;
  documents: TransactionDocument[];
  // Acquisition attribution & location intelligence
  sourcePlatform: SourcePlatform;
  campaignTag: string;
  originRegion: string;
  ipMasked: string;
  countryCode: string;
  mapsPlaceId: string;
  lat: number;
  lng: number;
  formattedAddress: string;
  // Immutable lineage & verification
  statusHistory: TransactionStatusEvent[];
  verifiedById: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveSessionRecord {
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
