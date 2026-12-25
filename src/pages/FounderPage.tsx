import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Code2,
  Compass,
  Edit3,
  ExternalLink,
  Eye,
  Github,
  Globe2,
  GraduationCap,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Quote,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_FOUNDER_PROFILE,
  FOUNDER_DEFAULT_PHOTO,
  type FounderProfileData,
} from '../data/founderDefault';
import { loadFounderProfile, saveFounderProfile } from '../lib/firestoreService';

interface FounderPageProps {
  onBack: () => void;
  onContact?: () => void;
  isAuthenticated: boolean;
}

const RESPONSIBILITIES = [
  {
    icon: ShieldCheck,
    title: 'System Architecture & Security',
    text: 'Designed the authentication-first access gate, strict multi-role RBAC boundaries, session governance, audit trails, and Firestore security rules protecting every buyer, agency, and admin record.',
  },
  {
    icon: Code2,
    title: 'Full-Stack Engineering',
    text: 'Engineered the complete frontend and backend workflows end to end — REST APIs, real-time Firestore chat threads, agency onboarding approvals, booking pipelines, and immutable SOLD locking.',
  },
  {
    icon: Layers,
    title: 'UI/UX & HCI Design',
    text: 'Crafted a clean, responsive Blue & White design system with dark-mode support, mobile-first layouts, smooth welcome animations, and effortless navigation across all user dashboards.',
  },
  {
    icon: Compass,
    title: 'Cloud & Maps Integration',
    text: 'Integrated Google Maps location picking, 3D satellite exploration, Firebase Google Authentication, persistent cloud storage, and zero-downtime deployment across modern cloud platforms.',
  },
];

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format. Please choose JPG, PNG, or WebP.'));
      img.onload = () => {
        const maxSide = 720;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser could not process the image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        if (compressed.length > 420_000) {
          resolve(canvas.toDataURL('image/jpeg', 0.65));
        } else {
          resolve(compressed);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const FounderPage: React.FC<FounderPageProps> = ({
  onBack,
  onContact,
  isAuthenticated,
}) => {
  const { isSuperAdmin } = useAuth();
  const [profile, setProfile] = useState<FounderProfileData>(DEFAULT_FOUNDER_PROFILE);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<FounderProfileData>(DEFAULT_FOUNDER_PROFILE);
  const [techText, setTechText] = useState(DEFAULT_FOUNDER_PROFILE.techStack.join(', '));
  const [badgesText, setBadgesText] = useState(DEFAULT_FOUNDER_PROFILE.badges.join(', '));
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadFounderProfile()
      .then((data) => {
        if (active && data) {
          setProfile(data);
        }
      })
      .catch(() => {
        // default fallback
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openEditor = () => {
    setDraft(profile);
    setTechText(profile.techStack.join(', '));
    setBadgesText(profile.badges.join(', '));
    setNotice(null);
    setEditing(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice({ kind: 'err', text: 'Please select a valid image file (JPG, PNG, or WebP).' });
      return;
    }
    setPhotoBusy(true);
    setNotice(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setDraft((prev) => ({ ...prev, photoUrl: dataUrl }));
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to process photo.',
      });
    } finally {
      setPhotoBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    const cleaned: FounderProfileData = {
      ...draft,
      name: draft.name.trim() || DEFAULT_FOUNDER_PROFILE.name,
      role: draft.role.trim() || DEFAULT_FOUNDER_PROFILE.role,
      tagline: draft.tagline.trim() || DEFAULT_FOUNDER_PROFILE.tagline,
      story: draft.story.trim() || DEFAULT_FOUNDER_PROFILE.story,
      location: draft.location.trim() || DEFAULT_FOUNDER_PROFILE.location,
      university: draft.university.trim(),
      visionTitle: draft.visionTitle.trim(),
      visionText: draft.visionText.trim(),
      missionTitle: draft.missionTitle.trim(),
      missionText: draft.missionText.trim(),
      quote: draft.quote.trim(),
      githubUrl: draft.githubUrl.trim(),
      contactEmail: draft.contactEmail.trim(),
      badges: badgesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10),
      techStack: techText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 30),
    };
    try {
      const saved = await saveFounderProfile(cleaned);
      setProfile(saved);
      setEditing(false);
      setNotice({ kind: 'ok', text: 'Founder profile and portrait updated successfully!' });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not save changes.',
      });
    } finally {
      setSaving(false);
    }
  };

  const storyParagraphs = profile.story
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-slate-900 dark:bg-[#0B1220] dark:text-slate-100">
      {/* Top Action Bar for public / authenticated viewing */}
      <div className="border-b border-blue-100 bg-white/90 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B1220]/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isAuthenticated ? 'Return to Dashboard' : 'Back to Sign In'}</span>
          </button>

          <div className="flex items-center gap-2">
            {loading && <Loader2 className="h-4 w-4 animate-spin text-blue-700" />}
            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => { window.location.hash = '#/linkedin-kit'; }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-800 transition hover:bg-blue-100 cursor-pointer"
                >
                  <span>LinkedIn Kit (8 Slides)</span>
                </button>
                <button
                  type="button"
                  onClick={openEditor}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-800 cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit My Profile &amp; Photo</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-5 py-10 space-y-10 sm:py-12">
        {notice && (
          <div
            className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
              notice.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-200'
            }`}
          >
            {notice.kind === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        {/* 1. HERO SECTION */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#081a38] via-[#0f2b5b] to-[#1552a3] p-7 text-white shadow-xl sm:p-10 lg:p-12">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-sky-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-blue-300/15 blur-3xl" />

          <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Portrait Frame */}
            <div className="flex justify-center lg:col-span-4">
              <div className="relative">
                <div className="absolute -inset-2.5 rounded-[30px] bg-gradient-to-tr from-sky-300/50 via-white/30 to-blue-400/50 blur-lg opacity-80" />
                <div className="relative h-72 w-64 overflow-hidden rounded-3xl border-2 border-white/40 bg-slate-900 shadow-2xl sm:h-80 sm:w-72">
                  <img
                    src={profile.photoUrl}
                    alt={`${profile.name} — Founder of EstateOS`}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300/40 bg-emerald-600 px-3.5 py-1 text-[11px] font-bold text-white shadow-md">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Owner &amp; Super Admin</span>
                </div>
              </div>
            </div>

            {/* Founder Identity */}
            <div className="lg:col-span-8 text-center lg:text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-sky-200">
                <Sparkles className="h-3.5 w-3.5" />
                <span>EstateOS · Founder &amp; Lead Developer</span>
              </div>

              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                {profile.name}
              </h1>

              <p className="mt-2.5 text-sm font-semibold text-sky-200 sm:text-lg">
                {profile.role}
              </p>

              <p className="mt-5 max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base lg:mx-0 mx-auto">
                {profile.tagline}
              </p>

              {/* Role Badges */}
              <div className="mt-6 flex flex-wrap justify-center gap-2 lg:justify-start">
                {profile.badges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm"
                  >
                    {badge}
                  </span>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-blue-100 lg:justify-start">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-sky-300" />
                  {profile.location}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="h-4 w-4 text-sky-300" />
                  IT Student · QUEST Nawabshah
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. FULL INTRODUCTION / STORY */}
        <section className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-9">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              <Globe2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Founder Story &amp; Background
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Built from concept to cloud deployment in {profile.location}
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm leading-7 text-slate-700 dark:text-slate-300 sm:text-base">
            {storyParagraphs.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-xs text-blue-950 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
            <div className="inline-flex items-center gap-2 font-semibold">
              <GraduationCap className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <span>{profile.university}</span>
            </div>
          </div>
        </section>

        {/* 3. VISION & MISSION CARDS */}
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-blue-100 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-700 text-white shadow-sm">
              <Eye className="h-5 w-5" />
            </div>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-blue-700 dark:text-blue-400">
              Vision
            </p>
            <h3 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
              {profile.visionTitle}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {profile.visionText}
            </p>
          </div>

          <div className="rounded-3xl border border-emerald-100 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
              <Target className="h-5 w-5" />
            </div>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
              Mission
            </p>
            <h3 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
              {profile.missionTitle}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {profile.missionText}
            </p>
          </div>
        </section>

        {/* 4. OWNERSHIP & RESPONSIBILITIES GRID */}
        <section>
          <div className="mb-5">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
              Ownership &amp; Core Responsibilities
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Every discipline behind EstateOS designed and maintained directly by {profile.name}.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {RESPONSIBILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.text}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. TECH STACK */}
        <section className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-9">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Technology Stack &amp; Platforms
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Tools, languages, and cloud platforms powering EstateOS and modern full-stack delivery.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            {profile.techStack.map((tech) => (
              <span
                key={tech}
                className="inline-flex items-center rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-bold text-blue-900 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-200"
              >
                {tech}
              </span>
            ))}
          </div>
        </section>

        {/* 6. FOUNDER'S QUOTE */}
        <section className="relative overflow-hidden rounded-3xl border border-blue-200 bg-gradient-to-r from-blue-50 via-white to-sky-50 p-8 shadow-sm dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/60 sm:p-10">
          <Quote className="h-9 w-9 text-blue-600/40 dark:text-sky-400/40" />
          <blockquote className="mt-3 text-lg font-semibold leading-relaxed text-slate-900 dark:text-white sm:text-2xl">
            “{profile.quote}”
          </blockquote>
          <div className="mt-5 flex items-center gap-3">
            <img
              src={profile.photoUrl}
              alt={profile.name}
              className="h-11 w-11 rounded-full border border-blue-200 object-cover object-top"
            />
            <div>
              <div className="text-sm font-extrabold text-blue-900 dark:text-white">
                {profile.name}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Founder &amp; Sole Developer · EstateOS
              </div>
            </div>
          </div>
        </section>

        {/* 7. CONTACT / CTA BAR */}
        <section className="flex flex-col gap-5 rounded-3xl bg-[#0f2b5b] p-7 text-white shadow-lg sm:flex-row sm:items-center sm:justify-between sm:p-9">
          <div>
            <h2 className="text-xl font-extrabold sm:text-2xl">Connect with {profile.name}</h2>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-blue-100 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-sky-300" />
                {profile.location}
              </span>
              {profile.contactEmail && (
                <a
                  href={`mailto:${profile.contactEmail}`}
                  className="inline-flex items-center gap-1.5 hover:text-white underline-offset-2 hover:underline"
                >
                  <Mail className="h-4 w-4 text-sky-300" />
                  {profile.contactEmail}
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {profile.githubUrl && (
              <a
                href={profile.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
              >
                <Github className="h-4 w-4" />
                <span>GitHub</span>
                <ExternalLink className="h-3 w-3 opacity-80" />
              </a>
            )}
            {onContact && isAuthenticated && (
              <button
                type="button"
                onClick={onContact}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-extrabold text-blue-950 transition hover:bg-sky-300 cursor-pointer"
              >
                <Mail className="h-4 w-4" />
                <span>Contact Founder</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-blue-950 transition hover:bg-blue-50 cursor-pointer"
            >
              <span>{isAuthenticated ? 'Return to Dashboard' : 'Go to Sign In'}</span>
            </button>
          </div>
        </section>
      </div>

      {/* SUPER ADMIN EDIT PROFILE MODAL */}
      {editing && isSuperAdmin && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Founder Profile"
        >
          <form
            onSubmit={handleSave}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Edit Founder Profile
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Update your bio, portrait photo, vision, mission, and links live for every visitor.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Close editor"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-sm">
              {/* Portrait Uploader */}
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:flex-row dark:border-slate-700 dark:bg-slate-800/60">
                <img
                  src={draft.photoUrl}
                  alt="Portrait preview"
                  className="h-24 w-20 rounded-2xl border-2 border-white object-cover object-top shadow-md"
                />
                <div className="flex-1 text-center sm:text-left">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Founder Portrait Photo
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    Upload a JPG, PNG, or WebP photo — automatically optimized for fast loading.
                  </p>
                  <div className="mt-2.5 flex flex-wrap justify-center gap-2 sm:justify-start">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer disabled:opacity-60"
                    >
                      {photoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                      <span>{photoBusy ? 'Processing…' : 'Upload New Photo'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, photoUrl: FOUNDER_DEFAULT_PHOTO }))}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Default Photo</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Full Name
                  </label>
                  <input
                    required
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Location
                  </label>
                  <input
                    required
                    value={draft.location}
                    onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Role / Title
                </label>
                <input
                  required
                  value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Hero Tagline
                </label>
                <textarea
                  rows={2}
                  required
                  value={draft.tagline}
                  onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Full Story / About Yourself
                </label>
                <textarea
                  rows={5}
                  required
                  value={draft.story}
                  onChange={(e) => setDraft({ ...draft, story: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  University / Education
                </label>
                <input
                  value={draft.university}
                  onChange={(e) => setDraft({ ...draft, university: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Vision Statement
                  </label>
                  <textarea
                    rows={3}
                    value={draft.visionText}
                    onChange={(e) => setDraft({ ...draft, visionText: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Mission Statement
                  </label>
                  <textarea
                    rows={3}
                    value={draft.missionText}
                    onChange={(e) => setDraft({ ...draft, missionText: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Founder&apos;s Quote
                </label>
                <textarea
                  rows={2}
                  value={draft.quote}
                  onChange={(e) => setDraft({ ...draft, quote: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={draft.contactEmail}
                    onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    GitHub URL
                  </label>
                  <input
                    value={draft.githubUrl}
                    onChange={(e) => setDraft({ ...draft, githubUrl: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Role Badges (comma separated)
                </label>
                <input
                  value={badgesText}
                  onChange={(e) => setBadgesText(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Tech Stack (comma separated)
                </label>
                <input
                  value={techText}
                  onChange={(e) => setTechText(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || photoBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-800 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{saving ? 'Saving…' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
