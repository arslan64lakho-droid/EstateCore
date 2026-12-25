import { useEffect, useRef, useState, type ReactNode } from 'react';
import { prefersReducedMotion } from '../../lib/estate3dModels';

/**
 * Thin top scroll progress hairline showing smooth depth progress through the page.
 */
export function ScrollProgressBar3D() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const scrollable = Math.max(doc.scrollHeight - window.innerHeight, 1);
      const progress = Math.min(Math.max(window.scrollY / scrollable, 0), 1);
      bar.style.transform = `scaleX(${progress.toFixed(4)})`;
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2.5px] bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-blue-600 via-sky-400 to-blue-500 will-change-transform"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}

interface ScrollReveal3DProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
  variant?: 'tilt' | 'rise' | 'zoom';
}

/**
 * Smooth IntersectionObserver-powered 3D scroll reveal using pure transform + opacity.
 */
export function ScrollReveal3D({
  children,
  className = '',
  delayMs = 0,
  variant = 'tilt',
}: ScrollReveal3DProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => prefersReducedMotion());

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  const hiddenClass =
    variant === 'zoom'
      ? 'eos-3d-hidden-zoom'
      : variant === 'rise'
        ? 'eos-3d-hidden-rise'
        : 'eos-3d-hidden-tilt';

  return (
    <div
      ref={ref}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`eos-3d-reveal ${visible ? 'eos-3d-visible' : hiddenClass} ${className}`}
    >
      {children}
    </div>
  );
}

interface TiltCard3DProps {
  children: ReactNode;
  className?: string;
  maxTiltDeg?: number;
}

/**
 * GPU-composited pointer-reactive 3D perspective card tilt with subtle sheen highlight.
 * Automatically disabled on touch devices and reduced-motion setups.
 */
export function TiltCard3D({ children, className = '', maxTiltDeg = 5 }: TiltCard3DProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);
  const enabledRef = useRef(false);

  useEffect(() => {
    const canHover =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    enabledRef.current = canHover && !prefersReducedMotion();
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enabledRef.current || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const py = (e.clientY - rect.top) / Math.max(rect.height, 1);
    const rotY = (px - 0.5) * 2 * maxTiltDeg;
    const rotX = (0.5 - py) * 2 * maxTiltDeg;
    cardRef.current.style.transition = 'transform 90ms ease-out';
    cardRef.current.style.transform = `perspective(1050px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translate3d(0, -3px, 10px)`;
    if (glareRef.current) {
      glareRef.current.style.opacity = '1';
      glareRef.current.style.background = `radial-gradient(circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.18), transparent 60%)`;
    }
  };

  const handlePointerLeave = () => {
    if (!cardRef.current) return;
    cardRef.current.style.transition = 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)';
    cardRef.current.style.transform = 'perspective(1050px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
    if (glareRef.current) {
      glareRef.current.style.opacity = '0';
    }
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative will-change-transform [transform-style:preserve-3d] ${className}`}
    >
      {children}
      <div
        ref={glareRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-200"
      />
    </div>
  );
}
