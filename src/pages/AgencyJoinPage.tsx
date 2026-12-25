import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CountryPhoneInput, type CountryPhoneValue } from '../components/CountryPhoneInput';
import {
  formatTimestamp,
  listAgencyApplications,
  sendAgencyMessage,
  submitAgencyApplication,
  subscribeAgencyMessages,
  type CloudAgencyApplication,
  type CloudAgencyMessage,
} from '../lib/firestoreService';

interface AgencyJoinPageProps {
  onNavigate: (hash: string) => void;
}

export const AgencyJoinPage: React.FC<AgencyJoinPageProps> = ({ onNavigate }) => {
  const { user, firebaseUid, isAgencyOwner, isSuperAdmin } = useAuth();
  const [applications, setApplications] = useState<CloudAgencyApplication[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CloudAgencyMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state
  const [brandName, setBrandName] = useState('');
  const [licenseNo, setLicenseNo] = useState('');
  const [city, setCity] = useState('Karachi');
  const [province, setProvince] = useState('Sindh');
  const [phoneState, setPhoneState] = useState<CountryPhoneValue>({
    countryIso: 'PK',
    countryCode: '+92',
    phone: '',
    fullNumber: '+92',
  });
  const [introMessage, setIntroMessage] = useState('');
  const [chatText, setChatText] = useState('');

  const loadApps = async () => {
    if (!firebaseUid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await listAgencyApplications(false, firebaseUid);
      setApplications(list);
      if (list.length > 0 && !selectedAppId) {
        setSelectedAppId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your applications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUid]);

  useEffect(() => {
    if (!selectedAppId || !firebaseUid) {
      setMessages([]);
      return;
    }
    const unsub = subscribeAgencyMessages(selectedAppId, false, firebaseUid, setMessages);
    return () => unsub();
  }, [selectedAppId, firebaseUid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUid || !user) return;
    setError(null);
    setSuccess(null);
    if (!phoneState.phone.trim()) {
      setError('Please enter your agency contact phone number.');
      return;
    }
    setSubmitting(true);
    try {
      const appId = await submitAgencyApplication({
        applicantUserId: firebaseUid,
        applicantName: user.fullName,
        applicantEmail: user.email,
        brandName: brandName.trim(),
        licenseNo: licenseNo.trim(),
        phone: phoneState.fullNumber.trim(),
        countryCode: phoneState.countryCode,
        countryIso: phoneState.countryIso,
        city: city.trim(),
        province: province.trim(),
        message: introMessage.trim() || undefined,
      });

      if (introMessage.trim()) {
        await sendAgencyMessage({
          applicationId: appId,
          applicantUserId: firebaseUid,
          senderId: firebaseUid,
          senderName: user.fullName,
          senderRole: isSuperAdmin ? 'SUPER_ADMIN' : isAgencyOwner ? 'AGENCY_OWNER' : 'CUSTOMER',
          body: introMessage.trim(),
        });
      }

      setBrandName('');
      setLicenseNo('');
      setIntroMessage('');
      setSuccess('Your agency request was sent to the Super Admin! You can now chat directly below.');
      setSelectedAppId(appId);
      await loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUid || !user || !selectedAppId || !chatText.trim()) return;
    setSendingMsg(true);
    try {
      await sendAgencyMessage({
        applicationId: selectedAppId,
        applicantUserId: firebaseUid,
        senderId: firebaseUid,
        senderName: user.fullName,
        senderRole: isSuperAdmin ? 'SUPER_ADMIN' : isAgencyOwner ? 'AGENCY_OWNER' : 'CUSTOMER',
        body: chatText.trim(),
      });
      setChatText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const selectedApp = applications.find((a) => a.id === selectedAppId) || null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-3 rounded-2xl bg-gradient-to-r from-[#0f2b5b] to-blue-700 p-6 text-white shadow-md sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-100">
            <Building2 className="h-3.5 w-3.5" />
            <span>Agency Onboarding &amp; Super Admin Desk</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Register Your Agency &amp; Contact Super Admin
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-blue-100 sm:text-sm">
            Submit your real estate agency details to chat directly with the Super Admin. Once approved
            with one click, your dedicated Agency Portal opens immediately.
          </p>
        </div>
        {isAgencyOwner && (
          <button
            type="button"
            onClick={() => onNavigate('#/agency-portal')}
            className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-blue-900 shadow-sm transition hover:bg-sky-50 cursor-pointer"
          >
            Open My Agency Portal →
          </button>
        )}
      </div>

      {!firebaseUid && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="font-bold">Sign in with Google for live cloud applications &amp; chat</div>
          <p className="mt-1 text-xs leading-relaxed">
            Your agency application and direct messages with the Super Admin are stored securely in the
            cloud database. Please sign out and click <strong>Continue with Google</strong> to submit
            and chat in real time.
          </p>
        </div>
      )}

      {error && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Application Form */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-blue-700" />
            <span>New Agency Request</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Send your agency profile for verification by Super Admin.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Agency Brand Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="e.g., Horizon Realty Karachi"
                disabled={!firebaseUid || submitting}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                License / Registration Number *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={licenseNo}
                onChange={(e) => setLicenseNo(e.target.value)}
                placeholder="e.g., REA-KHI-2026-109"
                disabled={!firebaseUid || submitting}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                WhatsApp / Contact Number (195+ Countries) *
              </label>
              <CountryPhoneInput
                value={phoneState.phone}
                countryIso={phoneState.countryIso}
                onChange={setPhoneState}
                required
                disabled={!firebaseUid || submitting}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">City *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  disabled={!firebaseUid || submitting}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Province / Region
                </label>
                <input
                  type="text"
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  disabled={!firebaseUid || submitting}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Message to Super Admin
              </label>
              <textarea
                rows={3}
                value={introMessage}
                onChange={(e) => setIntroMessage(e.target.value)}
                placeholder="Tell Super Admin about your properties, city coverage, and why you want to join..."
                disabled={!firebaseUid || submitting}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <button
              type="submit"
              disabled={!firebaseUid || submitting}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-700 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 cursor-pointer disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{submitting ? 'Submitting Request…' : 'Send Agency Request'}</span>
            </button>
          </form>
        </section>

        {/* Right: Applications Status & Direct Chat */}
        <section className="lg:col-span-7 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <MessageSquare className="h-4 w-4 text-blue-700" />
              <span>Your Requests &amp; Direct Super Admin Chat</span>
            </h2>
            {loading ? (
              <p className="mt-1 text-xs text-slate-500">Loading your applications…</p>
            ) : applications.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">
                Submit a request on the left to start chatting with the Super Admin.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {applications.map((app) => {
                  const active = app.id === selectedAppId;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => setSelectedAppId(app.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'border-blue-600 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                      }`}
                    >
                      <span>{app.brandName}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          app.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : app.status === 'REJECTED'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {app.status}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedApp ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-white px-5 py-3 text-xs">
                <div className="flex items-center gap-2">
                  {selectedApp.status === 'APPROVED' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : selectedApp.status === 'REJECTED' ? (
                    <XCircle className="h-4 w-4 text-red-600" />
                  ) : (
                    <Clock className="h-4 w-4 text-amber-500" />
                  )}
                  <span className="font-bold text-slate-900">{selectedApp.brandName}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">{selectedApp.city}</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono text-slate-600">{selectedApp.licenseNo}</span>
                </div>
                {selectedApp.status === 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('#/agency-portal')}
                    className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Approved! Open Portal →
                  </button>
                )}
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-5 min-h-[280px] max-h-[400px]">
                {messages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    No messages yet. Say hello to the Super Admin below!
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
                              : 'bg-white text-slate-800 border border-slate-200 rounded-bl-md'
                          }`}
                        >
                          <div
                            className={`mb-0.5 text-[10px] font-bold uppercase tracking-wide ${
                              isMe ? 'text-blue-200' : 'text-blue-700'
                            }`}
                          >
                            {msg.senderName} ({msg.senderRole === 'SUPER_ADMIN' ? 'Super Admin' : 'Agency'})
                          </div>
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                        </div>
                        <span className="mt-1 px-1 text-[10px] text-slate-400">
                          {formatTimestamp(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSendChat}
                className="flex items-center gap-2 border-t border-slate-200 bg-white p-3.5"
              >
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Write a message to Super Admin…"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingMsg || !chatText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-12 text-center text-slate-400">
              <MessageSquare className="mb-3 h-10 w-10 text-slate-300" />
              <p className="text-sm font-semibold text-slate-600">Direct chat unlocks after applying</p>
              <p className="mt-1 text-xs">
                Once submitted, you and the Super Admin can message directly here before approval.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
