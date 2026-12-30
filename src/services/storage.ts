import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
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
  where,
} from 'firebase/firestore';
import { buildPublicClubSnapshot, findClubByCodeOrName, SEED_ONLINE_CLUBS } from '../engine/pvp';
import type { ClubAssociation, FranchiseState, PublicClubSnapshot } from '../types/game';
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
  loadAssociation(assocId: string): Promise<ClubAssociation | null>;
  findAssociationByCode(code: string): Promise<ClubAssociation | null>;
  saveAssociation(assoc: ClubAssociation): Promise<void>;
  deleteAssociation(assocId: string): Promise<void>;
  signInWithGoogle?: () => Promise<AuthUserInfo>;
  signUpWithEmail?: (email: string, password: string, displayName?: string) => Promise<AuthUserInfo>;
  signInWithEmail?: (email: string, password: string) => Promise<AuthUserInfo>;
  sendPasswordReset?: (email: string) => Promise<void>;
  signOutAccount?: () => Promise<AuthUserInfo>;
}

const LOCAL_STORAGE_KEY = 'franchise_manager_save_v1';
const LOCAL_ASSOCIATIONS_KEY = 'franchise_manager_associations_v1';
const LOCAL_DEMO_UID = 'local-demo-manager';
const OFFLINE_PENDING_SAVE_KEY = 'fm_offline_pending_save_v1';

export interface OfflinePendingSave {
  uid: string;
  savedAt: number;
  state: FranchiseState;
}

export function saveOfflinePendingState(uid: string, state: FranchiseState): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: OfflinePendingSave = { uid, savedAt: Date.now(), state };
    window.localStorage.setItem(OFFLINE_PENDING_SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflinePendingState(uid?: string): OfflinePendingSave | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_PENDING_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflinePendingSave;
    if (!parsed?.state || !parsed.uid) return null;
    if (uid && parsed.uid !== uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearOfflinePendingState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OFFLINE_PENDING_SAVE_KEY);
  } catch {
    // Ignore
  }
}

