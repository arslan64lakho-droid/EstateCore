import { useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { DashboardWorkspace } from './components/DashboardWorkspace';
import { FounderIntroOverlay } from './components/FounderIntroOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SiteFooter } from './components/SiteFooter';
import { SiteHeader, type PublicRoute } from './components/SiteHeader';
import { WelcomeAnimation } from './components/WelcomeAnimation';
import { ScrollProgressBar3D } from './components/motion/Motion3D';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { apiRequest } from './lib/api';
import { AccountPage } from './pages/AccountPage';
import { AdminApplicationsPage } from './pages/AdminApplicationsPage';
import { AdminBookingsPage } from './pages/AdminBookingsPage';
import { AdminCustomersPage } from './pages/AdminCustomersPage';
import { AdminStudioPage } from './pages/AdminStudioPage';
import { AgenciesPage } from './pages/AgenciesPage';
import { AgencyDetailPage } from './pages/AgencyDetailPage';
import { AgencyJoinPage } from './pages/AgencyJoinPage';
import { AgencyPortalPage } from './pages/AgencyPortalPage';
import { BuyerDetailPage } from './pages/BuyerDetailPage';
import { BuyersPage } from './pages/BuyersPage';
import { ContactPage } from './pages/ContactPage';
import { FounderPage } from './pages/FounderPage';
import { HomePage } from './pages/HomePage';
import { LinkedInKitPage } from './pages/LinkedInKitPage';
import { MapExplorerPage } from './pages/MapExplorerPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';
import { VerifyPage } from './pages/VerifyPage';
import type { GeographyProvince } from './types';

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
      return segments[1]
        ? {
            page: 'property',
            id: decodeURIComponent(segments[1]),
            view: params.get('view') === '3d' ? '3d' : undefined,
          }
        : { page: 'properties' };
    case 'agencies':
      return { page: 'agencies' };
    case 'agency':
      return segments[1]
        ? { page: 'agency', id: decodeURIComponent(segments[1]) }
        : { page: 'agencies' };
    case 'agency-join':
      return { page: 'agency-join' };
    case 'agency-portal':
      return { page: 'agency-portal' };
    case 'buyers':
      return segments[1]
        ? { page: 'buyer', id: decodeURIComponent(segments[1]) }
        : { page: 'buyers' };
    case 'admin':
      if (segments[1] === 'studio') return { page: 'admin-studio' };
      if (segments[1] === 'customers') return { page: 'admin-customers' };
      if (segments[1] === 'applications') return { page: 'admin-applications' };
      if (segments[1] === 'bookings') return { page: 'admin-bookings' };
      return { page: 'admin-studio' };
    case 'super-admin':
      if (segments[1] === 'customers') return { page: 'admin-customers' };
      if (segments[1] === 'applications') return { page: 'admin-applications' };
      if (segments[1] === 'bookings') return { page: 'admin-bookings' };
      return { page: 'admin-studio' };
    case 'map':
      return { page: 'map' };
    case 'founder':
      return { page: 'founder' };
    case 'linkedin-kit':
      return { page: 'linkedin-kit' };
    case 'verify':
      return segments[1]
        ? { page: 'verify', ref: decodeURIComponent(segments[1]) }
        : { page: 'home' };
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
      return route.view === '3d'
        ? `#/property/${encodeURIComponent(route.id)}?view=3d`
        : `#/property/${encodeURIComponent(route.id)}`;
    case 'agencies':
      return '#/agencies';
    case 'agency':
      return `#/agency/${encodeURIComponent(route.id)}`;
    case 'agency-join':
      return '#/agency-join';
    case 'agency-portal':
      return '#/agency-portal';
    case 'buyers':
      return '#/buyers';
    case 'buyer':
      return `#/buyers/${encodeURIComponent(route.id)}`;
    case 'admin-studio':
      return '#/admin/studio';
    case 'admin-customers':
      return '#/admin/customers';
    case 'admin-applications':
      return '#/admin/applications';
    case 'admin-bookings':
      return '#/admin/bookings';
    case 'map':
      return '#/map';
    case 'founder':
      return '#/founder';
    case 'linkedin-kit':
      return '#/linkedin-kit';
    case 'verify':
      return `#/verify/${encodeURIComponent(route.ref)}`;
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

function SessionLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-[#f4f7fb] flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4">
        <div className="h-10 w-44 rounded-xl bg-blue-100 animate-pulse mx-auto" />
        <div className="h-64 rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
          <div className="h-6 w-2/3 bg-slate-100 rounded-lg animate-pulse" />
          <div className="h-11 w-full bg-slate-100 rounded-xl animate-pulse" />
          <div className="h-11 w-full bg-slate-100 rounded-xl animate-pulse" />
          <div className="h-11 w-full bg-blue-100 rounded-xl animate-pulse" />
        </div>
      </div>
    </div>
  );
}

