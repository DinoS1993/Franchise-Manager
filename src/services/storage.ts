import {
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import type { FranchiseState } from '../types/game';
import { getFirebaseBundle, isFirebaseConfigured } from './firebase';

export type StorageMode = 'local' | 'firebase';

export interface AuthUserInfo {
  uid: string;
  isAnonymous: boolean;
  displayName: string | null;
  email: string | null;
}

export interface StorageAdapter {
  mode: StorageMode;
  init(): Promise<AuthUserInfo>;
  loadFranchise(uid: string): Promise<FranchiseState | null>;
  saveFranchise(uid: string, state: FranchiseState): Promise<void>;
  deleteFranchise(uid: string): Promise<void>;
  signInWithGoogle?: () => Promise<AuthUserInfo>;
}

const LOCAL_STORAGE_KEY = 'franchise_manager_save_v1';
const LOCAL_DEMO_UID = 'local-demo-manager';

/**
 * Strips undefined values cleanly before writing to Firestore,
 * ensuring compact single-document serialization under Spark limits.
 */
function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class LocalStorageAdapter implements StorageAdapter {
  public readonly mode: StorageMode = 'local';

  async init(): Promise<AuthUserInfo> {
    return {
      uid: LOCAL_DEMO_UID,
      isAnonymous: true,
      displayName: 'Local Demo Manager',
      email: null,
    };
  }

  async loadFranchise(_uid: string): Promise<FranchiseState | null> {
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as FranchiseState;
      if (!parsed || typeof parsed !== 'object' || !parsed.club || !parsed.sports) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  async saveFranchise(_uid: string, state: FranchiseState): Promise<void> {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browsing modes
    }
  }

  async deleteFranchise(_uid: string): Promise<void> {
    try {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}

function toUserInfo(user: User): AuthUserInfo {
  return {
    uid: user.uid,
    isAnonymous: user.isAnonymous,
    displayName: user.displayName,
    email: user.email,
  };
}

/**
 * Clash-of-Clans Low-Read Firestore Adapter (Firebase Spark $0):
 * Stores the entire franchise in ONE compact document: franchises/{uid}.
 * Opening the app = 1 read; saving state = 1 write.
 */
export class FirestoreStorageAdapter implements StorageAdapter {
  public readonly mode: StorageMode = 'firebase';

  async init(): Promise<AuthUserInfo> {
    const bundle = getFirebaseBundle();
    if (!bundle) {
      throw new Error('Firebase is not configured.');
    }

    const existing = await new Promise<User | null>((resolve) => {
      const unsub = onAuthStateChanged(bundle.auth, (user) => {
        unsub();
        resolve(user);
      });
    });

    if (existing) {
      return toUserInfo(existing);
    }

    const cred = await signInAnonymously(bundle.auth);
    return toUserInfo(cred.user);
  }

  async loadFranchise(uid: string): Promise<FranchiseState | null> {
    const bundle = getFirebaseBundle();
    if (!bundle) return null;

    const snap = await getDoc(doc(bundle.db, 'franchises', uid));
    if (!snap.exists()) return null;
    return snap.data() as FranchiseState;
  }

  async saveFranchise(uid: string, state: FranchiseState): Promise<void> {
    const bundle = getFirebaseBundle();
    if (!bundle) return;

    const clean = stripUndefined({
      ...state,
      treasury: Math.max(0, state.treasury),
      prestige: Math.max(0, state.prestige),
    });

    await setDoc(doc(bundle.db, 'franchises', uid), clean);
  }

  async deleteFranchise(uid: string): Promise<void> {
    const bundle = getFirebaseBundle();
    if (!bundle) return;
    await deleteDoc(doc(bundle.db, 'franchises', uid));
  }

  async signInWithGoogle(): Promise<AuthUserInfo> {
    const bundle = getFirebaseBundle();
    if (!bundle) throw new Error('Firebase is not configured.');

    const provider = new GoogleAuthProvider();
    const currentUser = bundle.auth.currentUser;

    if (currentUser && currentUser.isAnonymous) {
      try {
        const linked = await linkWithPopup(currentUser, provider);
        return toUserInfo(linked.user);
      } catch {
        // Account already exists on Google: fall back to direct sign-in
        const cred = await signInWithPopup(bundle.auth, provider);
        return toUserInfo(cred.user);
      }
    }

    const cred = await signInWithPopup(bundle.auth, provider);
    return toUserInfo(cred.user);
  }
}

export function createStorageAdapter(): StorageAdapter {
  if (isFirebaseConfigured()) {
    return new FirestoreStorageAdapter();
  }
  return new LocalStorageAdapter();
}
