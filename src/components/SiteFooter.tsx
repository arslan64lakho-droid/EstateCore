import type { PublicRoute } from './SiteHeader';

interface SiteFooterProps {
  onNavigate: (route: PublicRoute) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

export function SiteFooter({ onNavigate, onOpenAuth }: SiteFooterProps) {
  return (
    <footer className="border-t border-blue-100 bg-white dark:border-slate-800 dark:bg-[#0B1220]">
      <div className="mx-auto max-w-7xl px-5 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
        <div>
          <p className="font-display text-lg font-bold text-blue-700 dark:text-white">EstateOS</p>
          <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-400">
            Pakistan&apos;s multi-tenant real estate marketplace and property operations platform connecting buyers, tenants, landlords, and 10,250+ agencies.
          </p>
          <p className="mt-3 font-mono text-[11px] text-amber-700 dark:text-amber-400">
            DEMO_DATA sandbox · Synthetic listings &amp; phone numbers
          </p>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">Explore</h4>
          <ul className="mt-3 space-y-2 text-slate-600 dark:text-slate-400">
            <li><button type="button" onClick={() => onNavigate({ page: 'properties' })} className="hover:text-blue-700">All Properties (5,000+)</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'agencies' })} className="hover:text-blue-700">Agency Directory (10k+)</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'map' })} className="hover:text-blue-700">3D Satellite Map Explorer</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'contact' })} className="hover:text-blue-700">Contact &amp; Support</button></li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">Top Cities</h4>
          <ul className="mt-3 space-y-2 text-slate-600 dark:text-slate-400">
            {['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Peshawar'].map((city) => (
              <li key={city}>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'properties', city })}
                  className="hover:text-blue-700"
                >
                  Properties in {city}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">Account</h4>
          <ul className="mt-3 space-y-2 text-slate-600 dark:text-slate-400">
            <li><button type="button" onClick={() => onOpenAuth('login')} className="hover:text-blue-700">Sign In</button></li>
            <li><button type="button" onClick={() => onOpenAuth('register')} className="hover:text-blue-700">Create Free Account</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'account' })} className="hover:text-blue-700">Saved Properties &amp; Inquiries</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'console' })} className="hover:text-blue-700">Agency / Admin Console</button></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-blue-100 py-4 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        © {new Date().getFullYear()} EstateOS Pakistan · All demo records clearly labeled DEMO_DATA
      </div>
    </footer>
  );
}
