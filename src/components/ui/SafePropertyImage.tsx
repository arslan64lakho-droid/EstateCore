import { useState } from 'react';
import { Building2, Factory, Home, LandPlot, Maximize2, Store, X } from 'lucide-react';
import type { PropertyCategory } from '../../types';

interface SafePropertyImageProps {
  src: string;
  alt: string;
  category?: PropertyCategory | string;
  aspectClass?: string;
  className?: string;
  enableLightbox?: boolean;
  caption?: string;
}

function CategoryGlyph({ category }: { category?: string }) {
  const cls = 'w-10 h-10 text-blue-600/80 dark:text-blue-400/80';
  switch (category) {
    case 'HOUSE':
      return <Home className={cls} strokeWidth={1.5} />;
    case 'WAREHOUSE':
      return <Factory className={cls} strokeWidth={1.5} />;
    case 'RETAIL':
    case 'SHOWROOM':
      return <Store className={cls} strokeWidth={1.5} />;
    case 'PLOT':
      return <LandPlot className={cls} strokeWidth={1.5} />;
    default:
      return <Building2 className={cls} strokeWidth={1.5} />;
  }
}

export function SafePropertyImage({
  src,
  alt,
  category = 'APARTMENT',
  aspectClass = 'aspect-[4/3]',
  className = '',
  enableLightbox = false,
  caption,
}: SafePropertyImageProps) {
  const [failed, setFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const safeSrc = src && /^(?:\/|\.\/|https:\/\/)/.test(src) ? src : '';

  return (
    <>
      <div
        className={`relative overflow-hidden bg-slate-100 dark:bg-slate-800/80 ${aspectClass} ${className} ${
          enableLightbox && !failed && safeSrc ? 'group cursor-zoom-in' : ''
        }`}
        onClick={() => {
          if (enableLightbox && !failed && safeSrc) setLightboxOpen(true);
        }}
        role={enableLightbox && !failed && safeSrc ? 'button' : undefined}
        tabIndex={enableLightbox && !failed && safeSrc ? 0 : undefined}
        onKeyDown={(e) => {
          if (enableLightbox && !failed && safeSrc && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setLightboxOpen(true);
          }
        }}
        aria-label={enableLightbox ? `Preview ${alt}` : undefined}
      >
        {!failed && safeSrc ? (
          <>
            <img
              src={safeSrc}
              alt={alt}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
            {enableLightbox && (
              <span
                className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-slate-950/75 px-2 py-1 text-xs font-medium text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                aria-hidden="true"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Inspect
              </span>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center w-full h-full p-6 text-center bg-gradient-to-br from-slate-100 via-blue-50/40 to-slate-200 dark:from-slate-900 dark:via-blue-950/30 dark:to-slate-800">
            <CategoryGlyph category={category} />
            <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200 line-clamp-2 max-w-[220px]">
              {alt}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Architectural preview unavailable
            </p>
          </div>
        )}
      </div>

      {lightboxOpen && !failed && safeSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={alt}
        >
          <div
            className="relative max-w-5xl w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close image preview"
              className="absolute top-3 right-3 z-10 inline-flex items-center justify-center w-10 h-10 rounded-lg bg-slate-950/80 text-white hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-blue-500"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={safeSrc}
              alt={alt}
              referrerPolicy="no-referrer"
              className="w-full max-h-[80vh] object-contain bg-slate-950"
            />
            <div className="flex items-center justify-between gap-4 px-5 py-3 text-sm text-slate-200 border-t border-slate-800">
              <span className="truncate font-medium">{caption || alt}</span>
              <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                {category} · Verified Local Asset
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
