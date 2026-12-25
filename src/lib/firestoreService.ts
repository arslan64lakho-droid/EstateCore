import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { apiRequest } from './api';
import {
  DEFAULT_FOUNDER_PROFILE,
  type FounderProfileData,
} from '../data/founderDefault';

export type CloudRole = 'CUSTOMER' | 'AGENCY_OWNER' | 'SUPER_ADMIN';

export interface CloudUserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  countryCode?: string;
  countryIso?: string;
  city?: string;
  role: CloudRole;
  agencyId?: string;
  agencyName?: string;
  authProvider: 'google' | 'password';
  photoUrl?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CloudAgency {
  id: string;
  brandName: string;
  legalName?: string;
  licenseNo: string;
  ownerUserId: string;
  ownerName?: string;
  ownerEmail: string;
  phone?: string;
  countryCode?: string;
  city: string;
  province?: string;
  address?: string;
  description?: string;
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CloudAgencyApplication {
  id: string;
  applicantUserId: string;
  applicantName: string;
  applicantEmail: string;
  brandName: string;
  licenseNo: string;
  phone: string;
  countryCode?: string;
  countryIso?: string;
  city: string;
  province?: string;
  message?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  agencyId?: string;
  reviewedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CloudAgencyMessage {
  id: string;
  applicationId: string;
  applicantUserId: string;
  senderId: string;
  senderName: string;
  senderRole: CloudRole;
  body: string;
  createdAt?: Timestamp | null;
}

export type BookingStatus =
  | 'REQUESTED'
  | 'NEGOTIATING'
  | 'CONFIRMED'
  | 'SOLD'
  | 'CANCELLED';

export interface CloudBooking {
  id: string;
  propertyId: string;
  propertyTitle: string;
  pricePkr: number;
  dealType: 'RESERVATION' | 'PURCHASE' | 'INQUIRY';
  agencyId: string;
  agencyName: string;
  agencyOwnerId?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  buyerCountryCode?: string;
  city?: string;
  sourcePlatform?: string;
  status: BookingStatus;
  notes?: string;
  soldByName?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CloudBookingMessage {
  id: string;
  bookingId: string;
  buyerId: string;
  agencyOwnerId?: string;
  agencyId?: string;
  senderId: string;
  senderName: string;
  senderRole: CloudRole;
  body: string;
  createdAt?: Timestamp | null;
}

export interface CloudManagedProperty {
  id: string;
  title: string;
  city: string;
  areaLabel?: string;
  category?: string;
  pricePkr: number;
  agencyId: string;
  agencyName?: string;
  ownerUserId: string;
  description?: string;
  status: 'LISTED' | 'RESERVED' | 'SOLD' | 'ARCHIVED';
  soldToBuyerName?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type NotificationType =
  | 'BOOKING'
  | 'AGENCY_REQUEST'
  | 'AGENCY_APPROVED'
  | 'AGENCY_REJECTED'
  | 'SOLD'
  | 'SYSTEM';

export interface CloudNotification {
  id: string;
  recipientUserId?: string;
  recipientRole?: 'SUPER_ADMIN';
  title: string;
  body: string;
  type: NotificationType;
  linkHash?: string;
  read: boolean;
  readAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface PublicVerificationRecord {
  refId: string;
  propertyTitle: string;
  city?: string;
  agencyName: string;
  buyerDisplay: string;
  pricePkr: number;
  dealType: 'RESERVATION' | 'PURCHASE' | 'INQUIRY';
  status: 'REQUESTED' | 'NEGOTIATING' | 'CONFIRMED' | 'SOLD' | 'CANCELLED' | 'OWNED' | 'RESERVED';
  verifiedByName?: string;
  issuerUid?: string;
  agencyOwnerId?: string;
  issuedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function maskBuyerName(fullName: string): string {
  const clean = (fullName || 'Verified Buyer').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].length > 2 ? `${parts[0].slice(0, 2)}***` : parts[0];
  }
  const firstInitial = parts[0].charAt(0).toUpperCase();
  const last = parts[parts.length - 1];
  return `${firstInitial}. ${last}`.slice(0, 60);
}

export function sanitizeRefId(raw: string): string {
  return (raw || 'ref').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
}

function makeSlugId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function formatTimestamp(ts?: Timestamp | null | string): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? ts : d.toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' });
  }
  if (typeof ts.toDate === 'function') {
    return ts.toDate().toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' });
  }
  return 'Just now';
}

// --- Users ---
export async function upsertUserProfile(
  fbUser: FirebaseUser,
  extras?: {
    fullName?: string;
    phone?: string;
    countryCode?: string;
    countryIso?: string;
    city?: string;
    authProvider?: 'google' | 'password';
  }
): Promise<CloudUserProfile> {
  const path = `users/${fbUser.uid}`;
  const ref = doc(firestoreDb, 'users', fbUser.uid);
  const email = (fbUser.email || '').trim().toLowerCase();
  const isBootstrappedAdmin =
    fbUser.emailVerified && email === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase();

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const prev = snap.data() as CloudUserProfile;
      const patch: Record<string, unknown> = {
        fullName: (extras?.fullName || fbUser.displayName || prev.fullName || 'EstateOS User').slice(0, 120),
        updatedAt: serverTimestamp(),
      };
      if (extras?.phone !== undefined) patch.phone = extras.phone.slice(0, 32);
      if (extras?.countryCode !== undefined) patch.countryCode = extras.countryCode.slice(0, 10);
      if (extras?.countryIso !== undefined) patch.countryIso = extras.countryIso.slice(0, 4);
      if (extras?.city !== undefined) patch.city = extras.city.slice(0, 80);
      if (fbUser.photoURL) patch.photoUrl = fbUser.photoURL.slice(0, 500);
      await updateDoc(ref, patch);
      return {
        ...prev,
        fullName: String(patch.fullName),
        phone: (patch.phone as string) ?? prev.phone,
        countryCode: (patch.countryCode as string) ?? prev.countryCode,
        countryIso: (patch.countryIso as string) ?? prev.countryIso,
        city: (patch.city as string) ?? prev.city,
        photoUrl: (patch.photoUrl as string) ?? prev.photoUrl,
        role: isBootstrappedAdmin ? 'SUPER_ADMIN' : prev.role,
      };
    }

    const role: CloudRole = isBootstrappedAdmin ? 'SUPER_ADMIN' : 'CUSTOMER';
    const docData: Record<string, unknown> = {
      uid: fbUser.uid,
      fullName: (extras?.fullName || fbUser.displayName || email.split('@')[0] || 'EstateOS User').slice(0, 120),
      email: email.slice(0, 180),
      role,
      authProvider: extras?.authProvider || 'google',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (extras?.phone) docData.phone = extras.phone.slice(0, 32);
    if (extras?.countryCode) docData.countryCode = extras.countryCode.slice(0, 10);
    if (extras?.countryIso) docData.countryIso = extras.countryIso.slice(0, 4);
    if (extras?.city) docData.city = extras.city.slice(0, 80);
    if (fbUser.photoURL) docData.photoUrl = fbUser.photoURL.slice(0, 500);

    await setDoc(ref, docData);
    return {
      uid: fbUser.uid,
      fullName: String(docData.fullName),
      email,
      role,
      authProvider: (docData.authProvider as 'google' | 'password'),
      phone: docData.phone as string | undefined,
      countryCode: docData.countryCode as string | undefined,
      countryIso: docData.countryIso as string | undefined,
      city: docData.city as string | undefined,
      photoUrl: docData.photoUrl as string | undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<CloudUserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'users', uid));
    return snap.exists() ? (snap.data() as CloudUserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function listAllUsers(): Promise<CloudUserProfile[]> {
  try {
    const q = query(collection(firestoreDb, 'users'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CloudUserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

// --- Agencies ---
export async function listCloudAgencies(ownerUid?: string): Promise<CloudAgency[]> {
  try {
    const q = ownerUid
      ? query(collection(firestoreDb, 'agencies'), where('ownerUserId', '==', ownerUid), limit(50))
      : query(collection(firestoreDb, 'agencies'), where('status', '==', 'ACTIVE'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CloudAgency);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'agencies');
  }
}

export async function listAllCloudAgenciesForAdmin(): Promise<CloudAgency[]> {
  try {
    const q = query(collection(firestoreDb, 'agencies'), orderBy('createdAt', 'desc'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CloudAgency);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'agencies');
  }
}

export async function updateCloudAgency(
  agencyId: string,
  patch: Partial<Pick<CloudAgency, 'brandName' | 'legalName' | 'phone' | 'countryCode' | 'city' | 'province' | 'address' | 'description' | 'status'>>
): Promise<void> {
  const path = `agencies/${agencyId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    Object.entries(patch).forEach(([k, v]) => {
      if (v !== undefined) clean[k] = v;
    });
    await updateDoc(doc(firestoreDb, 'agencies', agencyId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Agency Applications & Super Admin Direct Chat ---
export async function submitAgencyApplication(input: {
  applicantUserId: string;
  applicantName: string;
  applicantEmail: string;
  brandName: string;
  licenseNo: string;
  phone: string;
  countryCode: string;
  countryIso: string;
  city: string;
  province?: string;
  message?: string;
}): Promise<string> {
  const id = makeSlugId('app');
  const path = `agency_applications/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      applicantUserId: input.applicantUserId,
      applicantName: input.applicantName.slice(0, 120),
      applicantEmail: input.applicantEmail.slice(0, 180),
      brandName: input.brandName.slice(0, 140),
      licenseNo: input.licenseNo.slice(0, 60),
      phone: input.phone.slice(0, 32),
      countryCode: input.countryCode.slice(0, 10),
      countryIso: input.countryIso.slice(0, 4),
      city: input.city.slice(0, 80),
      status: 'PENDING',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.province) payload.province = input.province.slice(0, 80);
    if (input.message) payload.message = input.message.slice(0, 1000);
    await setDoc(doc(firestoreDb, 'agency_applications', id), payload);
    // Notify Super Admin live
    void createNotification({
      recipientRole: 'SUPER_ADMIN',
      title: 'New Agency Join Request',
      body: `${input.brandName} (${input.city}) requested approval.`,
      type: 'AGENCY_REQUEST',
      linkHash: '#/admin/applications',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listAgencyApplications(
  isSuperAdmin: boolean,
  applicantUid?: string
): Promise<CloudAgencyApplication[]> {
  try {
    const q = isSuperAdmin
      ? query(collection(firestoreDb, 'agency_applications'), orderBy('createdAt', 'desc'), limit(150))
      : query(
          collection(firestoreDb, 'agency_applications'),
          where('applicantUserId', '==', applicantUid || ''),
          limit(50)
        );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => d.data() as CloudAgencyApplication);
    return rows.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'agency_applications');
  }
}

export async function approveAgencyApplication(
  application: CloudAgencyApplication,
  reviewerName: string
): Promise<string> {
  const agencyId = makeSlugId('agency');
  const path = `agency_applications/${application.id}`;
  try {
    const batch = writeBatch(firestoreDb);

    batch.set(doc(firestoreDb, 'agencies', agencyId), {
      id: agencyId,
      brandName: application.brandName.slice(0, 140),
      legalName: application.brandName.slice(0, 180),
      licenseNo: application.licenseNo.slice(0, 60),
      ownerUserId: application.applicantUserId,
      ownerName: application.applicantName.slice(0, 120),
      ownerEmail: application.applicantEmail.slice(0, 180),
      phone: application.phone.slice(0, 32),
      countryCode: (application.countryCode || '+92').slice(0, 10),
      city: application.city.slice(0, 80),
      province: (application.province || 'Punjab').slice(0, 80),
      status: 'ACTIVE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(firestoreDb, 'agency_applications', application.id), {
      status: 'APPROVED',
      agencyId,
      reviewedBy: reviewerName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(firestoreDb, 'users', application.applicantUserId), {
      role: 'AGENCY_OWNER',
      agencyId,
      agencyName: application.brandName.slice(0, 160),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    void createNotification({
      recipientUserId: application.applicantUserId,
      title: 'Agency Approved!',
      body: `${application.brandName} is now active. Open your Agency Portal to manage properties and bookings.`,
      type: 'AGENCY_APPROVED',
      linkHash: '#/agency-portal',
    });
    return agencyId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function rejectAgencyApplication(
  applicationId: string,
  reviewerName: string,
  applicantUserId?: string,
  brandName?: string
): Promise<void> {
  const path = `agency_applications/${applicationId}`;
  try {
    await updateDoc(doc(firestoreDb, 'agency_applications', applicationId), {
      status: 'REJECTED',
      reviewedBy: reviewerName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    if (applicantUserId) {
      void createNotification({
        recipientUserId: applicantUserId,
        title: 'Agency Application Update',
        body: `Your request for ${brandName || 'your agency'} was not approved yet. Reply in Agency Join chat for details.`,
        type: 'AGENCY_REJECTED',
        linkHash: '#/agency-join',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function sendAgencyMessage(input: {
  applicationId: string;
  applicantUserId: string;
  senderId: string;
  senderName: string;
  senderRole: CloudRole;
  body: string;
}): Promise<void> {
  try {
    await addDoc(collection(firestoreDb, 'agency_messages'), {
      applicationId: input.applicationId,
      applicantUserId: input.applicantUserId,
      senderId: input.senderId,
      senderName: input.senderName.slice(0, 120),
      senderRole: input.senderRole,
      body: input.body.trim().slice(0, 1200),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'agency_messages');
  }
}

export function subscribeAgencyMessages(
  applicationId: string,
  isSuperAdmin: boolean,
  applicantUid: string,
  onData: (messages: CloudAgencyMessage[]) => void
): Unsubscribe {
  const constraints = isSuperAdmin
    ? [where('applicationId', '==', applicationId), limit(150)]
    : [
        where('applicationId', '==', applicationId),
        where('applicantUserId', '==', applicantUid),
        limit(150),
      ];
  const q = query(collection(firestoreDb, 'agency_messages'), ...constraints);
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudAgencyMessage, 'id'>) }));
      items.sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
      onData(items);
    },
    (err) => {
      console.error('Agency messages snapshot error:', err.message);
    }
  );
}

// --- Bookings & SOLD control ---
export async function createCloudBooking(input: {
  propertyId: string;
  propertyTitle: string;
  pricePkr: number;
  dealType: 'RESERVATION' | 'PURCHASE' | 'INQUIRY';
  agencyId: string;
  agencyName: string;
  agencyOwnerId?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  buyerCountryCode?: string;
  city?: string;
  sourcePlatform?: string;
  notes?: string;
}): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      propertyId: input.propertyId.slice(0, 128),
      propertyTitle: input.propertyTitle.slice(0, 180),
      pricePkr: Number.isFinite(input.pricePkr) ? Math.max(0, input.pricePkr) : 0,
      dealType: input.dealType,
      agencyId: input.agencyId.slice(0, 128),
      agencyName: input.agencyName.slice(0, 140),
      buyerId: input.buyerId,
      buyerName: input.buyerName.slice(0, 120),
      buyerEmail: input.buyerEmail.slice(0, 180),
      status: 'REQUESTED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.agencyOwnerId) payload.agencyOwnerId = input.agencyOwnerId;
    if (input.buyerPhone) payload.buyerPhone = input.buyerPhone.slice(0, 32);
    if (input.buyerCountryCode) payload.buyerCountryCode = input.buyerCountryCode.slice(0, 10);
    if (input.city) payload.city = input.city.slice(0, 80);
    if (input.sourcePlatform) payload.sourcePlatform = input.sourcePlatform.slice(0, 40);
    if (input.notes) payload.notes = input.notes.slice(0, 1000);

    const ref = await addDoc(collection(firestoreDb, 'bookings'), payload);
    // Notify Super Admin & Agency Owner
    void createNotification({
      recipientRole: 'SUPER_ADMIN',
      title: `New ${input.dealType}: ${input.propertyTitle}`,
      body: `${input.buyerName} submitted a request via ${input.agencyName}.`,
      type: 'BOOKING',
      linkHash: '#/admin/bookings',
    });
    if (input.agencyOwnerId) {
      void createNotification({
        recipientUserId: input.agencyOwnerId,
        title: 'New Customer Order',
        body: `${input.buyerName} requested "${input.propertyTitle}". Open Agency Portal to reply.`,
        type: 'BOOKING',
        linkHash: '#/agency-portal',
      });
    }
    // Create public non-PII QR verification proof
    void upsertVerificationRecord({
      refId: sanitizeRefId(ref.id),
      propertyTitle: input.propertyTitle,
      city: input.city,
      agencyName: input.agencyName,
      buyerDisplay: maskBuyerName(input.buyerName),
      pricePkr: Number.isFinite(input.pricePkr) ? Math.max(0, input.pricePkr) : 0,
      dealType: input.dealType,
      status: 'REQUESTED',
      issuerUid: input.buyerId,
      agencyOwnerId: input.agencyOwnerId,
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'bookings');
  }
}

export async function listCloudBookings(
  mode: 'admin' | 'agency' | 'buyer',
  uid: string
): Promise<CloudBooking[]> {
  try {
    const q =
      mode === 'admin'
        ? query(collection(firestoreDb, 'bookings'), orderBy('createdAt', 'desc'), limit(200))
        : mode === 'agency'
          ? query(collection(firestoreDb, 'bookings'), where('agencyOwnerId', '==', uid), limit(150))
          : query(collection(firestoreDb, 'bookings'), where('buyerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudBooking, 'id'>) }));
    return items.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

export async function updateCloudBookingStatus(
  bookingId: string,
  status: BookingStatus,
  options?: {
    notes?: string;
    soldByName?: string;
    propertyId?: string;
    propertyTitle?: string;
    city?: string;
    agencyName?: string;
    agencyOwnerId?: string;
    buyerId?: string;
    buyerName?: string;
    pricePkr?: number;
    dealType?: 'RESERVATION' | 'PURCHASE' | 'INQUIRY';
  }
): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    const patch: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (options?.notes !== undefined) patch.notes = options.notes.slice(0, 1000);
    if (status === 'SOLD' && options?.soldByName) patch.soldByName = options.soldByName.slice(0, 120);
    await updateDoc(doc(firestoreDb, 'bookings', bookingId), patch);

    // If marking SOLD and this matches a managed property doc, mark that property SOLD too
    if (status === 'SOLD' && options?.propertyId) {
      const propRef = doc(firestoreDb, 'managed_properties', options.propertyId);
      const propSnap = await getDoc(propRef);
      if (propSnap.exists()) {
        await updateDoc(propRef, {
          status: 'SOLD',
          soldToBuyerName: (options.buyerName || 'Verified Buyer').slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Update public QR verification proof if details available
    if (options?.propertyTitle && options?.agencyName && options?.buyerName) {
      void upsertVerificationRecord({
        refId: sanitizeRefId(bookingId),
        propertyTitle: options.propertyTitle,
        city: options.city,
        agencyName: options.agencyName,
        buyerDisplay: maskBuyerName(options.buyerName),
        pricePkr: options.pricePkr ?? 0,
        dealType: options.dealType ?? 'PURCHASE',
        status,
        verifiedByName: status === 'SOLD' ? options.soldByName : undefined,
        agencyOwnerId: options.agencyOwnerId,
      });
    }

    // Notify buyer (and agency on SOLD)
    if (options?.buyerId) {
      void createNotification({
        recipientUserId: options.buyerId,
        title: status === 'SOLD' ? 'Property Ownership Locked (SOLD)!' : `Booking Status: ${status}`,
        body: `"${options.propertyTitle || 'Your property'}" is now ${status}. Download your PDF receipt & QR certificate.`,
        type: status === 'SOLD' ? 'SOLD' : 'BOOKING',
        linkHash: `#/verify/${encodeURIComponent(sanitizeRefId(bookingId))}`,
      });
    }
    if (status === 'SOLD' && options?.agencyOwnerId) {
      void createNotification({
        recipientUserId: options.agencyOwnerId,
        title: 'Deal Marked SOLD by Super Admin',
        body: `"${options.propertyTitle || 'Property'}" deal is finalized and verified.`,
        type: 'SOLD',
        linkHash: '#/agency-portal',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function sendBookingMessage(input: {
  bookingId: string;
  buyerId: string;
  agencyOwnerId?: string;
  agencyId?: string;
  senderId: string;
  senderName: string;
  senderRole: CloudRole;
  body: string;
}): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      bookingId: input.bookingId,
      buyerId: input.buyerId,
      senderId: input.senderId,
      senderName: input.senderName.slice(0, 120),
      senderRole: input.senderRole,
      body: input.body.trim().slice(0, 1200),
      createdAt: serverTimestamp(),
    };
    if (input.agencyOwnerId) payload.agencyOwnerId = input.agencyOwnerId;
    if (input.agencyId) payload.agencyId = input.agencyId;
    await addDoc(collection(firestoreDb, 'booking_messages'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'booking_messages');
  }
}

export function subscribeBookingMessages(
  booking: CloudBooking,
  mode: 'admin' | 'agency' | 'buyer',
  uid: string,
  onData: (messages: CloudBookingMessage[]) => void
): Unsubscribe {
  const constraints =
    mode === 'admin'
      ? [where('bookingId', '==', booking.id), limit(150)]
      : mode === 'agency'
        ? [where('bookingId', '==', booking.id), where('agencyOwnerId', '==', uid), limit(150)]
        : [where('bookingId', '==', booking.id), where('buyerId', '==', uid), limit(150)];
  const q = query(collection(firestoreDb, 'booking_messages'), ...constraints);
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudBookingMessage, 'id'>) }));
      items.sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
      onData(items);
    },
    (err) => {
      console.error('Booking messages snapshot error:', err.message);
    }
  );
}

// --- Managed Properties (Agency Portal & Super Admin) ---
export async function createManagedProperty(input: {
  title: string;
  city: string;
  areaLabel?: string;
  category?: string;
  pricePkr: number;
  agencyId: string;
  agencyName?: string;
  ownerUserId: string;
  description?: string;
}): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      title: input.title.slice(0, 180),
      city: input.city.slice(0, 80),
      pricePkr: Math.max(0, Number(input.pricePkr) || 0),
      agencyId: input.agencyId,
      ownerUserId: input.ownerUserId,
      status: 'LISTED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.areaLabel) payload.areaLabel = input.areaLabel.slice(0, 60);
    if (input.category) payload.category = input.category.slice(0, 40);
    if (input.agencyName) payload.agencyName = input.agencyName.slice(0, 140);
    if (input.description) payload.description = input.description.slice(0, 1500);
    const ref = await addDoc(collection(firestoreDb, 'managed_properties'), payload);
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'managed_properties');
  }
}

export async function listManagedProperties(ownerUid?: string): Promise<CloudManagedProperty[]> {
  try {
    const q = ownerUid
      ? query(collection(firestoreDb, 'managed_properties'), where('ownerUserId', '==', ownerUid), limit(100))
      : query(
          collection(firestoreDb, 'managed_properties'),
          where('status', 'in', ['LISTED', 'RESERVED', 'SOLD']),
          limit(100)
        );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudManagedProperty, 'id'>) }));
    return rows.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'managed_properties');
  }
}

export async function updateManagedProperty(
  propertyId: string,
  patch: Partial<Pick<CloudManagedProperty, 'title' | 'city' | 'areaLabel' | 'category' | 'pricePkr' | 'description' | 'status' | 'soldToBuyerName'>>
): Promise<void> {
  const path = `managed_properties/${propertyId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    Object.entries(patch).forEach(([k, v]) => {
      if (v !== undefined) clean[k] = v;
    });
    await updateDoc(doc(firestoreDb, 'managed_properties', propertyId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Public Founder Profile (readable by all, editable ONLY by Super Admin) ---
export async function loadFounderProfile(): Promise<FounderProfileData> {
  try {
    const snap = await getDoc(doc(firestoreDb, 'site_settings', 'founder'));
    if (snap.exists()) {
      const data = snap.data() as Partial<FounderProfileData>;
      return {
        ...DEFAULT_FOUNDER_PROFILE,
        ...data,
        badges: Array.isArray(data.badges) && data.badges.length > 0 ? data.badges : DEFAULT_FOUNDER_PROFILE.badges,
        techStack: Array.isArray(data.techStack) && data.techStack.length > 0 ? data.techStack : DEFAULT_FOUNDER_PROFILE.techStack,
        photoUrl: data.photoUrl || DEFAULT_FOUNDER_PROFILE.photoUrl,
      };
    }
  } catch {
    // fall back to backend API or default
  }
  try {
    const res = await fetch('/api/founder');
    if (res.ok) {
      const json = (await res.json()) as Partial<FounderProfileData>;
      return {
        ...DEFAULT_FOUNDER_PROFILE,
        ...json,
        photoUrl: json.photoUrl || DEFAULT_FOUNDER_PROFILE.photoUrl,
      };
    }
  } catch {
    // fall back to bundled default
  }
  return DEFAULT_FOUNDER_PROFILE;
}

export async function saveFounderProfile(input: FounderProfileData): Promise<FounderProfileData> {
  const payload = {
    name: input.name.trim().slice(0, 100),
    role: input.role.trim().slice(0, 180),
    tagline: input.tagline.trim().slice(0, 500),
    badges: input.badges.slice(0, 10).map((b) => b.slice(0, 60)),
    story: input.story.trim().slice(0, 4000),
    location: input.location.trim().slice(0, 140),
    university: (input.university || '').trim().slice(0, 220),
    visionTitle: (input.visionTitle || '').trim().slice(0, 160),
    visionText: (input.visionText || '').trim().slice(0, 1000),
    missionTitle: (input.missionTitle || '').trim().slice(0, 160),
    missionText: (input.missionText || '').trim().slice(0, 1000),
    quote: (input.quote || '').trim().slice(0, 800),
    githubUrl: (input.githubUrl || '').trim().slice(0, 300),
    contactEmail: (input.contactEmail || '').trim().slice(0, 180),
    techStack: input.techStack.slice(0, 30).map((t) => t.slice(0, 60)),
    photoUrl: input.photoUrl,
  };

  let savedToCloud = false;
  if (firebaseAuth.currentUser) {
    try {
      await setDoc(doc(firestoreDb, 'site_settings', 'founder'), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      savedToCloud = true;
    } catch (err) {
      console.error('Could not save founder profile to Firestore:', err);
    }
  }

  let savedToServer = false;
  try {
    await apiRequest('/api/founder', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    savedToServer = true;
  } catch (err) {
    if (!savedToCloud) {
      throw err;
    }
  }

  if (!savedToCloud && !savedToServer) {
    throw new Error('Could not save Founder profile. Please sign in as Super Admin and try again.');
  }
  return payload;
}

// --- Real-Time Notifications ---
export async function createNotification(input: {
  recipientUserId?: string;
  recipientRole?: 'SUPER_ADMIN';
  title: string;
  body: string;
  type: NotificationType;
  linkHash?: string;
}): Promise<void> {
  if (!firebaseAuth.currentUser) return;
  try {
    const id = makeSlugId('ntf');
    const payload: Record<string, unknown> = {
      title: input.title.slice(0, 160),
      body: input.body.slice(0, 500),
      type: input.type,
      read: false,
      createdAt: serverTimestamp(),
    };
    if (input.recipientUserId) payload.recipientUserId = input.recipientUserId;
    if (input.recipientRole) payload.recipientRole = input.recipientRole;
    if (input.linkHash) payload.linkHash = input.linkHash.slice(0, 180);
    await setDoc(doc(firestoreDb, 'notifications', id), payload);
  } catch (err) {
    console.warn('Notification emit skipped:', err instanceof Error ? err.message : err);
  }
}

export function subscribeNotifications(
  uid: string,
  isSuperAdmin: boolean,
  onData: (items: CloudNotification[]) => void
): Unsubscribe {
  const userQ = query(
    collection(firestoreDb, 'notifications'),
    where('recipientUserId', '==', uid),
    limit(40)
  );
  const adminQ = isSuperAdmin
    ? query(
        collection(firestoreDb, 'notifications'),
        where('recipientRole', '==', 'SUPER_ADMIN'),
        limit(40)
      )
    : null;

  let userItems: CloudNotification[] = [];
  let adminItems: CloudNotification[] = [];

  const emitMerged = () => {
    const map = new Map<string, CloudNotification>();
    [...userItems, ...adminItems].forEach((n) => map.set(n.id, n));
    const merged = Array.from(map.values()).sort(
      (a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
    );
    onData(merged);
  };

  const unsubUser = onSnapshot(
    userQ,
    (snap) => {
      userItems = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudNotification, 'id'>) }));
      emitMerged();
    },
    (err) => {
      console.warn('User notifications snapshot error:', err.message);
    }
  );

  const unsubAdmin = adminQ
    ? onSnapshot(
        adminQ,
        (snap) => {
          adminItems = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudNotification, 'id'>) }));
          emitMerged();
        },
        (err) => {
          console.warn('Admin notifications snapshot error:', err.message);
        }
      )
    : null;

  return () => {
    unsubUser();
    if (unsubAdmin) unsubAdmin();
  };
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(firestoreDb, 'notifications', notifId), {
      read: true,
      readAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Mark notification read failed:', err instanceof Error ? err.message : err);
  }
}

export async function markAllNotificationsRead(items: CloudNotification[]): Promise<void> {
  const unread = items.filter((n) => !n.read).slice(0, 40);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(firestoreDb);
    unread.forEach((n) => {
      batch.update(doc(firestoreDb, 'notifications', n.id), {
        read: true,
        readAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    console.warn('Mark all notifications read failed:', err instanceof Error ? err.message : err);
  }
}

// --- Public Non-PII QR Verification Certificates ---
export async function upsertVerificationRecord(input: {
  refId: string;
  propertyTitle: string;
  city?: string;
  agencyName: string;
  buyerDisplay: string;
  pricePkr: number;
  dealType: 'RESERVATION' | 'PURCHASE' | 'INQUIRY';
  status: PublicVerificationRecord['status'];
  verifiedByName?: string;
  issuerUid?: string;
  agencyOwnerId?: string;
}): Promise<string> {
  const cleanId = sanitizeRefId(input.refId);
  if (!firebaseAuth.currentUser) return cleanId;
  try {
    const ref = doc(firestoreDb, 'verifications', cleanId);
    const snap = await getDoc(ref);
    const base: Record<string, unknown> = {
      refId: cleanId,
      propertyTitle: input.propertyTitle.slice(0, 180),
      agencyName: input.agencyName.slice(0, 140),
      buyerDisplay: input.buyerDisplay.slice(0, 60),
      pricePkr: Number.isFinite(input.pricePkr) ? Math.max(0, input.pricePkr) : 0,
      dealType: input.dealType,
      status: input.status,
      updatedAt: serverTimestamp(),
    };
    if (input.city) base.city = input.city.slice(0, 80);
    if (input.verifiedByName) base.verifiedByName = input.verifiedByName.slice(0, 120);
    if (input.issuerUid) base.issuerUid = input.issuerUid;
    else if (!snap.exists()) base.issuerUid = firebaseAuth.currentUser.uid;
    if (input.agencyOwnerId) base.agencyOwnerId = input.agencyOwnerId;

    if (snap.exists()) {
      base.issuedAt = snap.data().issuedAt || serverTimestamp();
      await setDoc(ref, base);
    } else {
      base.issuedAt = serverTimestamp();
      await setDoc(ref, base);
    }
  } catch (err) {
    console.warn('Verification upsert skipped:', err instanceof Error ? err.message : err);
  }
  return cleanId;
}

export async function fetchVerificationRecord(refId: string): Promise<PublicVerificationRecord | null> {
  const cleanId = sanitizeRefId(refId);
  try {
    const snap = await getDoc(doc(firestoreDb, 'verifications', cleanId));
    return snap.exists() ? (snap.data() as PublicVerificationRecord) : null;
  } catch (err) {
    console.warn('Verification fetch failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