function EstateAppShell() {
  const {
    user,
    loading,
    savedIds,
    toggleSave,
    signOut,
    welcomeUser,
    dismissWelcome,
    showFounderIntro,
    dismissFounderIntro,
  } = useAuth();
  const [darkMode, setDarkMode] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [route, setRoute] = useState<PublicRoute>(() => {
    const p = window.location.pathname.replace(/\/+$/, '');
    if (!window.location.hash && p === '/founder') return { page: 'founder' };
    if (!window.location.hash && p === '/linkedin-kit') return { page: 'linkedin-kit' };
    if (!window.location.hash && p.startsWith('/verify/')) {
      const ref = p.slice('/verify/'.length);
      if (ref) return { page: 'verify', ref: decodeURIComponent(ref) };
    }
    return parseHashRoute(window.location.hash);
  });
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

  // Load Pakistan geography strictly after authentication succeeds
  useEffect(() => {
    if (!user) {
      setGeography([]);
      return;
    }
    apiRequest<{ provinces: GeographyProvince[] }>('/api/geography')
      .then((geoRes) => setGeography(geoRes.provinces))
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

  const navigateHash = (hashStr: string) => {
    navigate(parseHashRoute(hashStr));
  };

  // PUBLIC FOUNDER PAGE: viewable before login so visitors can meet Muhammad Rizwan
  if (!user && route.page === 'founder') {
    return (
      <FounderPage
        isAuthenticated={false}
        onBack={() => navigate({ page: 'home' })}
      />
    );
  }

  // PUBLIC QR VERIFICATION PAGE: scannable before login, exposes zero PII
  if (route.page === 'verify') {
    return (
      <>
        <VerifyPage refId={route.ref} onBack={() => navigate({ page: 'home' })} />
        <OfflineIndicator />
      </>
    );
  }

  // LINKEDIN KIT DOWNLOAD GALLERY (accessible via #/linkedin-kit)
  if (!user && route.page === 'linkedin-kit') {
    return <LinkedInKitPage onBack={() => navigate({ page: 'home' })} />;
  }

  // STRICT AUTH-FIRST GATE: zero public dashboard/listings/record access until signed in
  if (loading) {
    return <SessionLoadingSkeleton />;
  }

  if (!user) {
    return (
      <>
        {quotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            Google Maps Platform quota reached.
          </div>
        )}
        <AuthGate onOpenFounder={() => navigate({ page: 'founder' })} />
      </>
    );
  }

  const savedSet = new Set(savedIds);
  const canEnterConsole = STAFF_ROLES.has(user.role);

  const handleLogout = async () => {
    await signOut();
    window.location.hash = '#/';
  };

  const renderMainContent = () => {
    switch (route.page) {
      case 'home':
        return (
          <HomePage
            user={user}
            savedIds={savedSet}
            onToggleSave={toggleSave}
            onNavigate={navigate}
            onOpenAuth={() => navigate({ page: 'account' })}
          />
        );
      case 'properties':
        return (
          <PropertiesPage
            initialCity={route.city}
            initialCategory={route.category}
            initialMode={route.mode}
            savedIds={savedSet}
            onToggleSave={toggleSave}
            onNavigate={navigate}
          />
        );
      case 'property':
        return (
          <PropertyDetailPage
            propertyId={route.id}
            initialView={route.view}
            user={user}
            savedIds={savedSet}
            onToggleSave={toggleSave}
            onNavigate={navigate}
          />
        );
      case 'agencies':
        return <AgenciesPage onNavigate={navigate} />;
      case 'agency':
        return <AgencyDetailPage agencyId={route.id} user={user} onNavigate={navigate} />;
      case 'agency-join':
        return <AgencyJoinPage onNavigate={navigateHash} />;
      case 'agency-portal':
        return <AgencyPortalPage onNavigate={navigateHash} />;
      case 'buyers':
        return (
          <BuyersPage
            onOpenBuyer={(id) => navigate({ page: 'buyer', id })}
            onOpenStudio={() => navigate({ page: 'admin-studio' })}
          />
        );
      case 'buyer':
        return (
          <BuyerDetailPage
            buyerId={route.id}
            onBack={() => navigate({ page: 'buyers' })}
            onOpenProperty={(id) => navigate({ page: 'property', id })}
          />
        );
      case 'admin-studio':
        return (
          <AdminStudioPage
            onOpenBuyer={(id) => navigate({ page: 'buyer', id })}
            onNavigate={navigateHash}
          />
        );
      case 'admin-customers':
        return <AdminCustomersPage onNavigate={navigateHash} />;
      case 'admin-applications':
        return <AdminApplicationsPage onNavigate={navigateHash} />;
      case 'admin-bookings':
        return <AdminBookingsPage onNavigate={navigateHash} />;
      case 'map':
        return <MapExplorerPage onNavigate={navigate} />;
      case 'founder':
        return (
          <FounderPage
            isAuthenticated={true}
            onBack={() => navigate({ page: 'home' })}
            onContact={() => navigate({ page: 'contact' })}
          />
        );
      case 'linkedin-kit':
        return <LinkedInKitPage onBack={() => navigate({ page: 'founder' })} />;
      case 'contact':
        return <ContactPage />;
      case 'account':
      case 'console':
        return (
          <AccountPage
            user={user}
            onOpenAuth={() => navigate({ page: 'account' })}
            onLogout={handleLogout}
            onToggleSave={toggleSave}
            onNavigate={navigate}
          />
        );
    }
  };

  return (
    <>
      <ScrollProgressBar3D />
      {welcomeUser && (
        <WelcomeAnimation
          fullName={welcomeUser.fullName}
          roleLabel={welcomeUser.roleLabel}
          onComplete={dismissWelcome}
        />
      )}
      {!welcomeUser && showFounderIntro && (
        <FounderIntroOverlay
          onMoveToWebsite={dismissFounderIntro}
          onViewFullProfile={() => {
            dismissFounderIntro();
            navigate({ page: 'founder' });
          }}
        />
      )}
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

      {route.page === 'console' && canEnterConsole ? (
        <DashboardWorkspace
          user={user}
          geography={geography}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((d) => !d)}
          onBackToPortal={() => navigate({ page: 'home' })}
          onSignedOut={handleLogout}
        />
      ) : (
        <div className="min-h-screen flex flex-col bg-[#F4F7FC] text-slate-900 dark:bg-[#0B1220] dark:text-slate-100">
          <SiteHeader
            currentPage={route.page}
            user={user}
            darkMode={darkMode}
            onToggleTheme={() => setDarkMode((d) => !d)}
            onNavigate={navigate}
            onOpenAuth={() => navigate({ page: 'account' })}
          />
          <main className="flex-1">{renderMainContent()}</main>
          <SiteFooter onNavigate={navigate} onOpenAuth={() => navigate({ page: 'account' })} />
        </div>
      )}
      <OfflineIndicator />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <EstateAppShell />
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
