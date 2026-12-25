import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  GraduationCap,
  MapPin,
  Quote,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { DEFAULT_FOUNDER_PROFILE, type FounderProfileData } from '../data/founderDefault';
import { loadFounderProfile } from '../lib/firestoreService';

interface FounderIntroOverlayProps {
  onMoveToWebsite: () => void;
  onViewFullProfile: () => void;
}

export const FounderIntroOverlay: React.FC<FounderIntroOverlayProps> = ({
  onMoveToWebsite,
  onViewFullProfile,
}) => {
  const [visible, setVisible] = useState(false);
  const [profile, setProfile] = useState<FounderProfileData>(DEFAULT_FOUNDER_PROFILE);

  useEffect(() => {
    const t = window.setTimeout(() => setVisible(true), 30);
    let active = true;
    loadFounderProfile()
      .then((data) => {
        if (active && data) setProfile(data);
      })
      .catch(() => {
        // default fallback already shown
      });
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, []);

  const handleMove = () => {
    setVisible(false);
    window.setTimeout(() => onMoveToWebsite(), 260);
  };

  const handleFullProfile = () => {
    setVisible(false);
    window.setTimeout(() => onViewFullProfile(), 260);
  };

  return (
    <div
      className={`fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto bg-gradient-to-br from-[#071630] via-[#0f2b5b] to-[#12468a] px-4 py-8 transition-opacity duration-500 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Meet the Founder of EstateOS"
    >
      {/* Subtle ambient light rings */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 top-10 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl animate-pulse" />
        <div className="absolute -right-24 bottom-10 h-96 w-96 rounded-full bg-blue-300/15 blur-3xl animate-pulse" />
      </div>

      <div
        className={`relative z-10 w-full max-w-4xl overflow-hidden rounded-3xl border border-white/20 bg-white/10 shadow-2xl backdrop-blur-xl transition-all duration-700 ${
          visible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-8 scale-95 opacity-0'
        }`}
      >
        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Portrait side */}
          <div className="relative flex items-center justify-center bg-gradient-to-b from-blue-950/60 to-blue-900/40 p-8 md:col-span-5">
            <div className="relative">
              <div className="absolute -inset-2 rounded-[28px] bg-gradient-to-tr from-sky-300/50 via-white/30 to-blue-400/50 blur-md opacity-80" />
              <div className="relative h-64 w-56 overflow-hidden rounded-3xl border-2 border-white/40 bg-slate-900 shadow-2xl sm:h-72 sm:w-64">
                <img
                  src={profile.photoUrl}
                  alt={profile.name}
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-emerald-300/40 bg-emerald-600 px-3.5 py-1 text-[11px] font-bold text-white shadow-lg flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Verified Platform Owner</span>
              </div>
            </div>
          </div>

          {/* Info side */}
          <div className="flex flex-col justify-center p-7 text-white sm:p-10 md:col-span-7">
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-sky-300/30 bg-sky-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-sky-200">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Meet the Owner &amp; Architect</span>
            </div>

            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {profile.name}
            </h2>

            <p className="mt-1.5 text-sm font-semibold text-sky-200 sm:text-base">
              {profile.role}
            </p>

            <p className="mt-4 text-sm leading-relaxed text-blue-100/95">
              {profile.tagline}
            </p>

            <div className="mt-5 rounded-2xl border border-white/15 bg-white/10 p-4 text-xs italic leading-relaxed text-sky-50">
              <Quote className="mb-1 h-4 w-4 text-sky-300" />
              “{profile.quote}”
            </div>

            <div className="mt-5 flex flex-wrap gap-3 text-xs text-blue-100">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5">
                <MapPin className="h-3.5 w-3.5 text-sky-300" />
                {profile.location}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-sky-300" />
                IT · QUEST
              </span>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleMove}
                className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-extrabold text-blue-950 shadow-lg transition hover:bg-sky-50 hover:scale-[1.02] cursor-pointer"
              >
                <span>Move to Website</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleFullProfile}
                className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/20 cursor-pointer"
              >
                <UserRound className="h-4 w-4" />
                <span>Read Full Story</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
