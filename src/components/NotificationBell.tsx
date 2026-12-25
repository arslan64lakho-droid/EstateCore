import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  CheckCheck,
  CheckCircle2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  formatTimestamp,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
  type CloudNotification,
} from '../lib/firestoreService';

interface NotificationBellProps {
  onNavigateHash: (hash: string) => void;
}

export function NotificationBell({ onNavigateHash }: NotificationBellProps) {
  const { firebaseUid, isSuperAdmin } = useAuth();
  const { t, isRtl } = useLanguage();
  const [items, setItems] = useState<CloudNotification[]>([]);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!firebaseUid) {
      setItems([]);
      return;
    }
    const unsub = subscribeNotifications(firebaseUid, isSuperAdmin, setItems);
    return () => unsub();
  }, [firebaseUid, isSuperAdmin]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (!firebaseUid) return null;

  const unreadCount = items.filter((n) => !n.read).length;

  const renderIcon = (type: CloudNotification['type']) => {
    switch (type) {
      case 'SOLD':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />;
      case 'AGENCY_APPROVED':
        return <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />;
      case 'AGENCY_REJECTED':
        return <XCircle className="h-4 w-4 text-red-600 shrink-0" />;
      case 'AGENCY_REQUEST':
        return <Building2 className="h-4 w-4 text-blue-700 shrink-0" />;
      default:
        return <Bell className="h-4 w-4 text-blue-700 shrink-0" />;
    }
  };

  const handleSelect = async (n: CloudNotification) => {
    if (!n.read) {
      await markNotificationRead(n.id);
    }
    setOpen(false);
    if (n.linkHash) {
      onNavigateHash(n.linkHash);
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('notifications')}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white shadow-sm">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`absolute ${isRtl ? 'left-0' : 'right-0'} mt-2 w-80 sm:w-96 rounded-2xl border border-blue-100 bg-white shadow-xl z-50 overflow-hidden eos-scale-in dark:border-slate-700 dark:bg-slate-900`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/70">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              {t('notifications')} {unreadCount > 0 ? `(${unreadCount})` : ''}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllNotificationsRead(items)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer dark:text-blue-400"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t('markAllRead')}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('noNotifications')}
              </div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleSelect(n)}
                  className={`w-full flex items-start gap-3 px-4 py-3 text-left transition hover:bg-blue-50/60 cursor-pointer dark:hover:bg-slate-800 ${
                    n.read ? 'bg-white dark:bg-slate-900' : 'bg-blue-50/50 dark:bg-blue-950/30'
                  }`}
                >
                  <div className="mt-0.5">{renderIcon(n.type)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {n.title}
                      </span>
                      {!n.read && <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0" />}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {n.body}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {formatTimestamp(n.createdAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
