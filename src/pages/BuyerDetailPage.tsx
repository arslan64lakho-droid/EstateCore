import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
  FileText,
  Globe,
  MapPin,
  Plus,
  QrCode,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import {
  maskBuyerName,
  sanitizeRefId,
  upsertVerificationRecord,
} from '../lib/firestoreService';
import { downloadReceiptCertificatePdf } from '../lib/pdfReceipt';
import type { BuyerDetailResponse, PropertyTransactionItem } from '../types';

interface BuyerDetailPageProps {
  buyerId: string;
  onBack: () => void;
  onOpenProperty: (propertyId: string) => void;
}

function formatPkr(amount: number): string {
  if (amount >= 10_000_000) return `PKR ${(amount / 10_000_000).toFixed(2)} Cr`;
  if (amount >= 100_000) return `PKR ${(amount / 100_000).toFixed(1)} Lac`;
  return `PKR ${amount.toLocaleString('en-PK')}`;
}

export function BuyerDetailPage({ buyerId, onBack, onOpenProperty }: BuyerDetailPageProps) {
  const { user, isSuperAdmin } = useAuth();
  const [data, setData] = useState<BuyerDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [docFormTxId, setDocFormTxId] = useState<string | null>(null);
  const [docLabel, setDocLabel] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);
  const [docMessage, setDocMessage] = useState<string | null>(null);

  const loadBuyer = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<BuyerDetailResponse>(`/api/buyers/${encodeURIComponent(buyerId)}`);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to access this buyer record.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBuyer();
  }, [buyerId]);

  const handleAttachDocument = async (e: React.FormEvent, txId: string) => {
    e.preventDefault();
    setSavingDoc(true);
    setDocMessage(null);
    try {
      const updated = await apiRequest<PropertyTransactionItem>(
        `/api/transactions/${encodeURIComponent(txId)}/documents`,
        {
          method: 'POST',
          body: JSON.stringify({
            label: docLabel.trim(),
            fileName: docFileName.trim(),
            url: docUrl.trim(),
          }),
        }
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              transactions: prev.transactions.map((t) => (t.id === txId ? updated : t)),
            }
          : prev
      );
      setDocFormTxId(null);
      setDocLabel('');
      setDocFileName('');
      setDocUrl('');
      setDocMessage('Document attached and logged to audit trail.');
    } catch (err) {
      setDocMessage(err instanceof Error ? err.message : 'Could not attach document.');
    } finally {
      setSavingDoc(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-4">
        <div className="h-10 w-48 bg-slate-200 rounded-xl animate-pulse" />
        <div className="h-44 bg-slate-100 rounded-2xl animate-pulse" />
        <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
        <div className="bg-white rounded-2xl border border-slate-200 p-10">
          <ShieldCheck className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-slate-900">Access Restricted or Record Missing</h2>
          <p className="text-sm text-slate-600 mt-2">{error || 'Buyer account not found.'}</p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Buyers Vault
          </button>
        </div>
      </div>
    );
  }

  const { buyer, transactions } = data;
  const canAttachDocs =
    isSuperAdmin || user?.role === 'AGENCY_OWNER' || user?.role === 'CUSTOMER';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-700 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Buyers Vault
      </button>

      {/* Buyer Identity Profile Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900">{buyer.fullName}</h1>
              <span
                className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${
                  buyer.kycStatus === 'VERIFIED'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : buyer.kycStatus === 'FLAGGED'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                KYC: {buyer.kycStatus}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
              <span>{buyer.email}</span>
              <span>{buyer.phoneMasked}</span>
              <span>CNIC: {buyer.cnicMasked}</span>
              <span>
                {buyer.city}, {buyer.province}
              </span>
            </div>
            {buyer.verifiedByName && (
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                <UserCheck className="w-3.5 h-3.5" />
                Verified by {buyer.verifiedByName}
                {buyer.verifiedAt ? ` · ${new Date(buyer.verifiedAt).toLocaleDateString()}` : ''}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Total Portfolio
              </div>
              <div className="text-lg font-bold text-blue-800 mt-0.5">
                {formatPkr(buyer.totalSpentPkr)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Primary Source
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">{buyer.sourcePlatform}</div>
            </div>
          </div>
        </div>
      </section>

      {docMessage && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-800 font-medium">
          {docMessage}
        </div>
      )}

      {/* Immutable Purchase & Reservation Records */}
      <section className="space-y-5">
        <h2 className="text-lg font-bold text-slate-900">
          Immutable Ownership Ledger ({transactions.length})
        </h2>

        {transactions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No property reservations or completed purchases linked to this account yet.
          </div>
        ) : (
          transactions.map((tx) => (
            <article
              key={tx.id}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm"
            >
              {/* Deal Header */}
              <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide">
                    <span className="text-blue-700">{tx.referenceNo}</span>
                    <span className="text-slate-300">•</span>
                    <span className="text-slate-600">{tx.dealType}</span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                      Payment: {tx.paymentStatus}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                      Ownership: {tx.ownershipStatus}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenProperty(tx.propertyId)}
                    className="mt-2 text-xl font-bold text-slate-900 hover:text-blue-700 text-left cursor-pointer"
                  >
                    {tx.propertyTitle}
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5" />
                      {tx.agencyName} (Agent: {tx.agentName})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {tx.formattedAddress}
                    </span>
                  </div>
                </div>

                <div className="text-left lg:text-right shrink-0">
                  <div className="text-2xl font-bold text-slate-900">{formatPkr(tx.pricePkr)}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {tx.currency} {tx.pricePkr.toLocaleString('en-PK')}
                  </div>
                  {tx.verifiedByName && (
                    <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified by {tx.verifiedByName}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap lg:justify-end gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const refId = sanitizeRefId(tx.referenceNo);
                        await upsertVerificationRecord({
                          refId,
                          propertyTitle: tx.propertyTitle,
                          city: buyer.city,
                          agencyName: tx.agencyName,
                          buyerDisplay: maskBuyerName(buyer.fullName),
                          pricePkr: tx.pricePkr,
                          dealType: tx.dealType === 'PURCHASE' ? 'PURCHASE' : 'RESERVATION',
                          status: tx.ownershipStatus === 'OWNED' ? 'CONFIRMED' : 'RESERVED',
                        });
                        await downloadReceiptCertificatePdf({
                          refId,
                          propertyTitle: tx.propertyTitle,
                          city: buyer.city,
                          agencyName: tx.agencyName,
                          buyerName: buyer.fullName,
                          buyerEmail: buyer.email,
                          buyerPhone: buyer.phoneMasked,
                          pricePkr: tx.pricePkr,
                          dealType: tx.dealType,
                          status: tx.ownershipStatus,
                          issuedDate: new Date(tx.createdAt).toLocaleDateString('en-PK', {
                            dateStyle: 'medium',
                          }),
                          verifiedByName: tx.verifiedByName ?? undefined,
                          sourcePlatform: tx.sourcePlatform,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      PDF Receipt
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const refId = sanitizeRefId(tx.referenceNo);
                        await upsertVerificationRecord({
                          refId,
                          propertyTitle: tx.propertyTitle,
                          city: buyer.city,
                          agencyName: tx.agencyName,
                          buyerDisplay: maskBuyerName(buyer.fullName),
                          pricePkr: tx.pricePkr,
                          dealType: tx.dealType === 'PURCHASE' ? 'PURCHASE' : 'RESERVATION',
                          status: tx.ownershipStatus === 'OWNED' ? 'CONFIRMED' : 'RESERVED',
                        });
                        window.location.hash = `#/verify/${encodeURIComponent(refId)}`;
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      QR Certificate
                    </button>
                  </div>
                </div>
              </div>

              {/* Attribution Metadata & Coordinates */}
              <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                <div className="p-5 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-blue-600" />
                    Acquisition Attribution
                  </h3>
                  <div className="text-xs space-y-1.5 text-slate-700">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Source Platform</span>
                      <span className="font-bold text-slate-900">{tx.sourcePlatform}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Campaign Tag</span>
                      <span className="font-medium">{tx.campaignTag}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Origin Region</span>
                      <span className="font-medium">{tx.originRegion}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">IP / Country</span>
                      <span className="font-mono text-[11px]">
                        {tx.ipMasked} ({tx.countryCode})
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Maps Pin</span>
                      <span className="font-mono text-[11px]">
                        {tx.lat.toFixed(4)}, {tx.lng.toFixed(4)}
                      </span>
                    </div>
                    {tx.mapsPlaceId && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Place ID</span>
                        <span className="font-mono text-[10px] truncate max-w-[160px]">
                          {tx.mapsPlaceId}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Documents & Receipts */}
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-600" />
                      Documents &amp; Receipts
                    </h3>
                    {canAttachDocs && (
                      <button
                        type="button"
                        onClick={() => setDocFormTxId(docFormTxId === tx.id ? null : tx.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    )}
                  </div>

                  {tx.documents.length === 0 ? (
                    <p className="text-xs text-slate-400">No deeds or receipts uploaded yet.</p>
                  ) : (
                    <ul className="space-y-2">
                      {tx.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 truncate">{doc.label}</div>
                            <div className="text-[11px] text-slate-500 truncate">{doc.fileName}</div>
                          </div>
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-700 hover:text-blue-900 shrink-0"
                            aria-label={`Open ${doc.label}`}
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}

                  {docFormTxId === tx.id && (
                    <form
                      onSubmit={(e) => handleAttachDocument(e, tx.id)}
                      className="space-y-2 pt-2 border-t border-slate-100"
                    >
                      <input
                        type="text"
                        required
                        placeholder="Document label (e.g. Payment Receipt)"
                        value={docLabel}
                        onChange={(e) => setDocLabel(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <input
                        type="text"
                        required
                        placeholder="File name (e.g. receipt.pdf)"
                        value={docFileName}
                        onChange={(e) => setDocFileName(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <input
                        type="url"
                        required
                        placeholder="https://... document URL"
                        value={docUrl}
                        onChange={(e) => setDocUrl(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={savingDoc}
                        className="w-full py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {savingDoc ? 'Saving…' : 'Attach Document'}
                      </button>
                    </form>
                  )}
                </div>

                {/* Immutable Audit Trail */}
                <div className="p-5 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    Immutable Audit Trail
                  </h3>
                  <ol className="space-y-3 max-h-56 overflow-y-auto pr-1">
                    {tx.statusHistory.map((ev, idx) => (
                      <li key={`${ev.timestamp}-${idx}`} className="relative pl-4 border-l-2 border-blue-200">
                        <div className="w-2 h-2 rounded-full bg-blue-600 absolute -left-[5px] top-1" />
                        <div className="text-xs font-bold text-slate-900">
                          {ev.action.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{ev.note}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {ev.actorName} ({ev.actorRole.replace(/_/g, ' ')}) ·{' '}
                          {new Date(ev.timestamp).toLocaleString()}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
