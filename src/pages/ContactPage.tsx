import { useState } from 'react';
import { CheckCircle2, ChevronDown, Mail, MapPin, Phone, Send } from 'lucide-react';
import { apiRequest } from '../lib/api';

const OFFICES = [
  {
    city: 'Karachi (HQ)',
    address: 'Plot 14-C, Clifton Block 4, Shahrah-e-Iran, Karachi',
    phone: '+92 21 3500 0401',
    email: 'karachi@demo.estateos.pk',
  },
  {
    city: 'Lahore',
    address: '22-B, Main Boulevard, Gulberg III, Lahore',
    phone: '+92 42 3571 0402',
    email: 'lahore@demo.estateos.pk',
  },
  {
    city: 'Islamabad',
    address: 'Suite 702, Blue Area Nexus Tower, Jinnah Avenue, Islamabad',
    phone: '+92 51 2270 0403',
    email: 'islamabad@demo.estateos.pk',
  },
  {
    city: 'Rawalpindi',
    address: 'Floor 2, Chaklala Arcade, Rawalpindi',
    phone: '+92 51 5590 0404',
    email: 'rawalpindi@demo.estateos.pk',
  },
  {
    city: 'Faisalabad',
    address: 'Plot 11, Canal Road Business Strip, Faisalabad',
    phone: '+92 41 8540 0405',
    email: 'faisalabad@demo.estateos.pk',
  },
];

const FAQS = [
  {
    q: 'How do regular visitors create an account and stay signed in?',
    a: 'Click "Create Account" in the top bar, enter your name, email, and password, and keep "Keep me signed in (30 days)" checked. Your session stays active across page refreshes via an HttpOnly session cookie.',
  },
  {
    q: 'How can I contact a real estate agency about a property?',
    a: 'Every property and agency page provides direct Call, WhatsApp, Email Desk, and an instant Send Message / Request Callback form. Logged-in users can track all inquiries inside My Account.',
  },
  {
    q: 'Are the listings and phone numbers real third-party data?',
    a: 'No — to keep your workspace safe and free of fabricated real-world personal data, every property, agency, and formatted contact number in this demo catalog is clearly labeled DEMO_DATA.',
  },
  {
    q: 'How do I view an agency or property in 3D Satellite View?',
    a: 'Open any property or agency profile page, or visit the 3D Map Explorer from the navigation bar. Switch between 3D Satellite, Satellite, Map, Terrain, and rotate the camera angle freely.',
  },
];

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('General Inquiry');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSentId(null);
    try {
      const res = await apiRequest<{ id: string }>('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      setSentId(res.id);
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 space-y-12 eos-fade-up">
      <div className="max-w-2xl space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
          Support &amp; Regional Desks
        </p>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Contact EstateOS Pakistan
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Questions about buying, renting, onboarding your agency, or scheduling property viewings? Reach our regional support team directly.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Support Form */}
        <div className="lg:col-span-6 rounded-2xl border border-blue-100 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Send a Support Message
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone (+92 300 0000000)"
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option>General Inquiry</option>
              <option>Buyer / Tenant Help</option>
              <option>Agency Onboarding</option>
              <option>Technical Support</option>
            </select>
            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="How can our team help you?"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            {error && <p className="text-xs text-red-600">{error}</p>}
            {sentId && (
              <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Message received (Ref: {sentId}). Our desk will respond shortly.</span>
              </div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              <Send className="w-4 h-4" />
              {busy ? 'Sending...' : 'Submit Message'}
            </button>
          </form>
        </div>

        {/* Regional Offices */}
        <div className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Regional Offices (DEMO_DATA)
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {OFFICES.map((office) => (
              <div
                key={office.city}
                className="rounded-2xl border border-blue-100 bg-white p-4 space-y-2 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {office.city}
                </h3>
                <p className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                  <span>{office.address}</span>
                </p>
                <p className="flex items-center gap-1.5 font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                  <Phone className="w-3.5 h-3.5" />
                  {office.phone}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Mail className="w-3.5 h-3.5" />
                  {office.email}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* FAQ */}
      <div className="space-y-4 max-w-3xl">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Frequently Asked Questions
        </h2>
        <div className="space-y-2.5">
          {FAQS.map((item, idx) => (
            <div
              key={item.q}
              className="rounded-2xl border border-blue-100 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 text-blue-600 transition-transform ${
                    openFaq === idx ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaq === idx && (
                <div className="px-5 pb-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
