import { useState } from 'react';
import { ESTATE_IMAGES } from '../lib/images';

interface OwnerProfileCardProps {
  compact?: boolean;
}

export function OwnerProfileCard({ compact = false }: OwnerProfileCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-4">
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
          {!imgFailed ? (
            <img
              src={ESTATE_IMAGES.ownerAvatar}
              alt="Muhammad Rizwan, Founder and Platform Architect"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-blue-700 text-base font-semibold text-white">
              MR
            </div>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Founder &amp; Platform Architect
          </p>
          <h3 className="truncate font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Muhammad Rizwan
          </h3>
          {!compact && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Multi-Tenant Systems · Pakistan PropTech
            </p>
          )}
        </div>
      </div>

      {!compact && (
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>Slot: /assets/owner-muhammad-rizwan.jpg</span>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">7 Regions</span>
        </div>
      )}
    </div>
  );
}
