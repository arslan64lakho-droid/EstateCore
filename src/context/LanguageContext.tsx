import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'en' | 'ur';

const STORAGE_KEY = 'estateos_lang_v1';

const DICTIONARY = {
  en: {
    // Navigation
    navHome: 'Home',
    navProperties: 'Properties',
    navAgencies: 'Agencies',
    navMap: '3D Map',
    navFounder: 'Founder / About',
    navContact: 'Contact',
    navBuyersVault: 'Buyers Vault',
    navAgencyPortal: 'Agency Portal',
    navJoinAgency: 'Join Agency',
    navJoinAsAgency: 'Join as Agency',
    navSuperAdmin: 'Super Admin',
    navSuperAdminStudio: 'Super Admin Studio',
    navCustomerSignups: 'Customer Signups',
    navAgencyRequests: 'Agency Requests',
    navBookingsSold: 'Bookings & SOLD',
    navConsole: 'Console',
    navMyAccount: 'My Account',
    navOperationsConsole: 'Operations Console',
    signIn: 'Sign In',
    createAccount: 'Create Account',
    // Auth Gate
    authHeroTitle: 'Sign in to access your verified property workspace.',
    authHeroSubtitle:
      'EstateOS uses strict authentication-first access across Buyer Ownership Vaults, Agency Operations, and the isolated Super Admin Control Studio.',
    authBadge1Title: 'Protected Role Boundaries',
    authBadge1Desc:
      'Buyers only view their own ownership records; agencies only see linked deals; Studio controls are locked to Super Admin.',
    authBadge2Title: 'Verified Ownership & Attribution',
    authBadge2Desc:
      'Every purchase and reservation tracks property pin coordinates, acquisition source, receipts, and an immutable audit trail.',
    authBadge3Title: 'Session-Guarded APIs',
    authBadge3Desc:
      'Direct URL visits and unauthenticated API calls are blocked until a valid session is established.',
    authWelcomeBack: 'Welcome back',
    authCreateBuyer: 'Create Buyer Account',
    authSigninDesc: 'Enter your credentials to unlock dashboards, listings, and ownership records.',
    authRegisterDesc: 'New accounts are automatically assigned the Buyer / Customer role.',
    continueWithGoogle: 'Continue with Google',
    verifyingGoogle: 'Verifying with Google…',
    orWithEmail: 'or with email',
    fullName: 'Full Name',
    phoneLabel: 'Phone Number (195+ Countries)',
    city: 'City',
    emailAddress: 'Email Address',
    password: 'Password',
    keepSignedIn: 'Keep me signed in on this device',
    signInSecurely: 'Sign In Securely',
    signingIn: 'Signing in…',
    creatingAccount: 'Creating account…',
    founderTaglineAuth: 'Meet the architect & sole developer of EstateOS →',
    // Admin SubNav
    adminControlStudio: 'Control Studio',
    adminControlStudioDesc: 'Properties, Maps & Roles',
    adminCustomerSignups: 'Customer Signups',
    adminCustomerSignupsDesc: 'All Registered Clients',
    adminAgencyRequests: 'Agency Requests',
    adminAgencyRequestsDesc: 'Chat & One-Click Approve',
    adminBookingsSold: 'Bookings & SOLD',
    adminBookingsSoldDesc: 'Orders, Chat & Lock SOLD',
    // Notifications
    notifications: 'Notifications',
    markAllRead: 'Mark all read',
    noNotifications: 'No alerts yet. Bookings, approvals, and SOLD updates appear here live.',
    // PDF & QR Verification
    downloadPdf: 'Download PDF Receipt',
    qrCertificate: 'QR Certificate',
    verifyOwnershipTitle: 'EstateOS Ownership Verification',
    verifyOwnershipSubtitle: 'Scan QR or share reference link to confirm authentic property status with zero private data exposed.',
    verifiedAuthentic: 'Verified Authentic Record',
    verifyNotFound: 'Verification Record Not Found',
    verifyNotFoundDesc: 'No public ownership certificate matches this reference code.',
    backToEstateOS: 'Back to EstateOS',
    // PWA
    installApp: 'Install App',
    installIosTitle: 'Install EstateOS App',
    installIosStep1: 'Tap the Share button in Safari',
    installIosStep2: 'Scroll down and tap "Add to Home Screen"',
    installIosStep3: 'Tap "Add" to launch EstateOS like a native app',
    gotIt: 'Got it',
    offlineBanner: 'You are offline — showing cached view',
    // Footer
    footerDesc:
      "Pakistan's multi-tenant real estate marketplace and property operations platform connecting buyers, tenants, landlords, and 10,250+ agencies.",
    footerExplore: 'Explore',
    footerTopCities: 'Top Cities',
    footerAccount: 'Account',
    footerFoundedBy: 'Founded & Built by',
  },
  ur: {
    // Navigation
    navHome: 'ہوم',
    navProperties: 'پراپرٹیز',
    navAgencies: 'ایجنسیز',
    navMap: 'تھری ڈی نقشہ',
    navFounder: 'بانی / تعارف',
    navContact: 'رابطہ',
    navBuyersVault: 'خریدار والٹ',
    navAgencyPortal: 'ایجنسی پورٹل',
    navJoinAgency: 'ایجنسی بنیں',
    navJoinAsAgency: 'ایجنسی جوائن کریں',
    navSuperAdmin: 'سپر ایڈمن',
    navSuperAdminStudio: 'سپر ایڈمن اسٹوڈیو',
    navCustomerSignups: 'کسٹمر سائن اپس',
    navAgencyRequests: 'ایجنسی درخواستیں',
    navBookingsSold: 'بکنگز اور فروخت شدہ',
    navConsole: 'کنسول',
    navMyAccount: 'میرا اکاؤنٹ',
    navOperationsConsole: 'آپریشنز کنسول',
    signIn: 'سائن ان',
    createAccount: 'اکاؤنٹ بنائیں',
    // Auth Gate
    authHeroTitle: 'اپنے تصدیق شدہ پراپرٹی ورک اسپیس تک رسائی کے لیے سائن ان کریں۔',
    authHeroSubtitle:
      'EstateOS میں خریدار ملکیت والٹ، ایجنسی پورٹل اور سپر ایڈمن اسٹوڈیو کے لیے سخت سیکیورٹی لاگ ان سسٹم موجود ہے۔',
    authBadge1Title: 'محفوظ رول سیکیورٹی',
    authBadge1Desc:
      'خریدار صرف اپنا ریکارڈ دیکھ سکتے ہیں، ایجنسیز صرف اپنے آرڈرز اور سپر ایڈمن پورا سسٹم کنٹرول کرتا ہے۔',
    authBadge2Title: 'تصدیق شدہ ملکیت اور کیو آر رسید',
    authBadge2Desc:
      'ہر خریداری اور بکنگ کے ساتھ گوگل میپس پن، سورس، پی ڈی ایف رسید اور محفوظ آڈٹ ریکارڈ منسلک ہوتا ہے۔',
    authBadge3Title: 'محفوظ سیشن اے پی آئی',
    authBadge3Desc:
      'بغیر لاگ ان کے ڈیش بورڈ اور ذاتی ریکارڈ تک براہِ راست رسائی مکمل طور پر بند ہے۔',
    authWelcomeBack: 'خوش آمدید',
    authCreateBuyer: 'خریدار اکاؤنٹ بنائیں',
    authSigninDesc: 'ڈیش بورڈز، پراپرٹیز اور ملکیت کا ریکارڈ دیکھنے کے لیے لاگ ان کریں۔',
    authRegisterDesc: 'نئے اکاؤنٹس کو خودکار طور پر خریدار / کسٹمر رول ملتا ہے۔',
    continueWithGoogle: 'گوگل کے ساتھ جاری رکھیں',
    verifyingGoogle: 'گوگل سے تصدیق ہو رہی ہے…',
    orWithEmail: 'یا ای میل کے ساتھ',
    fullName: 'پورا نام',
    phoneLabel: 'فون نمبر (+195 ممالک)',
    city: 'شہر',
    emailAddress: 'ای میل ایڈریس',
    password: 'پاس ورڈ',
    keepSignedIn: 'اس ڈیوائس پر مجھے لاگ ان رکھیں',
    signInSecurely: 'محفوظ طریقے سے سائن ان کریں',
    signingIn: 'سائن ان ہو رہا ہے…',
    creatingAccount: 'اکاؤنٹ بن رہا ہے…',
    founderTaglineAuth: 'EstateOS کے بانی اور ڈویلپر سے ملیں ←',
    // Admin SubNav
    adminControlStudio: 'کنٹرول اسٹوڈیو',
    adminControlStudioDesc: 'پراپرٹیز، نقشے اور رولز',
    adminCustomerSignups: 'کسٹمر سائن اپس',
    adminCustomerSignupsDesc: 'تمام رجسٹرڈ کلائنٹس',
    adminAgencyRequests: 'ایجنسی درخواستیں',
    adminAgencyRequestsDesc: 'چیٹ اور فوری منظوری',
    adminBookingsSold: 'بکنگز اور فروخت شدہ',
    adminBookingsSoldDesc: 'آرڈرز، چیٹ اور SOLD لاک',
    // Notifications
    notifications: 'اطلاعات',
    markAllRead: 'سب پڑھا ہوا نشان زد کریں',
    noNotifications: 'ابھی کوئی اطلاع نہیں ہے۔ نئی بکنگز، درخواستیں اور SOLD اپڈیٹس یہاں لائیو آئیں گی۔',
    // PDF & QR Verification
    downloadPdf: 'PDF رسید ڈاؤن لوڈ کریں',
    qrCertificate: 'کیو آر سرٹیفکیٹ',
    verifyOwnershipTitle: 'EstateOS ملکیت کی تصدیق',
    verifyOwnershipSubtitle: 'کیو آر اسکین کر کے پراپرٹی کی اصل حیثیت چیک کریں (بغیر ذاتی معلومات ظاہر کیے)۔',
    verifiedAuthentic: 'تصدیق شدہ اصل ریکارڈ',
    verifyNotFound: 'تصدیقی ریکارڈ نہیں ملا',
    verifyNotFoundDesc: 'اس ریفرنس کوڈ کے لیے کوئی ملکیت سرٹیفکیٹ موجود نہیں ہے۔',
    backToEstateOS: 'EstateOS پر واپس جائیں',
    // PWA
    installApp: 'ایپ انسٹال کریں',
    installIosTitle: 'EstateOS ایپ انسٹال کریں',
    installIosStep1: 'Safari میں Share بٹن دبائیں',
    installIosStep2: '"Add to Home Screen" منتخب کریں',
    installIosStep3: 'ایپ شامل کرنے کے لیے "Add" دبائیں',
    gotIt: 'سمجھ آ گیا',
    offlineBanner: 'آپ آف لائن ہیں — محفوظ شدہ ڈیٹا دکھایا جا رہا ہے',
    // Footer
    footerDesc:
      'پاکستان کا ملٹی ٹیننٹ رئیل اسٹیٹ پلیٹ فارم جو خریداروں، کرایہ داروں، مالکان اور 10,250+ تصدیق شدہ ایجنسیز کو جوڑتا ہے۔',
    footerExplore: 'دیکھیں',
    footerTopCities: 'بڑے شہر',
    footerAccount: 'اکاؤنٹ',
    footerFoundedBy: 'بانی اور ڈویلپر',
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY.en;

interface LanguageContextValue {
  lang: AppLanguage;
  isRtl: boolean;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === 'ur' ? 'ur' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      isRtl: lang === 'ur',
      setLang: setLangState,
      toggleLang: () => setLangState((prev) => (prev === 'en' ? 'ur' : 'en')),
      t: (key: TranslationKey) => DICTIONARY[lang][key] ?? DICTIONARY.en[key],
    }),
    [lang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
