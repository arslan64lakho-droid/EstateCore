import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../context/LanguageContext';

export function PWAInstallButton() {
  const { canPromptInstall, isIOS, isInstalled, promptInstall } = usePWAInstall();
  const { t } = useLanguage();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled || (!canPromptInstall && !isIOS)) {
    return null;
  }

  const handleClick = async () => {
    if (canPromptInstall) {
      await promptInstall();
    } else if (isIOS) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={t('installApp')}
        aria-label={t('installApp')}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 transition-colors cursor-pointer shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300 dark:hover:bg-slate-700"
      >
        <Download className="h-3.5 w-3.5" />
        <span className="hidden lg:inline">{t('installApp')}</span>
      </button>

      {showIosGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-blue-100 bg-white p-6 shadow-xl eos-scale-in dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img src="/apple-touch-icon.png" alt="EstateOS" className="h-10 w-10 rounded-xl border border-blue-100" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('installIosTitle')}</h3>
                  <p className="text-[11px] text-slate-500">EstateOS · iPhone &amp; iPad</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
              <li className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-800">1</span>
                <span>
                  {t('installIosStep1')} <Share className="inline h-3.5 w-3.5 text-blue-700" />
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-800">2</span>
                <span>{t('installIosStep2')}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-800">3</span>
                <span>{t('installIosStep3')}</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-5 w-full rounded-xl bg-blue-700 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              {t('gotIt')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
