import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  Mail,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../lib/api';
import { CountryPhoneInput, type CountryPhoneValue } from './CountryPhoneInput';

interface DemoAccount {
  email: string;
  fullName: string;
  role: string;
  agency: string;
}

interface ShowcaseSlide {
  id: string;
  image: string;
  alt: string;
  city: string;
  district: string;
  propertyType: string;
}

const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'islamabad',
    image: '/src/assets/images/auth_hero_islamabad_villa_1798209195967.jpg',
    alt: 'Modern glass and limestone residence overlooking the Margalla Hills in Islamabad at dusk',
    city: 'Islamabad',
    district: 'Margalla Foothills',
    propertyType: 'Private Residence',
  },
  {
    id: 'karachi',
    image: '/src/assets/images/auth_hero_karachi_towers_1798209195989.jpg',
    alt: 'Waterfront residential twin towers overlooking the Arabian Sea coast in Karachi at twilight',
    city: 'Karachi',
    district: 'Clifton Waterfront',
    propertyType: 'Residential Towers',
  },
  {
    id: 'lahore',
    image: '/src/assets/images/auth_hero_lahore_estate_1798209194956.jpg',
    alt: 'Contemporary limestone courtyard estate with reflection pool in Lahore',
    city: 'Lahore',
    district: 'Heritage Courtyard',
    propertyType: 'Estate Pavilion',
  },
];

const SLIDE_DURATION_MS = 6000;

