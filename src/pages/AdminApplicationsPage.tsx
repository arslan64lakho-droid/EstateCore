import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AdminSubNav } from '../components/AdminSubNav';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import {
  approveAgencyApplication,
  formatTimestamp,
  listAgencyApplications,
  rejectAgencyApplication,
  sendAgencyMessage,
  subscribeAgencyMessages,
  type CloudAgencyApplication,
  type CloudAgencyMessage,
} from '../lib/firestoreService';

interface AdminApplicationsPageProps {
  onNavigate: (hash: string) => void;
}

export const AdminApplicationsPage: React.FC<AdminApplicationsPageProps> = ({ onNavigate }) => {
  const { user, isSuperAdmin, firebaseUid } = useAuth();
  const [applications, setApplications] = useState<CloudAgencyApplication[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CloudAgencyMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    type: 'APPROVE' | 'REJECT';
    app: CloudAgencyApplication;
  } | null>(null);

  const loadApplications = async () => {
    if (!firebaseUid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await listAgencyApplications(true);
      setApplications(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load agency applications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) loadApplications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, firebaseUid]);

  useEffect(() => {
    if (!selectedId || !firebaseUid) {
      setMessages([]);
      return;
    }
    const unsub = subscribeAgencyMessages(selectedId, true, firebaseUid, setMessages);
    return () => unsub();
  }, [selectedId, firebaseUid]);

  const handleConfirmAction = async () => {
    if (!confirmState || !user) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (confirmState.type === 'APPROVE') {
        await approveAgencyApplication(confirmState.app, user.fullName);
        setNotice(
          `${confirmState.app.brandName} has been approved! Their owner account now has Agency Portal access.`
        );
      } else {
        await rejectAgencyApplication(
          confirmState.app.id,
          user.fullName,
          confirmState.app.applicantUserId,
          confirmState.app.brandName
        );
        setNotice(`${confirmState.app.brandName} request marked as rejected.`);
      }
      setConfirmState(null);
      await loadApplications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const selected = applications.find((a) => a.id === selectedId);
    if (!selected || !firebaseUid || !user || !chatText.trim()) return;
    try {
      await sendAgencyMessage({
        applicationId: selected.id,
        applicantUserId: selected.applicantUserId,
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
            Agency onboarding approvals are restricted to the Super Admin.
          </p>
        </div>
      </div>
    );
  }

  const selectedApp = applications.find((a) => a.id === selectedId) || null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <AdminSubNav active="applications" onNavigate={onNavigate} />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
            <Building2 className="h-6 w-6 text-blue-700" />
            <span>Agency Join Requests &amp; One-Click Approval</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Chat directly with agencies requesting access, then press one button to approve them.
          </p>
        </div>
        <button
          type="button"
          onClick={loadApplications}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {!firebaseUid && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Please sign in with Google (<span className="font-mono font-bold">brahu008@gmail.com</span>) to view live agency requests and approve agencies in the cloud database.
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
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-700" /> Loading agency requests…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            {applications.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No agency join requests submitted yet. Agencies can apply from the{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('#/agency-join')}
                  className="font-bold text-blue-700 underline cursor-pointer"
                >
                  Agency Join
                </button>{' '}
                page.
              </div>
            ) : (
              applications.map((app) => {
                const isSelected = app.id === selectedId;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSelectedId(app.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{app.brandName}</div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {app.applicantName} · {app.city}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {app.phone} · License: {app.licenseNo}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          app.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : app.status === 'REJECTED'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {app.status}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {selectedApp ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
                  <div>
                    <div className="text-base font-bold text-slate-900">{selectedApp.brandName}</div>
                    <div className="text-xs text-slate-600">
                      {selectedApp.applicantName} ({selectedApp.applicantEmail}) · {selectedApp.phone}
                    </div>
                  </div>
                  {selectedApp.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmState({ type: 'APPROVE', app: selectedApp })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Grant Access
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmState({ type: 'REJECT', app: selectedApp })}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-5 min-h-[300px] max-h-[420px]">
                  {messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Start a conversation with {selectedApp.applicantName}.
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
                              {msg.senderName}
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
                    placeholder="Reply to this agency applicant…"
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
                <p className="text-sm font-medium text-slate-600">Select an agency request to review and chat</p>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        title={
          confirmState?.type === 'APPROVE'
            ? `Approve ${confirmState.app.brandName}?`
            : `Reject ${confirmState?.app.brandName}?`
        }
        description={
          confirmState?.type === 'APPROVE'
            ? `This will immediately activate ${confirmState.app.brandName} in EstateOS and grant ${confirmState.app.applicantName} Agency Owner portal access.`
            : `Are you sure you want to reject the agency onboarding request from ${confirmState?.app.brandName}?`
        }
        confirmLabel={confirmState?.type === 'APPROVE' ? 'Approve Agency' : 'Reject Request'}
        tone={confirmState?.type === 'APPROVE' ? 'primary' : 'danger'}
        busy={actionBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
