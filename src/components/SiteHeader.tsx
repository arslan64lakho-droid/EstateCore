import { useState } from 'react';
import { Languages, Menu, Moon, Sun, User, X } from 'lucide-react';
import { useLanguage, type TranslationKey } from '../context/LanguageContext';
import type { SessionUser } from '../types';
import { NotificationBell } from './NotificationBell';
import { PWAInstallButton } from './PWAInstallButton';

export type PublicRoute =
  | { page: 'home' }
  | { page: 'properties'; city?: string; category?: string; mode?: string }
  | { page: 'property'; id: string; view?: 'photos' | '3d' }
  | { page: 'agencies' }
  | { page: 'agency'; id: string }
  | { page: 'agency-join' }
  | { page: 'agency-portal' }
  | { page: 'buyers' }
  | { page: 'buyer'; id: string }
  | { page: 'admin-studio' }
  | { page: 'admin-customers' }
  | { page: 'admin-applications' }
  | { page: 'admin-bookings' }
  | { page: 'map' }
  | { page: 'founder' }
  | { page: 'linkedin-kit' }
  | { page: 'verify'; ref: string }
  | { page: 'contact' }
  | { page: 'account' }
  | { page: 'console' };

interface SiteHeaderProps {
  currentPage: PublicRoute['page'];
  user: SessionUser | null;
  darkMode: boolean;
  onToggleTheme: () => void;
  onNavigate: (route: PublicRoute) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

const LINKS: Array<{ key: PublicRoute['page']; labelKey: TranslationKey; route: PublicRoute }> = [
  { key: 'home', labelKey: 'navHome', route: { page: 'home' } },
  { key: 'properties', labelKey: 'navProperties', route: { page: 'properties' } },
  { key: 'agencies', labelKey: 'navAgencies', route: { page: 'agencies' } },
  { key: 'map', labelKey: 'navMap', route: { page: 'map' } },
  { key: 'founder', labelKey: 'navFounder', route: { page: 'founder' } },
  { key: 'contact', labelKey: 'navContact', route: { page: 'contact' } },
];

export function SiteHeader({
  currentPage,
  user,
  darkMode,
  onToggleTheme,
  onNavigate,
  onOpenAuth,
}: SiteHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { lang, toggleLang, t } = useLanguage();

  const isStaff =
    user && ['SUPER_ADMIN', 'AGENCY_OWNER', 'PROPERTY_MANAGER', 'LANDLORD', 'MAINTENANCE_STAFF', 'TENANT'].includes(user.role);
  const canViewBuyers =
    user && ['SUPER_ADMIN', 'AGENCY_OWNER', 'PROPERTY_MANAGER', 'CUSTOMER'].includes(user.role);
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isAgencyOwner = user?.role === 'AGENCY_OWNER';
  const isAdminPage =
    currentPage === 'admin-studio' ||
    currentPage === 'admin-customers' ||
    currentPage === 'admin-applications' ||
    currentPage === 'admin-bookings';

  const handleNavigateHash = (hash: string) => {
    window.location.hash = hash;
  };

  return (
    <header className="sticky top-0 z-30 border-b border-blue-100 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B1220]/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-5 py-3.5">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="font-display text-xl font-bold tracking-tight text-blue-700 whitespace-nowrap shrink-0 dark:text-white cursor-pointer"
        >
          EstateOS
        </button>

        <nav className="hidden md:flex items-center gap-4 lg:gap-5 text-sm font-medium">
          {LINKS.map((link) => {
            const active =
              currentPage === link.key ||
              (link.key === 'properties' && currentPage === 'property') ||
              (link.key === 'agencies' && currentPage === 'agency');
            return (
              <button
                key={link.key}
                type="button"
                onClick={() => onNavigate(link.route)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-blue-700 font-semibold dark:text-blue-400'
                    : 'text-slate-600 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-400'
                }`}
              >
                {t(link.labelKey)}
              </button>
            );
          })}
          {canViewBuyers && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'buyers' })}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                currentPage === 'buyers' || currentPage === 'buyer'
                  ? 'text-blue-700 font-semibold dark:text-blue-400'
                  : 'text-slate-600 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-400'
              }`}
            >
              {t('navBuyersVault')}
            </button>
          )}
          {isAgencyOwner ? (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'agency-portal' })}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                currentPage === 'agency-portal'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              {t('navAgencyPortal')}
            </button>
          ) : (
            !isSuperAdmin &&
            user && (
              <button
                type="button"
                onClick={() => onNavigate({ page: 'agency-join' })}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  currentPage === 'agency-join'
                    ? 'text-blue-700 font-semibold'
                    : 'text-slate-600 hover:text-blue-700 dark:text-slate-300'
                }`}
              >
                {t('navJoinAgency')}
              </button>
            )
          )}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'admin-studio' })}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                isAdminPage
                  ? 'bg-[#0f2b5b] text-white'
                  : 'bg-blue-50 text-[#0f2b5b] border border-blue-200 hover:bg-blue-100'
              }`}
            >
              {t('navSuperAdmin')}
            </button>
          )}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={toggleLang}
            title={lang === 'en' ? 'اردو میں تبدیل کریں' : 'Switch to English'}
            aria-label={lang === 'en' ? 'Switch language to Urdu' : 'Switch language to English'}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 text-xs font-bold text-blue-800 hover:bg-blue-50 transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'اردو' : 'EN'}</span>
          </button>

          {user && <NotificationBell onNavigateHash={handleNavigateHash} />}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle light and dark theme"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'account' })}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  currentPage === 'account'
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-blue-200 bg-white text-slate-800 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                {user.fullName.split(' ')[0]}
              </button>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'console' })}
                  className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t('navConsole')}
                </button>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
              >
                {t('signIn')}
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                {t('createAccount')}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 text-blue-700 dark:border-slate-700 dark:text-slate-300"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-blue-100 bg-white px-5 py-4 space-y-2 eos-fade-up dark:border-slate-800 dark:bg-[#0B1220]">
          {LINKS.map((link) => (
            <button
              key={link.key}
              type="button"
              onClick={() => {
                onNavigate(link.route);
                setMobileOpen(false);
              }}
              className="block w-full rounded-lg px-3 py-2 text-start text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t(link.labelKey)}
            </button>
          ))}
          {canViewBuyers && (
            <button
              type="button"
              onClick={() => {
                onNavigate({ page: 'buyers' });
                setMobileOpen(false);
              }}
              className="block w-full rounded-lg px-3 py-2 text-start text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t('navBuyersVault')}
            </button>
          )}
          {isAgencyOwner ? (
            <button
              type="button"
              onClick={() => {
                onNavigate({ page: 'agency-portal' });
                setMobileOpen(false);
              }}
              className="block w-full rounded-lg px-3 py-2 text-start text-sm font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
            >
              {t('navAgencyPortal')}
            </button>
          ) : (
            !isSuperAdmin &&
            user && (
              <button
                type="button"
                onClick={() => {
                  onNavigate({ page: 'agency-join' });
                  setMobileOpen(false);
                }}
                className="block w-full rounded-lg px-3 py-2 text-start text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200"
              >
                {t('navJoinAsAgency')}
              </button>
            )
          )}
          {isSuperAdmin && (
            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onNavigate({ page: 'admin-studio' });
                  setMobileOpen(false);
                }}
                className="block w-full rounded-lg px-3 py-2 text-start text-sm font-bold text-[#0f2b5b] bg-blue-50 hover:bg-blue-100"
              >
                {t('navSuperAdminStudio')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate({ page: 'admin-customers' });
                  setMobileOpen(false);
                }}
                className="block w-full rounded-lg px-3 py-2 text-start text-sm font-semibold text-blue-800 hover:bg-blue-50"
              >
                {t('navCustomerSignups')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate({ page: 'admin-applications' });
                  setMobileOpen(false);
                }}
                className="block w-full rounded-lg px-3 py-2 text-start text-sm font-semibold text-blue-800 hover:bg-blue-50"
              >
                {t('navAgencyRequests')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate({ page: 'admin-bookings' });
                  setMobileOpen(false);
                }}
                className="block w-full rounded-lg px-3 py-2 text-start text-sm font-semibold text-blue-800 hover:bg-blue-50"
              >
                {t('navBookingsSold')}
              </button>
            </div>
          )}
          <div className="pt-2 border-t border-blue-100 flex flex-wrap gap-2 dark:border-slate-800">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate({ page: 'account' });
                    setMobileOpen(false);
                  }}
                  className="flex-1 rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700"
                >
                  {t('navMyAccount')}
                </button>
                {isStaff && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate({ page: 'console' });
                      setMobileOpen(false);
                    }}
                    className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                  >
                    {t('navOperationsConsole')}
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onOpenAuth('login');
                    setMobileOpen(false);
                  }}
                  className="flex-1 rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700"
                >
                  {t('signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenAuth('register');
                    setMobileOpen(false);
                  }}
                  className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  {t('createAccount')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
