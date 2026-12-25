import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  FileDown,
  Loader2,
  Lock,
  MessageSquare,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AdminSubNav } from '../components/AdminSubNav';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import {
  formatTimestamp,
  listCloudBookings,
  sanitizeRefId,
  sendBookingMessage,
  subscribeBookingMessages,
  updateCloudBookingStatus,
  type BookingStatus,
  type CloudBooking,
  type CloudBookingMessage,
} from '../lib/firestoreService';
import { downloadReceiptCertificatePdf } from '../lib/pdfReceipt';
import { formatPkr } from '../types';

interface AdminBookingsPageProps {
  onNavigate: (hash: string) => void;
}

export const AdminBookingsPage: React.FC<AdminBookingsPageProps> = ({ onNavigate }) => {
  const { user, isSuperAdmin, firebaseUid } = useAuth();
  const [bookings, setBookings] = useState<CloudBooking[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CloudBookingMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BookingStatus>('ALL');
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [soldTarget, setSoldTarget] = useState<CloudBooking | null>(null);

  const loadBookings = async () => {
    if (!firebaseUid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await listCloudBookings('admin', firebaseUid);
      setBookings(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load bookings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) loadBookings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, firebaseUid]);

  const selectedBooking = bookings.find((b) => b.id === selectedId) || null;

  useEffect(() => {
    if (!selectedBooking || !firebaseUid) {
      setMessages([]);
      return;
    }
    const unsub = subscribeBookingMessages(selectedBooking, 'admin', firebaseUid, setMessages);
    return () => unsub();
  }, [selectedBooking, firebaseUid]);

  const handleStatusChange = async (booking: CloudBooking, nextStatus: BookingStatus) => {
    if (nextStatus === 'SOLD') {
      setSoldTarget(booking);
      return;
    }
    setError(null);
    setNotice(null);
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
      setNotice(`Booking updated to ${nextStatus}.`);
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update booking status.');
    }
  };

  const handleConfirmSold = async () => {
    if (!soldTarget || !user) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateCloudBookingStatus(soldTarget.id, 'SOLD', {
        soldByName: user.fullName,
        propertyId: soldTarget.propertyId,
        propertyTitle: soldTarget.propertyTitle,
        city: soldTarget.city,
        agencyName: soldTarget.agencyName,
        agencyOwnerId: soldTarget.agencyOwnerId,
        buyerId: soldTarget.buyerId,
        buyerName: soldTarget.buyerName,
        pricePkr: soldTarget.pricePkr,
        dealType: soldTarget.dealType,
      });
      setNotice(`"${soldTarget.propertyTitle}" is now permanently marked as SOLD.`);
      setSoldTarget(null);
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark property as SOLD.');
    } finally {
      setActionBusy(false);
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
        agencyOwnerId: selectedBooking.agencyOwnerId,
        agencyId: selectedBooking.agencyId,
        senderId: firebaseUid,
        senderName: user.fullName,
        senderRole: 'SUPER_ADMIN',
        body: chatText.trim(),
      });
      setChatText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-red-200 bg-white p-10 shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">Super Admin Access Only</h1>
          <p className="mt-2 text-sm text-slate-600">
            Final property SOLD locking is strictly controlled by the Super Admin.
          </p>
        </div>
      </div>
    );
  }

  const filtered = bookings.filter((b) => statusFilter === 'ALL' || b.status === statusFilter);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <AdminSubNav active="bookings" onNavigate={onNavigate} />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
            <CheckSquare className="h-6 w-6 text-blue-700" />
            <span>Property Bookings &amp; Mark as SOLD</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Coordinate between buyer and agency, then lock completed deals as <strong>SOLD</strong>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
          >
            <option value="ALL">All Orders ({bookings.length})</option>
            <option value="REQUESTED">Requested</option>
            <option value="NEGOTIATING">Negotiating</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="SOLD">SOLD</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <button
            type="button"
            onClick={loadBookings}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {!firebaseUid && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Please sign in with Google (<span className="font-mono font-bold">brahu008@gmail.com</span>) to manage live cloud bookings and mark properties SOLD.
        </div>
      )}

      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-700" /> Loading bookings…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No property bookings found yet.
              </div>
            ) : (
              filtered.map((bk) => {
                const isSelected = bk.id === selectedId;
                return (
                  <button
                    key={bk.id}
                    type="button"
                    onClick={() => setSelectedId(bk.id)}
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
                          Buyer: <span className="font-semibold">{bk.buyerName}</span> · {bk.agencyName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {bk.buyerPhone ? `${bk.buyerCountryCode || ''} ${bk.buyerPhone}` : bk.buyerEmail}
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
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="font-bold text-blue-800">{formatPkr(bk.pricePkr)}</span>
                      <span className="text-slate-400">{formatTimestamp(bk.createdAt)}</span>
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
                    <div className="text-base font-bold text-slate-900">{selectedBooking.propertyTitle}</div>
                    <div className="text-xs text-slate-600">
                      {selectedBooking.buyerName} ({selectedBooking.buyerEmail}) · Agency: {selectedBooking.agencyName}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(selectedBooking)}
                      className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-50 cursor-pointer"
                    >
                      <FileDown className="h-3.5 w-3.5" /> PDF Receipt
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate(`#/verify/${encodeURIComponent(sanitizeRefId(selectedBooking.id))}`)}
                      className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100 cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5" /> QR Verify
                    </button>
                    {selectedBooking.status === 'SOLD' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white">
                        <Lock className="h-3.5 w-3.5" /> SOLD · Verified
                      </span>
                    ) : (
                      <>
                        <select
                          value={selectedBooking.status}
                          onChange={(e) => handleStatusChange(selectedBooking, e.target.value as BookingStatus)}
                          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
                        >
                          <option value="REQUESTED">REQUESTED</option>
                          <option value="NEGOTIATING">NEGOTIATING</option>
                          <option value="CONFIRMED">CONFIRMED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setSoldTarget(selectedBooking)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Mark as SOLD
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-5 min-h-[300px] max-h-[420px]">
                  {messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Send a message to coordinate with {selectedBooking.buyerName} and {selectedBooking.agencyName}.
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isAdmin = msg.senderRole === 'SUPER_ADMIN';
                      return (
                        <div key={msg.id} className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                              isAdmin
                                ? 'bg-blue-700 text-white rounded-br-md'
                                : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
                            }`}
                          >
                            <div className={`text-[10px] font-bold uppercase ${isAdmin ? 'text-blue-200' : 'text-blue-700'}`}>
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
                    placeholder="Write message to client & agency…"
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
                <p className="text-sm font-medium text-slate-600">Select a booking to view chat &amp; mark SOLD</p>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(soldTarget)}
        title={`Mark "${soldTarget?.propertyTitle}" as SOLD?`}
        description="Once marked SOLD, this booking will be permanently locked from agency or buyer edits. Only Super Admin can manage finalized records."
        confirmLabel="Confirm & Mark SOLD"
        tone="primary"
        busy={actionBusy}
        onConfirm={handleConfirmSold}
        onCancel={() => setSoldTarget(null)}
      />
    </div>
  );
};
