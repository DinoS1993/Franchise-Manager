import {
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { buildPublicClubSnapshot, findClubByCodeOrName, SEED_ONLINE_CLUBS } from '../engine/pvp';
import type { FranchiseState, PublicClubSnapshot } from '../types/game';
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
  fetchOnlineClubs(excludeUid: string): Promise<PublicClubSnapshot[]>;
  lookupOnlineClub(codeOrQuery: string, excludeUid: string): Promise<PublicClubSnapshot | null>;
  signInWithGoogle?: () => Promise<AuthUserInfo>;
}

const LOCAL_STORAGE_KEY = 'franchise_manager_save_v1';
const LOCAL_DEMO_UID = 'local-demo-manager';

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

  async fetchOnlineClubs(_excludeUid: string): Promise<PublicClubSnapshot[]> {
    return [...SEED_ONLINE_CLUBS];
  }

  async lookupOnlineClub(codeOrQuery: string, _excludeUid: string): Promise<PublicClubSnapshot | null> {
    return findClubByCodeOrName(SEED_ONLINE_CLUBS, codeOrQuery);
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
 * - Private franchise: ONE compact document franchises/{uid} (1 read launch, 1 write save).
 * - Public PvP snapshot: clubs_public/{uid} for Online PvP Arena, Global Leaderboard & Ghost Leagues.
 */
export class FirestoreStorageAdapter implements StorageAdapter {
  public readonly mode: StorageMode = 'firebase';
  private lastPublicSignature: string | null = null;
  private cachedOnlineClubs: { fetchedAt: number; clubs: PublicClubSnapshot[] } | null = null;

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
    const data = snap.data() as FranchiseState;
    // Seed public signature from loaded state so first minor save doesn't rewrite unchanged clubs_public
    try {
      const pub = stripUndefined(buildPublicClubSnapshot(uid, data));
      const { updatedAt: _omit, ...stable } = pub;
      this.lastPublicSignature = JSON.stringify(stable);
    } catch {
      // Ignore
    }
    return data;
  }

  async saveFranchise(uid: string, state: FranchiseState): Promise<void> {
    const bundle = getFirebaseBundle();
    if (!bundle) return;

    const clean = stripUndefined({
      ...state,
      treasury: Math.max(0, state.treasury),
      tokens: Math.max(0, state.tokens ?? 0),
      prestige: Math.max(0, state.prestige),
    });

    await setDoc(doc(bundle.db, 'franchises', uid), clean);

    // Smart dirty-check: only write clubs_public/{uid} when public club stats actually changed!
    try {
      const pub = stripUndefined(buildPublicClubSnapshot(uid, clean));
      const { updatedAt: _omit, ...stable } = pub;
      const sig = JSON.stringify(stable);
      if (sig !== this.lastPublicSignature) {
        await setDoc(doc(bundle.db, 'clubs_public', uid), pub);
        this.lastPublicSignature = sig;
      }
    } catch {
      // Ignore if rules for clubs_public are not published yet
    }
  }

  async deleteFranchise(uid: string): Promise<void> {
    const bundle = getFirebaseBundle();
    if (!bundle) return;
    await deleteDoc(doc(bundle.db, 'franchises', uid));
    this.lastPublicSignature = null;
    try {
      await deleteDoc(doc(bundle.db, 'clubs_public', uid));
    } catch {
      // Ignore
    }
  }

  async fetchOnlineClubs(excludeUid: string): Promise<PublicClubSnapshot[]> {
    const bundle = getFirebaseBundle();
    if (!bundle) return [...SEED_ONLINE_CLUBS];

    // 5-minute client cache prevents repeated 25-read bursts when switching tabs
    if (this.cachedOnlineClubs && Date.now() - this.cachedOnlineClubs.fetchedAt < 300_000) {
      return this.cachedOnlineClubs.clubs;
    }

    try {
      const q = query(
        collection(bundle.db, 'clubs_public'),
        orderBy('pvpElo', 'desc'),
        limit(20)
      );
      const snap = await getDocs(q);
      const liveClubs: PublicClubSnapshot[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as PublicClubSnapshot;
        if (data && data.uid && data.uid !== excludeUid) {
          liveClubs.push({ ...data, isBot: false });
        }
      });

      // Blend real online clubs first, topped up with curated rivals so PvP is always lively
      const merged = [...liveClubs];
      for (const seed of SEED_ONLINE_CLUBS) {
        if (merged.length >= 12) break;
        merged.push(seed);
      }
      this.cachedOnlineClubs = { fetchedAt: Date.now(), clubs: merged };
      return merged;
    } catch {
      return [...SEED_ONLINE_CLUBS];
    }
  }

  async lookupOnlineClub(codeOrQuery: string, excludeUid: string): Promise<PublicClubSnapshot | null> {
    const trimmed = codeOrQuery.trim();
    if (!trimmed) return null;

    // 1) Check already-cached clubs first (0 extra Firestore reads!)
    const cachedList = this.cachedOnlineClubs?.clubs ?? SEED_ONLINE_CLUBS;
    const localHit = findClubByCodeOrName(
      cachedList.filter((c) => c.uid !== excludeUid),
      trimmed
    );
    if (localHit) return localHit;

    // 2) Direct Firestore single-doc read by exact Friend UID (1 Spark read)
    const bundle = getFirebaseBundle();
    if (!bundle || trimmed === excludeUid) return null;
    try {
      const snap = await getDoc(doc(bundle.db, 'clubs_public', trimmed));
      if (!snap.exists()) return null;
      const data = snap.data() as PublicClubSnapshot;
      if (!data?.uid || data.uid === excludeUid) return null;
      return { ...data, isBot: false };
    } catch {
      return null;
    }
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
