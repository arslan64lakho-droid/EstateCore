import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { apiRequest, setAuthToken, setInspectAgencyId, setUnauthorizedHandler } from '../lib/api';
import { firebaseAuth, googleProvider } from '../lib/firebase';
import {
  fetchUserProfile,
  upsertUserProfile,
  type CloudUserProfile,
} from '../lib/firestoreService';
import type { AuthConfig, SessionUser } from '../types';

interface RegisterInput {
  fullName: string;
  email: string;
  phone?: string;
  countryCode?: string;
  countryIso?: string;
  city?: string;
  province?: string;
  sourcePlatform?: string;
  password: string;
  rememberMe?: boolean;
}

export interface WelcomePayload {
  fullName: string;
  roleLabel: string;
}

interface AuthContextValue {
  user: SessionUser | null;
  cloudProfile: CloudUserProfile | null;
  firebaseUid: string | null;
  welcomeUser: WelcomePayload | null;
  dismissWelcome: () => void;
  showFounderIntro: boolean;
  dismissFounderIntro: () => void;
  authConfig: AuthConfig;
  loading: boolean;
  isSuperAdmin: boolean;
  isAgencyOwner: boolean;
  isStaff: boolean;
  isBuyer: boolean;
  savedIds: string[];
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<SessionUser>;
  signInWithGoogle: (credential: string, rememberMe?: boolean) => Promise<SessionUser>;
  signInWithFirebaseGoogle: (rememberMe?: boolean) => Promise<SessionUser>;
  register: (input: RegisterInput) => Promise<SessionUser>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshCloudProfile: () => Promise<CloudUserProfile | null>;
  toggleSave: (propertyId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STAFF_ROLES = new Set([
  'SUPER_ADMIN',
  'AGENCY_OWNER',
  'PROPERTY_MANAGER',
  'LANDLORD',
  'TENANT',
  'MAINTENANCE_STAFF',
]);

function formatRoleLabel(role: string): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Super Admin · Full Control';
    case 'AGENCY_OWNER':
      return 'Approved Agency Owner';
    case 'PROPERTY_MANAGER':
      return 'Property Manager';
    case 'LANDLORD':
      return 'Landlord Portal';
    case 'TENANT':
      return 'Tenant Portal';
    case 'MAINTENANCE_STAFF':
      return 'Maintenance Staff';
    default:
      return 'Buyer / Customer Account';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [cloudProfile, setCloudProfile] = useState<CloudUserProfile | null>(null);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [welcomeUser, setWelcomeUser] = useState<WelcomePayload | null>(null);
  const [showFounderIntro, setShowFounderIntro] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [authConfig, setAuthConfig] = useState<AuthConfig>({
    googleOAuthEnabled: true,
    googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || null,
    demoMode: true,
  });

  const dismissWelcome = useCallback(() => {
    setWelcomeUser(null);
    setShowFounderIntro(true);
  }, []);

  const dismissFounderIntro = useCallback(() => {
    setShowFounderIntro(false);
  }, []);

  const loadSavedIds = useCallback(async () => {
    try {
      const acct = await apiRequest<{ savedProperties: Array<{ id: string }> }>('/api/account/dashboard');
      setSavedIds(acct.savedProperties.map((p) => p.id));
    } catch {
      setSavedIds([]);
    }
  }, []);

  const refreshCloudProfile = useCallback(async (): Promise<CloudUserProfile | null> => {
    const current = firebaseAuth.currentUser;
    if (!current) {
      setCloudProfile(null);
      setFirebaseUid(null);
      return null;
    }
    setFirebaseUid(current.uid);
    try {
      const profile = await fetchUserProfile(current.uid);
      setCloudProfile(profile);
      return profile;
    } catch {
      return null;
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const me = await apiRequest<SessionUser>('/api/auth/me');
      setUser(me);
      await loadSavedIds();
      await refreshCloudProfile();
    } catch {
      setAuthToken(null);
      setInspectAgencyId(null);
      setUser(null);
      setSavedIds([]);
    }
  }, [loadSavedIds, refreshCloudProfile]);

  useEffect(() => {
    const unsubFb = onAuthStateChanged(firebaseAuth, (fbUser) => {
      setFirebaseUid(fbUser ? fbUser.uid : null);
      if (!fbUser) {
        setCloudProfile(null);
      } else {
        fetchUserProfile(fbUser.uid)
          .then((profile) => setCloudProfile(profile))
          .catch(() => {
            // non-blocking
          });
      }
    });

    setUnauthorizedHandler(() => {
      setAuthToken(null);
      setInspectAgencyId(null);
      setUser(null);
      setSavedIds([]);
    });

    let active = true;
    (async () => {
      try {
        const cfg = await apiRequest<AuthConfig>('/api/auth/config');
        if (active) setAuthConfig({ ...cfg, googleOAuthEnabled: true });
      } catch {
        // fallback keeps Firebase Google enabled
      }
      try {
        const me = await apiRequest<SessionUser>('/api/auth/me');
        if (!active) return;
        setUser(me);
        try {
          const acct = await apiRequest<{ savedProperties: Array<{ id: string }> }>('/api/account/dashboard');
          if (active) setSavedIds(acct.savedProperties.map((p) => p.id));
        } catch {
          if (active) setSavedIds([]);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      unsubFb();
      setUnauthorizedHandler(null);
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string, rememberMe = true): Promise<SessionUser> => {
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, rememberMe }),
      });
      setAuthToken(res.token);
      setInspectAgencyId(null);
      setUser(res.user);
      setWelcomeUser({
        fullName: res.user.fullName,
        roleLabel: formatRoleLabel(res.user.role),
      });
      await loadSavedIds();
      return res.user;
    },
    [loadSavedIds]
  );

  const signInWithGoogle = useCallback(
    async (credential: string, rememberMe = true): Promise<SessionUser> => {
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential, rememberMe }),
      });
      setAuthToken(res.token);
      setInspectAgencyId(null);
      setUser(res.user);
      setWelcomeUser({
        fullName: res.user.fullName,
        roleLabel: formatRoleLabel(res.user.role),
      });
      await loadSavedIds();
      return res.user;
    },
    [loadSavedIds]
  );

  const signInWithFirebaseGoogle = useCallback(
    async (rememberMe = true): Promise<SessionUser> => {
      const cred = await signInWithPopup(firebaseAuth, googleProvider);
      const fbUser = cred.user;
      setFirebaseUid(fbUser.uid);

      // Save/refresh real user profile in Firestore cloud database
      let profile: CloudUserProfile | null = null;
      try {
        profile = await upsertUserProfile(fbUser, { authProvider: 'google' });
        setCloudProfile(profile);
      } catch (err) {
        console.error('Could not sync Firestore user profile:', err);
      }

      const idToken = await fbUser.getIdToken(true);
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/firebase', {
        method: 'POST',
        body: JSON.stringify({ idToken, rememberMe }),
      });

      const mergedUser: SessionUser =
        profile && profile.role === 'AGENCY_OWNER' && res.user.role === 'CUSTOMER'
          ? {
              ...res.user,
              role: 'AGENCY_OWNER',
              agencyId: profile.agencyId || res.user.agencyId,
              agencyName: profile.agencyName || 'Approved Agency',
            }
          : res.user;

      setAuthToken(res.token);
      setInspectAgencyId(null);
      setUser(mergedUser);
      setWelcomeUser({
        fullName: mergedUser.fullName,
        roleLabel: formatRoleLabel(mergedUser.role),
      });
      await loadSavedIds();
      return mergedUser;
    },
    [loadSavedIds]
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<SessionUser> => {
      const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setAuthToken(res.token);
      setInspectAgencyId(null);
      setUser(res.user);
      setSavedIds([]);
      setWelcomeUser({
        fullName: res.user.fullName,
        roleLabel: formatRoleLabel(res.user.role),
      });
      return res.user;
    },
    []
  );

  const signOut = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear local state regardless
    }
    try {
      await firebaseSignOut(firebaseAuth);
    } catch {
      // non-blocking
    }
    setAuthToken(null);
    setInspectAgencyId(null);
    setUser(null);
    setCloudProfile(null);
    setFirebaseUid(null);
    setWelcomeUser(null);
    setShowFounderIntro(false);
    setSavedIds([]);
  }, []);

  const toggleSave = useCallback(
    async (propertyId: string) => {
      if (!user) return;
      const isSaved = savedIds.includes(propertyId);
      const res = await apiRequest<{ savedIds: string[] }>(
        isSaved ? `/api/account/saved/${encodeURIComponent(propertyId)}` : '/api/account/saved',
        {
          method: isSaved ? 'DELETE' : 'POST',
          body: isSaved ? undefined : JSON.stringify({ propertyId }),
        }
      );
      setSavedIds(res.savedIds);
    },
    [user, savedIds]
  );

  const isSuperAdmin =
    user?.role === 'SUPER_ADMIN' || cloudProfile?.role === 'SUPER_ADMIN';
  const isAgencyOwner =
    user?.role === 'AGENCY_OWNER' || cloudProfile?.role === 'AGENCY_OWNER';
  const isStaff = Boolean((user && STAFF_ROLES.has(user.role)) || isAgencyOwner || isSuperAdmin);
  const isBuyer = !isSuperAdmin && !isAgencyOwner && user?.role === 'CUSTOMER';

  return (
    <AuthContext.Provider
      value={{
        user,
        cloudProfile,
        firebaseUid,
        welcomeUser,
        dismissWelcome,
        showFounderIntro,
        dismissFounderIntro,
        authConfig,
        loading,
        isSuperAdmin,
        isAgencyOwner,
        isStaff,
        isBuyer,
        savedIds,
        signIn,
        signInWithGoogle,
        signInWithFirebaseGoogle,
        register,
        signOut,
        refreshSession,
        refreshCloudProfile,
        toggleSave,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
