import React from 'react';
import { Building2, CheckSquare, ShieldCheck, Users } from 'lucide-react';
import { useLanguage, type TranslationKey } from '../context/LanguageContext';

interface AdminSubNavProps {
  active: 'studio' | 'customers' | 'applications' | 'bookings';
  onNavigate: (hash: string) => void;
}

const ITEMS: Array<{
  key: AdminSubNavProps['active'];
  labelKey: TranslationKey;
  descKey: TranslationKey;
  hash: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    key: 'studio',
    labelKey: 'adminControlStudio',
    descKey: 'adminControlStudioDesc',
    hash: '#/admin/studio',
    icon: ShieldCheck,
  },
  {
    key: 'customers',
    labelKey: 'adminCustomerSignups',
    descKey: 'adminCustomerSignupsDesc',
    hash: '#/admin/customers',
    icon: Users,
  },
  {
    key: 'applications',
    labelKey: 'adminAgencyRequests',
    descKey: 'adminAgencyRequestsDesc',
    hash: '#/admin/applications',
    icon: Building2,
  },
  {
    key: 'bookings',
    labelKey: 'adminBookingsSold',
    descKey: 'adminBookingsSoldDesc',
    hash: '#/admin/bookings',
    icon: CheckSquare,
  },
];

export const AdminSubNav: React.FC<AdminSubNavProps> = ({ active, onNavigate }) => {
  const { t } = useLanguage();

  return (
    <div className="mb-6 rounded-2xl border border-blue-100 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.key === active;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onNavigate(item.hash)}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start transition cursor-pointer ${
                isActive
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'bg-slate-50/70 text-slate-700 hover:bg-blue-50 hover:text-blue-800 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  isActive ? 'bg-white/20 text-white' : 'bg-white text-blue-700 border border-blue-100 dark:bg-slate-900 dark:border-slate-700'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold sm:text-sm">{t(item.labelKey)}</div>
                <div
                  className={`truncate text-[11px] ${
                    isActive ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t(item.descKey)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
