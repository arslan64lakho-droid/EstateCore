import { useState } from 'react';
import { Menu, Moon, Sun, User, X } from 'lucide-react';
import type { SessionUser } from '../types';

export type PublicRoute =
  | { page: 'home' }
  | { page: 'properties'; city?: string; category?: string; mode?: string }
  | { page: 'property'; id: string }
  | { page: 'agencies' }
  | { page: 'agency'; id: string }
  | { page: 'map' }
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

const LINKS: Array<{ key: PublicRoute['page']; label: string; route: PublicRoute }> = [
  { key: 'home', label: 'Home', route: { page: 'home' } },
  { key: 'properties', label: 'Properties', route: { page: 'properties' } },
  { key: 'agencies', label: 'Agencies', route: { page: 'agencies' } },
  { key: 'map', label: '3D Map', route: { page: 'map' } },
  { key: 'contact', label: 'Contact', route: { page: 'contact' } },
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

  const isStaff =
    user && ['SUPER_ADMIN', 'AGENCY_OWNER', 'PROPERTY_MANAGER', 'LANDLORD', 'MAINTENANCE_STAFF', 'TENANT'].includes(user.role);

  return (
    <header className="sticky top-0 z-30 border-b border-blue-100 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B1220]/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="font-display text-xl font-bold tracking-tight text-blue-700 whitespace-nowrap shrink-0 dark:text-white"
        >
          EstateOS
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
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
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-blue-700 font-semibold dark:text-blue-400'
                    : 'text-slate-600 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-400'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle light and dark theme"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'account' })}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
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
                  className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  Console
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
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                Create Account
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
              className="block w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {link.label}
            </button>
          ))}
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
                  My Account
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
                    Operations Console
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
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenAuth('register');
                    setMobileOpen(false);
                  }}
                  className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  Create Account
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
