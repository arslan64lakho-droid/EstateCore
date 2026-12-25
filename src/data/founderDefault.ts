export const FOUNDER_DEFAULT_PHOTO =
  '/assets/aistudio/WhatsApp_Image_2026-12-20_at_12.27.39_AM_0c517b2a.jpeg';

export interface FounderProfileData {
  name: string;
  role: string;
  tagline: string;
  badges: string[];
  story: string;
  location: string;
  university: string;
  visionTitle: string;
  visionText: string;
  missionTitle: string;
  missionText: string;
  quote: string;
  githubUrl: string;
  contactEmail: string;
  techStack: string[];
  photoUrl: string;
  updatedAt?: unknown;
}

export const DEFAULT_FOUNDER_PROFILE: FounderProfileData = {
  name: 'Muhammad Rizwan',
  role: 'Founder, Chief Architect & Sole Developer — EstateOS (EstateCore)',
  tagline:
    'Every line of code, every security layer, and every workflow behind EstateOS was designed, engineered, and built by me — transforming how real estate agencies, owners, and buyers operate under one secure digital roof.',
  badges: [
    'Founder & Owner',
    'Chief System Architect',
    'Sole Full-Stack Developer',
    'UI/UX & HCI Designer',
  ],
  story:
    'I am Muhammad Rizwan, an Information Technology student at Quaid-e-Awam University of Engineering, Science & Technology (QUEST), based in Nawabshah, Sindh, Pakistan. I founded, architected, and built EstateOS (EstateCore) from the ground up — handling every layer end to end including product design, UI/UX flows, frontend architecture, backend APIs, authentication-first security, multi-role access control (RBAC), Google Maps integration, real-time Firestore workflows, and cloud deployment.\n\nMy goal was to replace fragmented spreadsheets, unverified listings, and disconnected chats with one trustworthy digital operating system where Super Admins, real estate agencies, landlords, tenants, and buyers can collaborate transparently and securely.',
  location: 'Nawabshah, Sindh, Pakistan',
  university:
    'Quaid-e-Awam University of Engineering, Science & Technology (QUEST)',
  visionTitle: 'Centralized & Transparent Real Estate',
  visionText:
    'To establish a single trusted digital foundation for Pakistan’s real estate ecosystem — connecting verified agencies, property owners, and buyers with complete transparency, real location intelligence, and zero guesswork.',
  missionTitle: 'Auth-First Security & Seamless Experience',
  missionText:
    'To engineer fast, intuitive, and strictly protected software where every listing, booking, chat message, and SOLD ownership record is guarded by role-based access control and verifiable audit trails.',
  quote:
    'Great real estate software isn’t just about showing properties on a screen — it’s about building trust, protecting every transaction, and giving agencies and buyers one clear, secure place to work together.',
  githubUrl: 'https://github.com/arslan64lakho-droid',
  contactEmail: 'brahu008@gmail.com',
  techStack: [
    'HTML5',
    'CSS3',
    'JavaScript',
    'Python',
    'VS Code',
    'GitHub',
    'Google Antigravity',
    'Vercel',
    'Render',
    'Hugging Face Spaces',
    'Google Maps API',
  ],
  photoUrl: FOUNDER_DEFAULT_PHOTO,
};
