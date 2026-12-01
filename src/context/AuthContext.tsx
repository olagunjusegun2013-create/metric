import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import type { CurrencyCode } from '../types/flight';

export interface UserProfileDoc {
  uid: string;
  fullName: string;
  email: string;
  profileImage?: string;
  preferredCurrency: CurrencyCode;
  emailNotifications: boolean;
  browserNotifications: boolean;
  role: 'user' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfileDoc | null;
  authReady: boolean;
  isAdmin: boolean;
  preferredCurrency: CurrencyCode;
  setPreferredCurrency: (c: CurrencyCode) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  updateUserPreferences: (patch: Partial<Pick<UserProfileDoc, 'fullName' | 'preferredCurrency' | 'emailNotifications' | 'browserNotifications'>>) => Promise<void>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BOOTSTRAPPED_ADMIN_EMAIL = 'olusegunola1104@gmail.com';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [localCurrency, setLocalCurrency] = useState<CurrencyCode>('NGN');

  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    let unsubAdmin: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubProfile) unsubProfile();
      if (unsubAdmin) unsubAdmin();

      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setIsAdminDoc(false);
        setAuthReady(true);
        return;
      }

      // Check admins/{uid} document
      const adminRef = doc(db, 'admins', firebaseUser.uid);
      unsubAdmin = onSnapshot(
        adminRef,
        (snap) => {
          setIsAdminDoc(snap.exists());
        },
        () => {
          setIsAdminDoc(false);
        }
      );

      // Ensure user profile exists when email is verified
      const userRef = doc(db, 'users', firebaseUser.uid);
      if (firebaseUser.emailVerified) {
        try {
          const existingSnap = await getDoc(userRef);
          if (!existingSnap.exists()) {
            const safeName = (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Traveller').slice(0, 120);
            const newProfile: Record<string, unknown> = {
              uid: firebaseUser.uid,
              fullName: safeName,
              email: (firebaseUser.email || '').slice(0, 160),
              preferredCurrency: localCurrency,
              emailNotifications: true,
              browserNotifications: false,
              role: 'user',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (firebaseUser.photoURL && firebaseUser.photoURL.length <= 500) {
              newProfile.profileImage = firebaseUser.photoURL;
            }
            await setDoc(userRef, newProfile);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
        }
      }

      unsubProfile = onSnapshot(
        userRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as UserProfileDoc;
            setProfile(data);
            if (data.preferredCurrency) {
              setLocalCurrency(data.preferredCurrency);
            }
          } else {
            setProfile(null);
          }
          setAuthReady(true);
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubAdmin) unsubAdmin();
    };
  }, []);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (isAdminDoc ||
        profile?.role === 'admin' ||
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL)
  );

  const preferredCurrency = profile?.preferredCurrency || localCurrency;

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (fullName: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 120) });
    await sendEmailVerification(cred.user);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const updateUserPreferences = async (
    patch: Partial<Pick<UserProfileDoc, 'fullName' | 'preferredCurrency' | 'emailNotifications' | 'browserNotifications'>>
  ) => {
    if (patch.preferredCurrency) {
      setLocalCurrency(patch.preferredCurrency);
    }
    if (!user || !user.emailVerified) return;

    const userRef = doc(db, 'users', user.uid);
    const sanitized: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof patch.fullName === 'string' && patch.fullName.trim()) {
      sanitized.fullName = patch.fullName.trim().slice(0, 120);
    }
    if (patch.preferredCurrency) {
      sanitized.preferredCurrency = patch.preferredCurrency;
    }
    if (typeof patch.emailNotifications === 'boolean') {
      sanitized.emailNotifications = patch.emailNotifications;
    }
    if (typeof patch.browserNotifications === 'boolean') {
      sanitized.browserNotifications = patch.browserNotifications;
    }

    try {
      await updateDoc(userRef, sanitized);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const setPreferredCurrency = async (c: CurrencyCode) => {
    await updateUserPreferences({ preferredCurrency: c });
  };

  const logout = async () => {
    await signOut(auth);
  };

  const getIdToken = async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        preferredCurrency,
        setPreferredCurrency,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        resendVerificationEmail,
        updateUserPreferences,
        logout,
        getIdToken,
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
