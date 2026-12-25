import { useLanguage } from '../context/LanguageContext';
import type { PublicRoute } from './SiteHeader';

interface SiteFooterProps {
  onNavigate: (route: PublicRoute) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

export function SiteFooter({ onNavigate, onOpenAuth }: SiteFooterProps) {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-blue-100 bg-white dark:border-slate-800 dark:bg-[#0B1220]">
      <div className="mx-auto max-w-7xl px-5 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
        <div>
          <p className="font-display text-lg font-bold text-blue-700 dark:text-white">EstateOS</p>
          <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-400">
            {t('footerDesc')}
          </p>
          <p className="mt-3 font-mono text-[11px] text-amber-700 dark:text-amber-400">
            DEMO_DATA sandbox · Synthetic listings &amp; phone numbers
          </p>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">{t('footerExplore')}</h4>
          <ul className="mt-3 space-y-2 text-slate-600 dark:text-slate-400">
            <li><button type="button" onClick={() => onNavigate({ page: 'properties' })} className="hover:text-blue-700">{t('navProperties')} (5,000+)</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'agencies' })} className="hover:text-blue-700">{t('navAgencies')} (10k+)</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'map' })} className="hover:text-blue-700 cursor-pointer">{t('navMap')}</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'founder' })} className="hover:text-blue-700 font-semibold text-blue-700 dark:text-sky-300 cursor-pointer">{t('navFounder')}</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'contact' })} className="hover:text-blue-700 cursor-pointer">{t('navContact')}</button></li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">{t('footerTopCities')}</h4>
          <ul className="mt-3 space-y-2 text-slate-600 dark:text-slate-400">
            {['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Peshawar'].map((city) => (
              <li key={city}>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'properties', city })}
                  className="hover:text-blue-700"
                >
                  {city}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">{t('footerAccount')}</h4>
          <ul className="mt-3 space-y-2 text-slate-600 dark:text-slate-400">
            <li><button type="button" onClick={() => onOpenAuth('login')} className="hover:text-blue-700">{t('signIn')}</button></li>
            <li><button type="button" onClick={() => onOpenAuth('register')} className="hover:text-blue-700">{t('createAccount')}</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'account' })} className="hover:text-blue-700">{t('navMyAccount')}</button></li>
            <li><button type="button" onClick={() => onNavigate({ page: 'console' })} className="hover:text-blue-700">{t('navOperationsConsole')}</button></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-blue-100 py-4 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        © {new Date().getFullYear()} EstateOS Pakistan · {t('footerFoundedBy')}{' '}
        <button
          type="button"
          onClick={() => onNavigate({ page: 'founder' })}
          className="font-semibold text-blue-700 hover:underline dark:text-sky-300 cursor-pointer"
        >
          Muhammad Rizwan
        </button>
      </div>
    </footer>
  );
}