export function AuthGate({ onOpenFounder }: { onOpenFounder?: () => void }) {
  const { signIn, signInWithFirebaseGoogle, register } = useAuth();
  const { lang, toggleLang, t } = useLanguage();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phoneState, setPhoneState] = useState<CountryPhoneValue>({
    countryIso: 'PK',
    countryCode: '+92',
    phone: '',
    fullNumber: '+92',
  });
  const [city, setCity] = useState('Karachi');
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDemoList, setShowDemoList] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [demoHint, setDemoHint] = useState('');
  const [activeSlide, setActiveSlide] = useState(0);
  const [slideFailed, setSlideFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    apiRequest<{ accounts: DemoAccount[]; sandboxPasswordHint: string }>('/api/auth/demo-accounts')
      .then((res) => {
        if (!active) return;
        setDemoAccounts(res.accounts);
        setDemoHint(res.sandboxPasswordHint);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, []);

  const currentSlide = SHOWCASE_SLIDES[activeSlide];

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleBusy(true);
    try {
      await signInWithFirebaseGoogle(rememberMe);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google sign-in window was closed before completing verification.');
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the Google sign-in popup. Please allow popups and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          `This domain (${window.location.hostname}) needs to be added to Firebase Authorized Domains.`
        );
      } else {
        setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const detectAttributionPlatform = (): string => {
    try {
      const params = new URLSearchParams(window.location.search || window.location.hash.split('?')[1] || '');
      const utm = (params.get('utm_source') || params.get('ref') || '').toUpperCase();
      if (['TIKTOK', 'YOUTUBE', 'FACEBOOK', 'INSTAGRAM', 'GOOGLE', 'CAMPAIGN', 'REFERRAL', 'DIRECT'].includes(utm)) {
        return utm;
      }
      if (document.referrer.toLowerCase().includes('tiktok')) return 'TIKTOK';
      if (document.referrer.toLowerCase().includes('youtube')) return 'YOUTUBE';
      if (document.referrer.toLowerCase().includes('google')) return 'GOOGLE';
      if (document.referrer.toLowerCase().includes('facebook')) return 'FACEBOOK';
      if (document.referrer.toLowerCase().includes('instagram')) return 'INSTAGRAM';
    } catch {
      // default
    }
    return 'WEB';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signIn(email.trim(), password, rememberMe);
      } else {
        await register({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phoneState.phone.trim() || undefined,
          countryCode: phoneState.countryCode,
          countryIso: phoneState.countryIso,
          city,
          sourcePlatform: detectAttributionPlatform(),
          password,
          rememberMe,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoFill = (acct: DemoAccount) => {
    setMode('signin');
    setEmail(acct.email);
    setPassword(demoHint);
    setError(null);
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white text-slate-900 overflow-x-hidden">
      {/* Left Cinematic Architectural Showcase */}
      <aside className="relative lg:col-span-7 min-h-[380px] sm:min-h-[440px] lg:min-h-screen bg-[#091833] text-white overflow-hidden flex flex-col justify-between">
        {/* Crossfading Architectural Photography with Ken Burns Zoom */}
        {SHOWCASE_SLIDES.map((slide, index) => {
          const isActive = index === activeSlide;
          const failed = slideFailed[slide.id];
          return (
            <div
              key={slide.id}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-opacity duration-1000 ease-out ${
                isActive ? 'opacity-100 z-0' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              {!failed ? (
                <img
                  key={isActive ? `${slide.id}-active` : slide.id}
                  src={slide.image}
                  alt={slide.alt}
                  referrerPolicy="no-referrer"
                  onError={() => setSlideFailed((prev) => ({ ...prev, [slide.id]: true }))}
                  className={`h-full w-full object-cover object-center ${
                    isActive ? 'eos-ken-burns' : ''
                  }`}
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#091833] via-[#0f2b5b] to-[#1e40af]" />
              )}
            </div>
          );
        })}

        {/* Measured Contrast Scrim for WCAG AA Legibility */}
        <div
          className="absolute inset-0 z-10 pointer-events-none bg-gradient-to-t from-[#061124]/92 via-[#061124]/30 to-[#061124]/55"
          aria-hidden="true"
        />

        {/* Top Bar inside Showcase */}
        <div className="relative z-20 flex items-center justify-between gap-6 px-7 pt-7 sm:px-10 sm:pt-9 lg:px-12 lg:pt-10">
          <div className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap">
            EstateOS
          </div>

          <div className="flex items-center gap-3" role="tablist" aria-label="Featured property photography">
            {SHOWCASE_SLIDES.map((slide, idx) => {
              const selected = idx === activeSlide;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`View ${slide.city} architecture`}
                  onClick={() => setActiveSlide(idx)}
                  className={`text-xs font-mono tabular-nums tracking-wider transition-opacity cursor-pointer pb-1 border-b ${
                    selected
                      ? 'text-white border-white opacity-100'
                      : 'text-white/65 border-transparent hover:text-white hover:opacity-100'
                  }`}
                >
                  0{idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Editorial Story & Slide Progress */}
        <div className="relative z-20 px-7 pb-8 pt-20 sm:px-10 sm:pb-10 lg:px-12 lg:pb-12 max-w-2xl">
          <div
            key={currentSlide.id}
            className="eos-fade-up space-y-4"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-blue-100/90 tracking-wide">
              <span>{currentSlide.city}</span>
              <span aria-hidden="true">·</span>
              <span>{currentSlide.district}</span>
              <span aria-hidden="true">·</span>
              <span>{currentSlide.propertyType}</span>
            </div>

            <h1 className="font-display text-[clamp(1.85rem,3.4vw,3.15rem)] font-bold leading-[1.08] tracking-tight text-white text-balance">
              {t('authHeroTitle')}
            </h1>

            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
              {t('authHeroSubtitle')}
            </p>
          </div>

          {/* Horizontal Hairline Architectural Summary (zero pill clutter) */}
          <div className="mt-8 pt-6 border-t border-white/20 grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs">
            <div>
              <div className="font-semibold text-white">{t('authBadge1Title')}</div>
              <p className="mt-1 text-slate-300 leading-relaxed">
                Buyer Vaults, Agency Portals, and Super Admin isolated by role.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white">{t('authBadge2Title')}</div>
              <p className="mt-1 text-slate-300 leading-relaxed">
                PDF receipts and public QR certificates with zero exposed PII.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white">{t('authBadge3Title')}</div>
              <p className="mt-1 text-slate-300 leading-relaxed">
                Verified Google Sign-In and session-guarded property records.
              </p>
            </div>
          </div>

          {/* Animated Slide Progress Hairline */}
          <div className="mt-7 h-[2px] w-full bg-white/20 overflow-hidden">
            <div
              key={`progress-${activeSlide}`}
              className="h-full w-full bg-white eos-slide-progress"
            />
          </div>
        </div>
      </aside>

      {/* Right Crisp White Authentication Workspace */}
      <main className="lg:col-span-5 flex flex-col justify-between bg-white px-6 py-8 sm:px-10 lg:px-12 lg:py-10">
        {/* Top Utility Controls */}
        <div className="flex items-center justify-between gap-4 eos-fade-up">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Building2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span className="truncate">estate-core.vercel.app</span>
          </div>
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-blue-300 hover:text-blue-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Languages className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>{lang === 'en' ? 'اردو' : 'English'}</span>
          </button>
        </div>

        {/* Centered Form Column */}
        <div className="w-full max-w-md mx-auto my-8 lg:my-auto py-4 eos-fade-up-delay-1">
          <div className="flex rounded-lg bg-slate-100 p-1 mb-7">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap ${
                mode === 'signin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('signIn')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('createAccount')}
            </button>
          </div>

          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {mode === 'signin' ? t('authWelcomeBack') : t('authCreateBuyer')}
          </h2>
          <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
            {mode === 'signin' ? t('authSigninDesc') : t('authRegisterDesc')}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {/* Real Firebase Google Sign-In */}
          <div className="mt-6">
            <button
              type="button"
              disabled={googleBusy || busy}
              onClick={handleGoogleSignIn}
              className="w-full h-11 flex items-center justify-center gap-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 hover:border-slate-400 text-sm font-semibold text-slate-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              {googleBusy ? (
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" aria-hidden="true" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
              )}
              <span>{googleBusy ? t('verifyingGoogle') : t('continueWithGoogle')}</span>
            </button>
          </div>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400 font-medium">{t('orWithEmail')}</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t('fullName')}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Muhammad Usman"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-colors"
                  />
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t('phoneLabel')}
                    </label>
                    <CountryPhoneInput
                      value={phoneState.phone}
                      countryIso={phoneState.countryIso}
                      onChange={setPhoneState}
                      placeholder="300 0000000"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t('city')}
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-colors"
                    >
                      <option>Karachi</option>
                      <option>Lahore</option>
                      <option>Islamabad</option>
                      <option>Rawalpindi</option>
                      <option>Faisalabad</option>
                      <option>Multan</option>
                      <option>Peshawar</option>
                      <option>Quetta</option>
                      <option>Sialkot</option>
                      <option>Dubai</option>
                      <option>Riyadh</option>
                      <option>London</option>
                      <option>Toronto</option>
                      <option>Other</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t('emailAddress')}
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-400 absolute start-3.5 top-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@estateos.pk"
                  autoComplete="email"
                  className="w-full h-11 ps-10 pe-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t('password')}
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-slate-400 absolute start-3.5 top-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 6 : 4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  className="w-full h-11 ps-10 pe-10 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute end-2.5 top-2.5 inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              {t('keepSignedIn')}
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 flex items-center justify-center gap-2 rounded-lg bg-[#0f2b5b] hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {mode === 'signin' ? (
                <>
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>{busy ? t('signingIn') : t('signInSecurely')}</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{busy ? t('creatingAccount') : t('authCreateBuyer')}</span>
                </>
              )}
            </button>
          </form>

          {/* Collapsible Demo Accounts Picker */}
          {demoAccounts.length > 0 && (
            <div className="mt-6 pt-5 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowDemoList((prev) => !prev)}
                className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-blue-700 transition-colors cursor-pointer"
              >
                <span>Quick Role Sandbox Accounts</span>
                {showDemoList ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              {showDemoList && (
                <div className="mt-3 space-y-1.5 max-h-52 overflow-y-auto pe-1">
                  {demoAccounts.map((acct) => (
                    <button
                      key={acct.email}
                      type="button"
                      onClick={() => handleDemoFill(acct)}
                      className="w-full text-start px-3 py-2 rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900">{acct.fullName}</span>
                        <span className="text-[11px] font-medium text-blue-700">
                          {acct.role.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {acct.email} · {acct.agency}
                      </div>
                    </button>
                  ))}
                  {demoHint && (
                    <div className="text-[11px] text-slate-500 pt-1">
                      Sandbox password auto-fills when you select a role.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Public Founder Link */}
        <div className="pt-5 border-t border-slate-200 eos-fade-up-delay-2">
          {onOpenFounder && (
            <button
              type="button"
              onClick={onOpenFounder}
              className="group w-full flex items-center gap-3.5 text-start cursor-pointer"
            >
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-20_at_12.27.39_AM_0c517b2a.jpeg"
                alt="Muhammad Rizwan"
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-full object-cover object-top shrink-0 border border-slate-200"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 group-hover:text-blue-700 transition-colors truncate">
                  Founder · Muhammad Rizwan
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {t('founderTaglineAuth')}
                </div>
              </div>
              <ArrowRight
                className="h-4 w-4 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