function readLocalAssociations(): Record<string, ClubAssociation> {
  try {
    const raw = window.localStorage.getItem(LOCAL_ASSOCIATIONS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, ClubAssociation>;
  } catch {
    return {};
  }
}

function writeLocalAssociations(map: Record<string, ClubAssociation>): void {
  try {
    window.localStorage.setItem(LOCAL_ASSOCIATIONS_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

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

  async loadAssociation(assocId: string): Promise<ClubAssociation | null> {
    return readLocalAssociations()[assocId] ?? null;
  }

  async findAssociationByCode(code: string): Promise<ClubAssociation | null> {
    const norm = code.trim().toUpperCase();
    const all = Object.values(readLocalAssociations());
    return all.find((a) => a.code.toUpperCase() === norm || a.id === code.trim()) ?? null;
  }

  async saveAssociation(assoc: ClubAssociation): Promise<void> {
    const all = readLocalAssociations();
    all[assoc.id] = assoc;
    writeLocalAssociations(all);
  }

  async deleteAssociation(assocId: string): Promise<void> {
    const all = readLocalAssociations();
    delete all[assocId];
    writeLocalAssociations(all);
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

    const CACHE_KEY = 'fm_online_clubs_cache_v2';
    const CACHE_TTL_MS = 600_000; // 10-minute client cache keeps Spark reads near zero

    // 1) In-memory cache hit (0 Firestore reads)
    if (this.cachedOnlineClubs && Date.now() - this.cachedOnlineClubs.fetchedAt < CACHE_TTL_MS) {
      return this.cachedOnlineClubs.clubs;
    }

    // 2) Cross-reload localStorage cache hit (0 Firestore reads on browser/app reopen)
    try {
      const raw = window.localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { fetchedAt: number; clubs: PublicClubSnapshot[] };
        if (
          parsed &&
          Array.isArray(parsed.clubs) &&
          Date.now() - parsed.fetchedAt < CACHE_TTL_MS
        ) {
          this.cachedOnlineClubs = parsed;
          return parsed.clubs;
        }
      }
    } catch {
      // Ignore storage errors
    }

    const FALLBACK_RIVAL_IDENTITIES: {
      clubName: string;
      shortCode: string;
      city: string;
      primaryColor: string;
      secondaryColor: string;
    }[] = [
      { clubName: 'Real Solaria', shortCode: 'SOL', city: 'Solaria', primaryColor: '#2563EB', secondaryColor: '#FACC15' },
      { clubName: 'SK Nordvik', shortCode: 'NRD', city: 'Bergen', primaryColor: '#0EA5E9', secondaryColor: '#F8FAFC' },
      { clubName: 'Sporting Vespera', shortCode: 'VSP', city: 'Vespera', primaryColor: '#10B981', secondaryColor: '#FDE047' },
      { clubName: 'AC Montclair', shortCode: 'MTC', city: 'Lyon', primaryColor: '#7C3AED', secondaryColor: '#E2E8F0' },
      { clubName: 'SC Danubia', shortCode: 'DAN', city: 'Vienna', primaryColor: '#DC2626', secondaryColor: '#F8FAFC' },
      { clubName: 'Vanguard Lisbon', shortCode: 'VGL', city: 'Lisbon', primaryColor: '#059669', secondaryColor: '#F59E0B' },
      { clubName: 'Krakow Eagles', shortCode: 'KRK', city: 'Krakow', primaryColor: '#E11D48', secondaryColor: '#F8FAFC' },
      { clubName: 'Bosphorus United', shortCode: 'BSP', city: 'Izmir', primaryColor: '#EA580C', secondaryColor: '#1E293B' },
      { clubName: 'Verona Star SC', shortCode: 'VER', city: 'Verona', primaryColor: '#1D4ED8', secondaryColor: '#FBBF24' },
      { clubName: 'Rheinland 09', shortCode: 'RHL', city: 'Cologne', primaryColor: '#B91C1C', secondaryColor: '#E5E7EB' },
      { clubName: 'Highland Rovers', shortCode: 'HLR', city: 'Aberdeen', primaryColor: '#0F766E', secondaryColor: '#FDE047' },
      { clubName: 'Helvetia Athletic', shortCode: 'HLV', city: 'Basel', primaryColor: '#991B1B', secondaryColor: '#38BDF8' },
    ];

    const isLegacyDefaultName = (name?: string) =>
      /fc\s*catalun|fc\s*cataloni|fc\s*cataluny/i.test((name ?? '').trim());

    try {
      const q = query(
        collection(bundle.db, 'clubs_public'),
        orderBy('pvpElo', 'desc'),
        limit(20)
      );
      const snap = await getDocs(q);
      const liveClubs: PublicClubSnapshot[] = [];
      const usedNames = new Set<string>();
      const usedCodes = new Set<string>();
      let fallbackIdx = 0;

      const nextUniqueIdentity = () => {
        while (fallbackIdx < FALLBACK_RIVAL_IDENTITIES.length) {
          const cand = FALLBACK_RIVAL_IDENTITIES[fallbackIdx++];
          if (!usedNames.has(cand.clubName.toLowerCase()) && !usedCodes.has(cand.shortCode.toUpperCase())) {
            return cand;
          }
        }
        return null;
      };

      snap.forEach((docSnap) => {
        const data = docSnap.data() as PublicClubSnapshot;
        if (!data || !data.uid || data.uid === excludeUid) return;

        const normName = (data.clubName ?? '').trim().toLowerCase();
        const normCode = (data.shortCode ?? '').trim().toUpperCase();
        const needsDistinctIdentity =
          !normName ||
          isLegacyDefaultName(data.clubName) ||
          usedNames.has(normName) ||
          (normCode.length > 0 && usedCodes.has(normCode));

        if (needsDistinctIdentity) {
          const alt = nextUniqueIdentity();
          if (!alt) return;
          usedNames.add(alt.clubName.toLowerCase());
          usedCodes.add(alt.shortCode.toUpperCase());
          liveClubs.push({
            ...data,
            clubName: alt.clubName,
            shortCode: alt.shortCode,
            city: alt.city,
            primaryColor: alt.primaryColor,
            secondaryColor: alt.secondaryColor,
            isBot: false,
          });
        } else {
          usedNames.add(normName);
          if (normCode) usedCodes.add(normCode);
          liveClubs.push({ ...data, isBot: false });
        }
      });

      // Blend real online clubs first, topped up with distinct curated rivals so PvP is always lively
      const merged = [...liveClubs];
      for (const seed of SEED_ONLINE_CLUBS) {
        if (merged.length >= 12) break;
        const seedName = seed.clubName.trim().toLowerCase();
        const seedCode = seed.shortCode.trim().toUpperCase();
        if (usedNames.has(seedName) || usedCodes.has(seedCode)) continue;
        usedNames.add(seedName);
        usedCodes.add(seedCode);
        merged.push(seed);
      }
      const entry = { fetchedAt: Date.now(), clubs: merged };
      this.cachedOnlineClubs = entry;
      try {
        window.localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
      } catch {
        // Ignore quota errors
      }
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

  async loadAssociation(assocId: string): Promise<ClubAssociation | null> {
    const bundle = getFirebaseBundle();
    if (!bundle) return readLocalAssociations()[assocId] ?? null;
    try {
      const snap = await getDoc(doc(bundle.db, 'associations', assocId));
      if (snap.exists()) {
        const data = snap.data() as ClubAssociation;
        const local = readLocalAssociations();
        local[data.id] = data;
        writeLocalAssociations(local);
        return data;
      }
    } catch {
      // Fallback gracefully if updated Firestore rules for associations aren't published yet
    }
    return readLocalAssociations()[assocId] ?? null;
  }

  async findAssociationByCode(code: string): Promise<ClubAssociation | null> {
    const norm = code.trim().toUpperCase();
    if (!norm) return null;
    const bundle = getFirebaseBundle();
    if (bundle) {
      try {
        const q = query(
          collection(bundle.db, 'associations'),
          where('code', '==', norm),
          limit(1)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          return snap.docs[0].data() as ClubAssociation;
        }
      } catch {
        // Fallback to local cache
      }
    }
    const all = Object.values(readLocalAssociations());
    return all.find((a) => a.code.toUpperCase() === norm || a.id === code.trim()) ?? null;
  }

  async saveAssociation(assoc: ClubAssociation): Promise<void> {
    const clean = stripUndefined(assoc);
    const local = readLocalAssociations();
    local[clean.id] = clean;
    writeLocalAssociations(local);

    const bundle = getFirebaseBundle();
    if (!bundle) return;
    try {
      await setDoc(doc(bundle.db, 'associations', clean.id), clean);
    } catch {
      // Local copy persists smoothly if Firestore rules for associations aren't published yet
    }
  }

  async deleteAssociation(assocId: string): Promise<void> {
    const local = readLocalAssociations();
    delete local[assocId];
    writeLocalAssociations(local);

    const bundle = getFirebaseBundle();
    if (!bundle) return;
    try {
      await deleteDoc(doc(bundle.db, 'associations', assocId));
    } catch {
      // Ignore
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

  async signUpWithEmail(
    email: string,
    password: string,
    displayName?: string
  ): Promise<AuthUserInfo> {
    const bundle = getFirebaseBundle();
    if (!bundle) throw new Error('Firebase is not configured.');

    const trimmedEmail = email.trim();
    const trimmedName = displayName?.trim();
    const currentUser = bundle.auth.currentUser;

    try {
      let user: User;
      if (currentUser && currentUser.isAnonymous) {
        const emailCred = EmailAuthProvider.credential(trimmedEmail, password);
        const linked = await linkWithCredential(currentUser, emailCred);
        user = linked.user;
      } else {
        const created = await createUserWithEmailAndPassword(bundle.auth, trimmedEmail, password);
        user = created.user;
      }
      if (trimmedName) {
        try {
          await updateProfile(user, { displayName: trimmedName });
        } catch {
          // Non-fatal if displayName profile update fails
        }
      }
      return toUserInfo(user);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }

  async signInWithEmail(email: string, password: string): Promise<AuthUserInfo> {
    const bundle = getFirebaseBundle();
    if (!bundle) throw new Error('Firebase is not configured.');

    try {
      const cred = await signInWithEmailAndPassword(bundle.auth, email.trim(), password);
      return toUserInfo(cred.user);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }

  async sendPasswordReset(email: string): Promise<void> {
    const bundle = getFirebaseBundle();
    if (!bundle) throw new Error('Firebase is not configured.');
    try {
      await sendPasswordResetEmail(bundle.auth, email.trim());
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }

  async signOutAccount(): Promise<AuthUserInfo> {
    const bundle = getFirebaseBundle();
    if (!bundle) throw new Error('Firebase is not configured.');
    await signOut(bundle.auth);
    this.lastPublicSignature = null;
    const guest = await signInAnonymously(bundle.auth);
    return toUserInfo(guest.user);
  }
}

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  switch (code) {
    case 'auth/email-already-in-use':
    case 'auth/credential-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your credentials.';
    case 'auth/too-many-requests':
      return 'Too many attempts — please wait a minute and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method).';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export function createStorageAdapter(): StorageAdapter {
  if (isFirebaseConfigured()) {
    return new FirestoreStorageAdapter();
  }
  return new LocalStorageAdapter();
}
