import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Loader2,
  MapPin,
  QrCode,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  fetchVerificationRecord,
  formatTimestamp,
  type PublicVerificationRecord,
} from '../lib/firestoreService';
import { buildVerifyUrl, generateQrDataUrl } from '../lib/pdfReceipt';
import { formatPkr } from '../types';

interface VerifyPageProps {
  refId: string;
  onBack: () => void;
}

export function VerifyPage({ refId, onBack }: VerifyPageProps) {
  const { t } = useLanguage();
  const [record, setRecord] = useState<PublicVerificationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchVerificationRecord(refId)
      .then((res) => {
        if (!active) return;
        setRecord(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    generateQrDataUrl(buildVerifyUrl(refId))
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refId]);

  const isSold = record?.status === 'SOLD' || record?.status === 'OWNED';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f4f7fc] via-white to-[#e8f0fe] px-4 py-12 dark:from-[#0B1220] dark:via-[#0F172A] dark:to-[#0B1220]">
      <div className="mx-auto max-w-2xl">
        <button
          type="button"
          onClick={onBack}
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline cursor-pointer dark:text-sky-300"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('backToEstateOS')}
        </button>

        <div className="overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="bg-[#0f2b5b] px-6 py-7 text-white sm:px-8">
            <div className="flex items-center gap-2.5 text-blue-200 text-xs font-bold uppercase tracking-wider">
              <QrCode className="h-4 w-4" />
              <span>EstateOS Public Registry</span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold">{t('verifyOwnershipTitle')}</h1>
            <p className="mt-1.5 text-xs sm:text-sm text-blue-100">{t('verifyOwnershipSubtitle')}</p>
          </div>

          <div className="p-6 sm:p-8">
            {loading ? (
              <div className="flex items-center justify-center py-14 text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-700" />
                Checking registry…
              </div>
            ) : !record ? (
              <div className="py-10 text-center">
                <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
                <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                  {t('verifyNotFound')}
                </h2>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  {t('verifyNotFoundDesc')}
                </p>
                <div className="mt-4 inline-block rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {refId}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                    isSold
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-blue-200 bg-blue-50 text-blue-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {isSold ? (
                      <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                    ) : (
                      <ShieldCheck className="h-6 w-6 text-blue-700" />
                    )}
                    <div>
                      <div className="text-sm font-extrabold">{t('verifiedAuthentic')}</div>
                      <div className="font-mono text-xs opacity-80">{record.refId}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-3.5 py-1 text-xs font-extrabold uppercase text-white ${
                      isSold ? 'bg-emerald-600' : 'bg-blue-700'
                    }`}
                  >
                    {record.status}
                  </span>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Property
                  </div>
                  <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {record.propertyTitle}
                  </h2>
                  <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
                    {record.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-blue-700" /> {record.city}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5 text-blue-700" /> {record.agencyName}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500">Recorded Value</div>
                    <div className="mt-0.5 text-lg font-extrabold text-blue-800 dark:text-sky-300">
                      {formatPkr(record.pricePkr)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500">Deal Type</div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                      {record.dealType}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500">Masked Holder</div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                      {record.buyerDisplay}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500">Issued / Updated</div>
                    <div className="mt-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {formatTimestamp(record.updatedAt || record.issuedAt)}
                    </div>
                  </div>
                </div>

                {record.verifiedByName && (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
                    <UserCheck className="h-4 w-4" />
                    Verified &amp; Locked by {record.verifiedByName}
                  </div>
                )}

                {qrUrl && (
                  <div className="flex items-center gap-4 border-t border-slate-100 pt-5 dark:border-slate-800">
                    <img
                      src={qrUrl}
                      alt="Verification QR Code"
                      className="h-24 w-24 rounded-xl border border-blue-100 bg-white p-1"
                    />
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      <p className="font-bold text-slate-900 dark:text-white">Zero Private Data Exposed</p>
                      <p className="mt-1 leading-relaxed">
                        For buyer privacy, email addresses, phone numbers, and CNIC records are never
                        stored on public QR verification certificates.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
