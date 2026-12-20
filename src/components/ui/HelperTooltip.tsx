import type { ReactNode } from 'react';

interface HelperTooltipProps {
  text: string;
  children: ReactNode;
  position?: 'top' | 'bottom';
}

export function HelperTooltip({ text, children, position = 'top' }: HelperTooltipProps) {
  const posClass =
    position === 'top' ? 'bottom-full mb-2 left-1/2 -translate-x-1/2' : 'top-full mt-2 left-1/2 -translate-x-1/2';

  return (
    <span className="relative inline-flex group/tip">
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute z-30 w-max max-w-[220px] rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-normal leading-snug text-slate-100 opacity-0 shadow-md transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 dark:bg-slate-100 dark:text-slate-900 ${posClass}`}
      >
        {text}
      </span>
    </span>
  );
}
