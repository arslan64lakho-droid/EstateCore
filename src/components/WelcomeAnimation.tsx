import React, { useEffect, useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, ShieldCheck } from 'lucide-react';

interface WelcomeAnimationProps {
  fullName: string;
  roleLabel: string;
  onComplete: () => void;
}

export const WelcomeAnimation: React.FC<WelcomeAnimationProps> = ({
  fullName,
  roleLabel,
  onComplete,
}) => {
  const [stage, setStage] = useState<'enter' | 'show' | 'exit'>('enter');

  useEffect(() => {
    const t1 = window.setTimeout(() => setStage('show'), 40);
    const t2 = window.setTimeout(() => setStage('exit'), 2250);
    const t3 = window.setTimeout(() => onComplete(), 2750);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [onComplete]);

  const handleSkip = () => {
    setStage('exit');
    window.setTimeout(() => onComplete(), 200);
  };

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-sky-700 px-6 transition-opacity duration-500 ${
        stage === 'exit' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
    >
      {/* Animated glowing rings */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className={`absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15 transition-all duration-1000 ${
            stage === 'show' ? 'scale-110 opacity-100' : 'scale-50 opacity-0'
          }`}
        />
        <div
          className={`absolute left-1/2 top-1/2 h-[620px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-sky-300/15 transition-all delay-150 duration-1000 ${
            stage === 'show' ? 'scale-105 opacity-100' : 'scale-75 opacity-0'
          }`}
        />
        <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-sky-400/20 blur-3xl animate-pulse" />
        <div className="absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-blue-400/20 blur-3xl animate-pulse" />
      </div>

      {/* Center Welcome Card */}
      <div
        className={`relative z-10 flex w-full max-w-md flex-col items-center rounded-3xl border border-white/20 bg-white/10 p-8 text-center shadow-2xl backdrop-blur-xl transition-all duration-700 ${
          stage === 'show' ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-6 scale-95 opacity-0'
        }`}
      >
        <div className="relative mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-white to-sky-100 text-blue-700 shadow-lg ring-4 ring-white/25">
          <Building2 className="h-10 w-10" />
          <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md ring-2 ring-blue-900">
            <CheckCircle2 className="h-4 w-4" />
          </span>
        </div>

        <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.24em] text-sky-200">
          Verified Access Granted
        </p>

        <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          Welcome to EstateOS
        </h1>

        <p className="mt-3 text-base font-medium text-blue-100">
          Hello, <span className="font-bold text-white">{fullName}</span>
        </p>

        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-xs font-semibold text-white">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
          <span>{roleLabel}</span>
        </div>

        {/* Smooth loading progress bar */}
        <div className="mt-7 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-300 via-white to-emerald-300 transition-all ease-out"
            style={{
              width: stage === 'enter' ? '0%' : '100%',
              transitionDuration: '2200ms',
            }}
          />
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-2 text-xs font-bold text-blue-900 shadow-md transition hover:bg-sky-50"
        >
          <span>Enter Workspace</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
