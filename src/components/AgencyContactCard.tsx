import { useState } from 'react';
import { CheckCircle2, Mail, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { SessionUser } from '../types';

interface AgencyContactCardProps {
  agencyId: string;
  agencyName: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  licenseNo?: string;
  address?: string;
  propertyId?: string | null;
  propertyTitle?: string | null;
  user: SessionUser | null;
  onViewAgency?: () => void;
}

export function AgencyContactCard({
  agencyId,
  agencyName,
  phone,
  whatsapp,
  email,
  licenseNo,
  address,
  propertyId = null,
  propertyTitle = null,
  user,
  onViewAgency,
}: AgencyContactCardProps) {
  const [senderName, setSenderName] = useState(user?.fullName || '');
  const [senderEmail, setSenderEmail] = useState(user?.email || '');
  const [senderPhone, setSenderPhone] = useState('');
  const [channel, setChannel] = useState<'MESSAGE' | 'CALLBACK' | 'WHATSAPP' | 'EMAIL'>('MESSAGE');
  const [message, setMessage] = useState(
    propertyTitle
      ? `Assalam-o-Alaikum, I am interested in "${propertyTitle}". Please share availability and viewing details.`
      : `Assalam-o-Alaikum, I would like to inquire about your listed properties.`
  );
  const [busy, setBusy] = useState(false);
  const [sentRef, setSentRef] = useState<string | null>(null);
  const [error, setError] = useState('');

  const waDigits = (whatsapp || phone).replace(/[^\d]/g, '');
  const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(
    propertyTitle ? `Hello ${agencyName}, I am interested in ${propertyTitle} on EstateOS.` : `Hello ${agencyName}, I found you on EstateOS.`
  )}`;
  const telHref = `tel:${phone.replace(/\s+/g, '')}`;
  const mailHref = `mailto:${email || 'desk@demo.estateos.pk'}?subject=${encodeURIComponent(
    propertyTitle ? `Inquiry: ${propertyTitle}` : `Property Inquiry — ${agencyName}`
  )}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSentRef(null);
    try {
      const res = await apiRequest<{ id: string }>('/api/public/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          agencyId,
          propertyId,
          senderName,
          senderEmail,
          senderPhone,
          channel,
          message,
        }),
      });
      setSentRef(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-xs space-y-4 dark:border-slate-800 dark:bg-slate-900">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-400">
          Direct Agency Contact
        </p>
        <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
          {agencyName}
        </h3>
        {licenseNo && (
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400">License: {licenseNo}</p>
        )}
        {address && (
          <p className="mt-1 inline-flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-blue-600" />
            <span>{address}</span>
          </p>
        )}
      </div>

      {/* Instant Contact Action Buttons */}
      <div className="grid grid-cols-1 gap-2">
        <a
          href={telHref}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
        >
          <Phone className="w-4 h-4" />
          <span className="font-mono">{phone}</span>
        </a>
        <div className="grid grid-cols-2 gap-2">
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 transition-colors dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </a>
          <a
            href={mailHref}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Mail className="w-3.5 h-3.5" />
            Email Desk
          </a>
        </div>
        {onViewAgency && (
          <button
            type="button"
            onClick={onViewAgency}
            className="w-full rounded-xl border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors dark:border-slate-700 dark:text-blue-300"
          >
            View Agency Profile &amp; Listings &rarr;
          </button>
        )}
      </div>

      {/* Send Message / Callback Form */}
      <form onSubmit={handleSubmit} className="pt-4 border-t border-blue-100 space-y-2.5 dark:border-slate-800">
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          Send a Message or Request Callback
        </p>

        <div className="grid grid-cols-2 gap-1.5">
          {(['MESSAGE', 'CALLBACK'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChannel(c)}
              className={`rounded-lg py-1.5 text-[11px] font-semibold border transition-colors ${
                channel === c
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
              }`}
            >
              {c === 'MESSAGE' ? 'Direct Message' : 'Request Callback'}
            </button>
          ))}
        </div>

        <input
          type="text"
          required
          value={senderName}
          onChange={(e) => setSenderName(e.target.value)}
          placeholder="Your full name"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <input
          type="email"
          required
          value={senderEmail}
          onChange={(e) => setSenderEmail(e.target.value)}
          placeholder="Email address"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <input
          type="tel"
          required
          value={senderPhone}
          onChange={(e) => setSenderPhone(e.target.value)}
          placeholder="Your phone (+92 300 0000000)"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <textarea
          rows={3}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
        {sentRef && (
          <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Inquiry sent (Ref: {sentRef}). Track it anytime under My Account.</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors dark:bg-blue-600 dark:hover:bg-blue-700"
        >
          <Send className="w-3.5 h-3.5" />
          {busy ? 'Sending...' : 'Send Inquiry to Agency'}
        </button>
      </form>
      <p className="text-[10px] font-mono text-amber-700 dark:text-amber-400 text-center">
        DEMO_DATA contact channel · Sandbox routing
      </p>
    </div>
  );
}
