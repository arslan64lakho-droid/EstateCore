import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  FileDown,
  Home,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  QrCode,
  Save,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createManagedProperty,
  formatTimestamp,
  listCloudAgencies,
  listCloudBookings,
  listManagedProperties,
  sanitizeRefId,
  sendBookingMessage,
  subscribeBookingMessages,
  updateCloudAgency,
  updateCloudBookingStatus,
  type BookingStatus,
  type CloudAgency,
  type CloudBooking,
  type CloudBookingMessage,
  type CloudManagedProperty,
} from '../lib/firestoreService';
import { downloadReceiptCertificatePdf } from '../lib/pdfReceipt';
import { formatPkr } from '../types';

interface AgencyPortalPageProps {
  onNavigate: (hash: string) => void;
}

export const AgencyPortalPage: React.FC<AgencyPortalPageProps> = ({ onNavigate }) => {
  const { user, firebaseUid, isAgencyOwner, isSuperAdmin } = useAuth();
  const [tab, setTab] = useState<'bookings' | 'properties' | 'profile'>('bookings');
  const [agency, setAgency] = useState<CloudAgency | null>(null);
  const [bookings, setBookings] = useState<CloudBooking[]>([]);
  const [properties, setProperties] = useState<CloudManagedProperty[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<CloudBooking | null>(null);
  const [messages, setMessages] = useState<CloudBookingMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Agency profile form
  const [brandName, setBrandName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');

  // New property form
  const [propTitle, setPropTitle] = useState('');
  const [propCity, setPropCity] = useState('Karachi');
  const [propArea, setPropArea] = useState('10 Marla');
  const [propCategory, setPropCategory] = useState('HOUSE');
  const [propPrice, setPropPrice] = useState('25000000');
  const [propDesc, setPropDesc] = useState('');

  const loadData = async () => {
    if (!firebaseUid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [agList, bkList, propList] = await Promise.all([
        listCloudAgencies(firebaseUid),
        listCloudBookings(isSuperAdmin ? 'admin' : 'agency', firebaseUid),
        listManagedProperties(isSuperAdmin ? undefined : firebaseUid),
      ]);
      const owned = agList[0] || null;
      setAgency(owned);
      if (owned) {
        setBrandName(owned.brandName);
        setPhone(owned.phone || '');
        setCity(owned.city);
        setAddress(owned.address || '');
        setDescription(owned.description || '');
      }
      setBookings(bkList);
      if (bkList.length > 0 && !selectedBooking) {
        setSelectedBooking(bkList[0]);
      }
      setProperties(propList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load agency portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUid]);

  useEffect(() => {
    if (!selectedBooking || !firebaseUid) {
      setMessages([]);
      return;
    }
    const unsub = subscribeBookingMessages(
      selectedBooking,
      isSuperAdmin ? 'admin' : 'agency',
      firebaseUid,
      setMessages
    );
    return () => unsub();
  }, [selectedBooking, firebaseUid, isSuperAdmin]);

  if (!isAgencyOwner && !isSuperAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-10 shadow-sm">
          <Lock className="mx-auto h-10 w-10 text-blue-700" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">Agency Approval Required</h1>
          <p className="mt-2 text-sm text-slate-600">
            This portal is reserved for agencies approved by the Super Admin. Apply and message the
            Super Admin to unlock your agency workspace.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('#/agency-join')}
            className="mt-6 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
          >
            Go to Agency Join Page →
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agency) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await updateCloudAgency(agency.id, {
        brandName: brandName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        address: address.trim(),
        description: description.trim(),
      });
      setNotice('Agency profile updated successfully.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update agency profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUid) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await createManagedProperty({
        title: propTitle.trim(),
        city: propCity.trim(),
        areaLabel: propArea.trim(),
        category: propCategory,
        pricePkr: Number(propPrice) || 0,
        agencyId: agency?.id || user?.agencyId || 'platform',
        agencyName: agency?.brandName || user?.agencyName || 'Approved Agency',
        ownerUserId: firebaseUid,
        description: propDesc.trim() || undefined,
      });
      setPropTitle('');
      setPropDesc('');
      setNotice('Property published to your agency portfolio.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add property.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (booking: CloudBooking, nextStatus: BookingStatus) => {
    if (booking.status === 'SOLD') return;
    setError(null);
    try {
      await updateCloudBookingStatus(booking.id, nextStatus, {
        propertyTitle: booking.propertyTitle,
        city: booking.city,
        agencyName: booking.agencyName,
        agencyOwnerId: booking.agencyOwnerId,
        buyerId: booking.buyerId,
        buyerName: booking.buyerName,
        pricePkr: booking.pricePkr,
        dealType: booking.dealType,
      });
      setNotice(`Order status updated to ${nextStatus}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update order status.');
    }
  };

  const handleDownloadPdf = async (bk: CloudBooking) => {
    await downloadReceiptCertificatePdf({
      refId: sanitizeRefId(bk.id),
      propertyTitle: bk.propertyTitle,
      city: bk.city,
      agencyName: bk.agencyName,
      buyerName: bk.buyerName,
      buyerEmail: bk.buyerEmail,
      buyerPhone: bk.buyerPhone ? `${bk.buyerCountryCode || ''} ${bk.buyerPhone}`.trim() : undefined,
      pricePkr: bk.pricePkr,
      dealType: bk.dealType,
      status: bk.status,
      issuedDate: formatTimestamp(bk.createdAt),
      verifiedByName: bk.soldByName,
      sourcePlatform: bk.sourcePlatform,
    });
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking || !firebaseUid || !user || !chatText.trim()) return;
    try {
      await sendBookingMessage({
        bookingId: selectedBooking.id,
        buyerId: selectedBooking.buyerId,
        agencyOwnerId: selectedBooking.agencyOwnerId || firebaseUid,
        agencyId: selectedBooking.agencyId,
        senderId: firebaseUid,
        senderName: agency?.brandName || user.fullName,
        senderRole: isSuperAdmin ? 'SUPER_ADMIN' : 'AGENCY_OWNER',
        body: chatText.trim(),
      });
      setChatText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-3 rounded-2xl bg-gradient-to-r from-[#0f2b5b] to-blue-700 p-6 text-white shadow-md sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Verified Agency Portal</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
            {agency?.brandName || user?.agencyName || 'Agency Control Center'}
          </h1>
          <p className="mt-1 text-xs text-blue-100 sm:text-sm">
            Respond to customer bookings, chat directly with clients, and control your agency
            properties. Note: final <strong>SOLD</strong> lock is verified by Super Admin.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('bookings')}
            className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              tab === 'bookings' ? 'bg-white text-blue-900' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            Orders &amp; Chat ({bookings.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('properties')}
            className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              tab === 'properties' ? 'bg-white text-blue-900' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            Properties ({properties.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              tab === 'profile' ? 'bg-white text-blue-900' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            Agency Info
          </button>
        </div>
      </div>

      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-700" />
          Loading agency data…
        </div>
      ) : tab === 'bookings' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            {bookings.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No customer bookings or inquiries linked to your agency yet.
              </div>
            ) : (
              bookings.map((bk) => {
                const isSelected = selectedBooking?.id === bk.id;
                return (
                  <button
                    key={bk.id}
                    type="button"
                    onClick={() => setSelectedBooking(bk)}
                    className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900">
                          {bk.propertyTitle}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          Client: <span className="font-semibold">{bk.buyerName}</span> · {bk.buyerPhone || bk.buyerEmail}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          bk.status === 'SOLD'
                            ? 'bg-emerald-600 text-white'
                            : bk.status === 'CONFIRMED'
                              ? 'bg-blue-100 text-blue-800'
                              : bk.status === 'CANCELLED'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {bk.status}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-blue-800">{formatPkr(bk.pricePkr)}</span>
                      <span>{formatTimestamp(bk.createdAt)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {selectedBooking ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{selectedBooking.propertyTitle}</div>
                    <div className="text-xs text-slate-600">
                      {selectedBooking.buyerName} ({selectedBooking.buyerEmail})
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(selectedBooking)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-50 cursor-pointer"
                    >
                      <FileDown className="h-3.5 w-3.5" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate(`#/verify/${encodeURIComponent(sanitizeRefId(selectedBooking.id))}`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100 cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5" /> QR
                    </button>
                    {selectedBooking.status === 'SOLD' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
                        <Lock className="h-3 w-3" /> SOLD (Locked by Admin)
                      </span>
                    ) : (
                      <select
                        value={selectedBooking.status}
                        onChange={(e) => handleStatusChange(selectedBooking, e.target.value as BookingStatus)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
                      >
                        <option value="REQUESTED">REQUESTED</option>
                        <option value="NEGOTIATING">NEGOTIATING</option>
                        <option value="CONFIRMED">CONFIRMED</option>
                        <option value="CANCELLED">CANCELLED</option>
                      </select>
                    )}
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-5 min-h-[300px] max-h-[420px]">
                  {messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Start communicating with {selectedBooking.buyerName} here.
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMe = msg.senderId === firebaseUid;
                      return (
                        <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                              isMe
                                ? 'bg-blue-700 text-white rounded-br-md'
                                : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
                            }`}
                          >
                            <div className={`text-[10px] font-bold uppercase ${isMe ? 'text-blue-200' : 'text-blue-700'}`}>
                              {msg.senderName} · {msg.senderRole}
                            </div>
                            <p className="mt-0.5 whitespace-pre-wrap">{msg.body}</p>
                          </div>
                          <span className="mt-1 px-1 text-[10px] text-slate-400">{formatTimestamp(msg.createdAt)}</span>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendChat} className="flex gap-2 border-t border-slate-200 bg-white p-3.5">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Reply to client or Super Admin…"
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!chatText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" /> Send
                  </button>
                </form>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-12 text-center text-slate-400">
                <MessageSquare className="mb-2 h-10 w-10 text-slate-300" />
                <p className="text-sm font-medium text-slate-600">Select an order to open chat</p>
              </div>
            )}
          </div>
        </div>
      ) : tab === 'properties' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddProperty}
            className="lg:col-span-4 space-y-3.5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm h-fit"
          >
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Plus className="h-4 w-4 text-blue-700" /> Add Agency Property
            </h2>
            <input
              required
              placeholder="Property Title"
              value={propTitle}
              onChange={(e) => setPropTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="City"
                value={propCity}
                onChange={(e) => setPropCity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Area (e.g. 1 Kanal)"
                value={propArea}
                onChange={(e) => setPropArea(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={propCategory}
                onChange={(e) => setPropCategory(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="HOUSE">House</option>
                <option value="APARTMENT">Apartment</option>
                <option value="PLOT">Plot</option>
                <option value="COMMERCIAL">Commercial</option>
                <option value="RETAIL">Retail</option>
              </select>
              <input
                type="number"
                required
                min={0}
                placeholder="Price PKR"
                value={propPrice}
                onChange={(e) => setPropPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={3}
              placeholder="Property details..."
              value={propDesc}
              onChange={(e) => setPropDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-blue-700 py-2.5 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Publishing…' : 'Publish Property'}
            </button>
          </form>

          <div className="lg:col-span-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {properties.length === 0 ? (
              <div className="sm:col-span-2 rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No properties added yet. Use the form to list your agency&apos;s first property.
              </div>
            ) : (
              properties.map((prop) => (
                <div key={prop.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-slate-900">
                      <Home className="h-4 w-4 text-blue-700 shrink-0" />
                      <h3 className="font-bold text-sm">{prop.title}</h3>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        prop.status === 'SOLD'
                          ? 'bg-emerald-600 text-white'
                          : prop.status === 'RESERVED'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {prop.status}
                    </span>
                  </div>
                  <div className="mt-2 text-xs text-slate-600">
                    {prop.city} · {prop.areaLabel || 'Standard'} · {prop.category || 'HOUSE'}
                  </div>
                  <div className="mt-2 text-base font-extrabold text-blue-800">
                    {formatPkr(prop.pricePkr)}
                  </div>
                  {prop.soldToBuyerName && (
                    <div className="mt-2 text-[11px] font-semibold text-emerald-700">
                      Sold to: {prop.soldToBuyerName}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Building2 className="h-5 w-5 text-blue-700" /> Edit Agency Profile
          </h2>
          {!agency ? (
            <p className="text-sm text-slate-500">
              No cloud agency record is linked to this login yet. Ask Super Admin to approve your
              application from Agency Requests.
            </p>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Brand Name</label>
                <input
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Office Address</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">About Agency</label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer disabled:opacity-60"
              >
                <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save Agency Profile'}
              </button>
            </>
          )}
        </form>
      )}
    </div>
  );
};
