import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Images,
  Sparkles,
} from 'lucide-react';

interface LinkedInKitPageProps {
  onBack: () => void;
}

const SLIDES = [
  {
    order: 1,
    file: '01-estateos-cover.jpg',
    title: 'EstateOS Hero Cover Banner',
    desc: 'Main cover slide for the LinkedIn post — grabs attention first.',
  },
  {
    order: 2,
    file: '02-a-to-z-features.jpg',
    title: 'A-to-Z Core Features Summary',
    desc: 'All 6 core EstateOS capabilities in one clean executive slide.',
  },
  {
    order: 3,
    file: '03-auth-rbac-flow.jpg',
    title: 'Auth-First Security & 7-Role RBAC Flow',
    desc: 'Shows login gate, Welcome animation, Founder showcase & 7 isolated roles.',
  },
  {
    order: 4,
    file: '04-architecture-codebase.jpg',
    title: 'Real Architecture & Codebase Structure',
    desc: 'Real files (server.ts, firestore.rules, 17 pages, 16 components & tests).',
  },
  {
    order: 5,
    file: '05-ui-login-welcome.jpg',
    title: 'UI Preview: Login Gate & Welcome Screen',
    desc: 'Google Sign-In, 195+ country codes & animated Welcome greeting.',
  },
  {
    order: 6,
    file: '06-ui-super-admin-studio.jpg',
    title: 'UI Preview: Super Admin Studio & SOLD Lock',
    desc: 'Dedicated admin workspace, agency approvals, map pin & SOLD lock.',
  },
  {
    order: 7,
    file: '07-ui-agency-portal-chat.jpg',
    title: 'UI Preview: Agency Portal & Live Chat',
    desc: 'Real-time communication between buyer, agency, and Super Admin.',
  },
  {
    order: 8,
    file: '08-founder-muhammad-rizwan.jpg',
    title: 'Founder Spotlight — Muhammad Rizwan',
    desc: 'Closing personal branding card with portrait, role & QUEST location.',
  },
];

const LINKEDIN_CAPTION = `Excited to share my latest full-stack project: EstateOS (EstateCore) — a Multi-Tenant Real Estate Operating System built from scratch!

Every line of code, every security layer, and every workflow behind EstateOS was designed, engineered, and deployed end to end by me — transforming how real estate agencies, property owners, and buyers operate under one secure digital roof.

What I built in EstateOS (A to Z):
- Strict Auth-First Gate with real Firebase Google Sign-In & Email authentication
- Welcome Animation + Founder Showcase flow right after login
- 7 Isolated Roles (RBAC): Super Admin, Agency Owner, Property Manager, Landlord, Tenant, Maintenance Staff & Buyer/Customer
- Agency Onboarding & Live Chat Portal (Super Admin reviews requests & approves with 1 click)
- Dedicated Buyer Ownership Vault with acquisition attribution & audit history
- Super Admin Control Studio: Google Maps location picker, customer signup inbox, booking coordination & locked "SOLD" status control
- 195+ international country dial codes with flag search across signup & booking forms
- Editable Founder / About page with live profile & portrait upload (Super Admin only)

Tech Stack & Architecture:
React · TypeScript · Vite · Tailwind CSS · Express.js · Firebase Auth & Firestore · Hardened Firestore Security Rules · Google Maps API · Vercel

All 11/11 tenant isolation & security integrity tests passing.

Live Demo: https://estate-core.vercel.app
Founder Profile: https://estate-core.vercel.app/#/founder
Source Code / GitHub: https://github.com/arslan64lakho-droid

Built with passion from Nawabshah, Sindh, Pakistan (IT Student at QUEST).
Would love your feedback and suggestions in the comments!

#FullStackDevelopment #RealEstateTech #PropTech #React #TypeScript #Firebase #WebSecurity #CloudComputing #SoftwareEngineering #PakistanTech #QUEST #PortfolioProject #EstateOS`;

export const LinkedInKitPage: React.FC<LinkedInKitPageProps> = ({ onBack }) => {
  const [copied, setCopied] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(LINKEDIN_CAPTION);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleDownloadAll = () => {
    setDownloadingAll(true);
    SLIDES.forEach((slide, idx) => {
      window.setTimeout(() => {
        const a = document.createElement('a');
        a.href = `/linkedin-kit/${slide.file}`;
        a.download = slide.file;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (idx === SLIDES.length - 1) setDownloadingAll(false);
      }, idx * 350);
    });
  };

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-slate-900 dark:bg-[#0B1220] dark:text-slate-100">
      <div className="border-b border-blue-100 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B1220]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          <button
            type="button"
            disabled={downloadingAll}
            onClick={handleDownloadAll}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-800 cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{downloadingAll ? 'Downloading 8 Slides…' : 'Download All 8 Images'}</span>
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-5 py-8 space-y-8">
        <div className="rounded-3xl bg-gradient-to-r from-[#0f2b5b] to-blue-700 p-7 text-white shadow-lg">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-200">
            <Sparkles className="h-3.5 w-3.5" />
            <span>LinkedIn Launch &amp; Showcase Kit</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold sm:text-3xl">
            EstateOS — Ready-to-Upload Images &amp; Caption
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs text-blue-100 sm:text-sm">
            Neeche diye gaye 8 high-resolution slides isi order (1 → 8) mein download kar ke
            apni LinkedIn post mein upload karein.
          </p>
        </div>

        {/* 8 Downloadable Image Cards */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {SLIDES.map((slide) => (
            <div
              key={slide.file}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="relative bg-slate-100">
                <img
                  src={`/linkedin-kit/${slide.file}`}
                  alt={slide.title}
                  className="aspect-video w-full object-cover"
                />
                <span className="absolute left-3 top-3 rounded-lg bg-[#0f2b5b]/90 px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
                  Slide {slide.order}
                </span>
              </div>
              <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    <Images className="h-4 w-4 text-blue-700 shrink-0" />
                    <span className="truncate">{slide.title}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{slide.desc}</p>
                </div>
                <a
                  href={`/linkedin-kit/${slide.file}`}
                  download={slide.file}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Save</span>
                </a>
              </div>
            </div>
          ))}
        </div>

        {/* Copyable LinkedIn Caption */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Ready-to-Copy LinkedIn Caption
              </h2>
              <p className="text-xs text-slate-500">
                Click Copy Caption and paste directly into your LinkedIn post.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer ${
                copied ? 'bg-emerald-600' : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Caption'}</span>
            </button>
          </div>
          <pre className="whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-6 text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            {LINKEDIN_CAPTION}
          </pre>

          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <a
              href="https://estate-core.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-semibold text-blue-800"
            >
              Live Demo <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://estate-core.vercel.app/#/founder"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-semibold text-blue-800"
            >
              Founder Page <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://github.com/arslan64lakho-droid"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-semibold text-blue-800"
            >
              GitHub Profile <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
