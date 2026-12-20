import { useEffect, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { DashboardWorkspace } from './components/DashboardWorkspace';
import { SiteFooter } from './components/SiteFooter';
import { SiteHeader, type PublicRoute } from './components/SiteHeader';
import { apiRequest, setAuthToken } from './lib/api';
import { AccountPage } from './pages/AccountPage';
import { AgenciesPage } from './pages/AgenciesPage';
import { AgencyDetailPage } from './pages/AgencyDetailPage';
import { ContactPage } from './pages/ContactPage';
import { HomePage } from './pages/HomePage';
import { MapExplorerPage } from './pages/MapExplorerPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';
import type { AccountDashboard, GeographyProvince, SessionUser } from './types';

function parseHashRoute(hashStr: string): PublicRoute {
  const clean = hashStr.replace(/^#\/?/, '').trim();
  if (!clean) return { page: 'home' };

  const [pathPart, queryPart] = clean.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const params = new URLSearchParams(queryPart || '');

  switch (segments[0]) {
    case 'properties':
      return {
        page: 'properties',
        city: params.get('city') || undefined,
        category: params.get('category') || undefined,
        mode: params.get('mode') || undefined,
      };
    case 'property':
      return segments[1] ? { page: 'property', id: decodeURIComponent(segments[1]) } : { page: 'properties' };
    case 'agencies':
      return { page: 'agencies' };
    case 'agency':
      return segments[1] ? { page: 'agency', id: decodeURIComponent(segments[1]) } : { page: 'agencies' };
    case 'map':
      return { page: 'map' };
    case 'contact':
      return { page: 'contact' };
    case 'account':
      return { page: 'account' };
    case 'console':
      return { page: 'console' };
    default:
      return { page: 'home' };
  }
}

function routeToHash(route: PublicRoute): string {
  switch (route.page) {
    case 'home':
      return '#/';
    case 'properties': {
      const p = new URLSearchParams();
      if (route.city) p.set('city', route.city);
      if (route.category) p.set('category', route.category);
      if (route.mode) p.set('mode', route.mode);
      const q = p.toString();
      return q ? `#/properties?${q}` : '#/properties';
    }
    case 'property':
      return `#/property/${encodeURIComponent(route.id)}`;
    case 'agencies':
      return '#/agencies';
    case 'agency':
      return `#/agency/${encodeURIComponent(route.id)}`;
    case 'map':
      return '#/map';
    case 'contact':
      return '#/contact';
    case 'account':
      return '#/account';
    case 'console':
      return '#/console';
  }
}

const STAFF_ROLES = new Set([
  'SUPER_ADMIN',
  'AGENCY_OWNER',
  'PROPERTY_MANAGER',
  'LANDLORD',
  'MAINTENANCE_STAFF',
  'TENANT',
]);

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [route, setRoute] = useState<PublicRoute>(() => parseHashRoute(window.location.hash));
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [geography, setGeography] = useState<GeographyProvince[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Load Pakistan geography and silently restore persistent login session (HttpOnly cookie)
  useEffect(() => {
    apiRequest<{ provinces: GeographyProvince[] }>('/api/geography')
      .then((geoRes) => setGeography(geoRes.provinces))
      .catch(() => {});

    apiRequest<{ user: SessionUser }>('/api/auth/me')
      .then((res) => {
        if (res.user) setUser(res.user);
      })
      .catch(() => {
        // anonymous visitor — ignore 401
      });
  }, []);

  // Keep saved properties synced whenever user changes
  useEffect(() => {
    if (!user) {
      setSavedIds(new Set());
      return;
    }
    apiRequest<AccountDashboard>('/api/account/dashboard')
      .then((res) => setSavedIds(new Set(res.savedProperties.map((p) => p.id))))
      .catch(() => {});
  }, [user?.id]);

  const navigate = (nextRoute: PublicRoute) => {
    const nextHash = routeToHash(nextRoute);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      setRoute(nextRoute);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAuth = (mode: 'login' | 'register' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleToggleSave = async (propertyId: string) => {
    if (!user) {
      openAuth('register');
      return;
    }
    const alreadySaved = savedIds.has(propertyId);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (alreadySaved) next.delete(propertyId);
      else next.add(propertyId);
      return next;
    });
    try {
      if (alreadySaved) {
        await apiRequest(`/api/account/saved/${encodeURIComponent(propertyId)}`, {
          method: 'DELETE',
        });
      } else {
        await apiRequest('/api/account/saved', {
          method: 'POST',
          body: JSON.stringify({ propertyId }),
        });
      }
    } catch {
      // Revert on failure
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (alreadySaved) next.add(propertyId);
        else next.delete(propertyId);
        return next;
      });
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setSavedIds(new Set());
    if (route.page === 'console' || route.page === 'account') {
      navigate({ page: 'home' });
    }
  };

  const canEnterConsole = Boolean(user && STAFF_ROLES.has(user.role));

  const renderMainContent = () => {
    switch (route.page) {
      case 'home':
        return (
          <HomePage
            user={user}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            onNavigate={navigate}
            onOpenAuth={openAuth}
          />
        );
      case 'properties':
        return (
          <PropertiesPage
            initialCity={route.city}
            initialCategory={route.category}
            initialMode={route.mode}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            onNavigate={navigate}
          />
        );
      case 'property':
        return (
          <PropertyDetailPage
            propertyId={route.id}
            user={user}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            onNavigate={navigate}
          />
        );
      case 'agencies':
        return <AgenciesPage onNavigate={navigate} />;
      case 'agency':
        return <AgencyDetailPage agencyId={route.id} user={user} onNavigate={navigate} />;
      case 'map':
        return <MapExplorerPage onNavigate={navigate} />;
      case 'contact':
        return <ContactPage />;
      case 'account':
        return (
          <AccountPage
            user={user}
            onOpenAuth={openAuth}
            onLogout={handleLogout}
            onToggleSave={handleToggleSave}
            onNavigate={navigate}
          />
        );
      case 'console':
        return (
          <AccountPage
            user={user}
            onOpenAuth={openAuth}
            onLogout={handleLogout}
            onToggleSave={handleToggleSave}
            onNavigate={navigate}
          />
        );
    }
  };

  return (
    <>
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {route.page === 'console' && canEnterConsole && user ? (
        <DashboardWorkspace
          user={user}
          geography={geography}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((d) => !d)}
          onBackToPortal={() => navigate({ page: 'home' })}
          onSignedOut={() => {
            setUser(null);
            setSavedIds(new Set());
            navigate({ page: 'home' });
          }}
        />
      ) : (
        <div className="min-h-screen flex flex-col bg-[#F4F7FC] text-slate-900 dark:bg-[#0B1220] dark:text-slate-100">
          <SiteHeader
            currentPage={route.page}
            user={user}
            darkMode={darkMode}
            onToggleTheme={() => setDarkMode((d) => !d)}
            onNavigate={navigate}
            onOpenAuth={openAuth}
          />
          <main className="flex-1">{renderMainContent()}</main>
          <SiteFooter onNavigate={navigate} onOpenAuth={openAuth} />
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(signedInUser) => {
          setUser(signedInUser);
          if (STAFF_ROLES.has(signedInUser.role)) {
            if (route.page === 'home' || route.page === 'console') {
              navigate({ page: 'console' });
            }
          } else {
            if (route.page !== 'property' && route.page !== 'agency') {
              navigate({ page: 'account' });
            }
          }
        }}
      />
    </>
  );
}
