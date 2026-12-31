import { DEFAULT_UNLOCKED_SPORTS, getSportConfig } from '../data/sports';
import type {
  ClubIdentity,
  FranchiseState,
  LeagueTeam,
  MatchResult,
  PublicClubSnapshot,
  SportDivisionState,
  SportId,
  StoreSkuId,
  TacticStyle,
} from '../types/game';
import { getLineupAverageRating, inferOriginForAthlete, trainAthlete } from './athlete';
import {
  addSeasonPassXp,
  applyCoachAutoManagePrep,
  createInitialPrep,
  createInitialSeasonPass,
  createInitialStaff,
  createInitialSupplies,
  generateLiveAuctions,
  generateStaffMarket,
} from './clubOps';
import {
  applyMatchToSupporterPulse,
  createInitialSupporterPulse,
  getActiveDirectiveEffects,
} from './clubCulture';
import {
  advanceDivisionUnitSync,
  assignTraitsForAthlete,
  createInitialUnitSync,
  detectCrossSportGrudge,
  getDoctrineEffects,
  recordRivalryMatch,
} from './clubDepthPhase2';
import { consumeDilemmaMatchBuff, maybeSpawnDilemma } from './dilemmas';
import { updateClubRecordsFromMatch } from './seasonLifecycle';
import {
  createInitialBoard,
  createInitialInbox,
  deterministicPersonality,
  evaluateBoardObjectives,
  getRolesForPosition,
  pushInboxMessage,
} from './fmSystems';
import {
  ACADEMY_SCOUT_COOLDOWN_MS,
  checkSportUnlock,
  createInitialSponsor,
  evaluateSponsorMatchClauses,
  generateSponsorOffers,
  generateYouthProspects,
  syncSponsorWithPrestige,
} from './economy';
import { createInitialFacilities, FACILITY_ORDER, FACILITY_SPECS, resolveCompletedUpgrades } from './facilities';
import { ensureDivisionCup } from './cup';
import { buildSeasonSummary, createSportDivision, simulateAiScoreline } from './league';
import { simulateMatch } from './matchSimulator';
import { getAthleteSixStats, getDefaultContractTerms, updateAthleteFormAndSatisfaction } from './playerDepth';
import { createInitialPvpRecord } from './pvp';
import {
  consumeMatchEnergy,
  createInitialDaily,
  createInitialEnergy,
  createInitialVip,
  recordQuestProgress,
  syncDailyState,
  syncEnergy,
} from './retention';
import { clamp, createId, createRng, type Rng } from './rng';
import {
  applyPostMatchAvailability,
  getDefaultDetailedTactics,
  isAthleteUnavailable,
  pickBestFormationStarterIds,
} from './tactics';
import { deriveClubShortCode, deriveLegacyShortCode } from './shortCode';
import {
  createInitialTransferMarket,
  generateIncomingOffersForListedPlayers,
  generateTransferPool,
} from './transfers';

export const FRANCHISE_SCHEMA_VERSION = 4;
export const STARTING_TREASURY = 1_800_000;
export const STARTING_TOKENS = 60;
export const STARTING_PRESTIGE = 100;
export const DAILY_LEAGUE_COOLDOWN_MS = 24 * 60 * 60_000;
export const EXPRESS_MATCH_TOKEN_COST = 15;

export interface ClubPreset {
  id: string;
  name: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  tagline: string;
  crest: {
    shape: 'classic' | 'hexagon' | 'circle' | 'royal' | 'diamond' | 'vanguard';
    pattern: 'solid' | 'stripes' | 'sash' | 'half' | 'chevron' | 'quartered';
    icon: 'star' | 'crown' | 'wings' | 'bolt' | 'flame' | 'trophy' | 'swords' | 'laurel';
    frame: 'gold' | 'platinum' | 'carbon';
    accentColor: string;
  };
}

export const CLUB_PRESETS: ClubPreset[] = [
  {
    id: 'cataluna',
    name: 'AC Valen',
    city: 'Valen',
    primaryColor: '#0284C7',
    secondaryColor: '#DC2626',
    tagline: 'Coastal multi-sport powerhouse',
    crest: { shape: 'classic', pattern: 'stripes', icon: 'crown', frame: 'gold', accentColor: '#FDE047' },
  },
  {
    id: 'beograd',
    name: 'SK Dunav Crest',
    city: 'Belgrade',
    primaryColor: '#DC2626',
    secondaryColor: '#F8FAFC',
    tagline: 'Relentless Balkan arena & pitch tradition',
    crest: { shape: 'vanguard', pattern: 'sash', icon: 'wings', frame: 'gold', accentColor: '#FBBF24' },
  },
  {
    id: 'nordic',
    name: 'Nordic Athletic Union',
    city: 'Stockholm',
    primaryColor: '#059669',
    secondaryColor: '#0F172A',
    tagline: 'Modern data-driven sports campus',
    crest: { shape: 'hexagon', pattern: 'chevron', icon: 'bolt', frame: 'platinum', accentColor: '#38BDF8' },
  },
  {
    id: 'imperial',
    name: 'AC Lombarda Nova',
    city: 'Verona',
    primaryColor: '#1E293B',
    secondaryColor: '#E11D48',
    tagline: 'Tactical elegance & continental silverware',
    crest: { shape: 'circle', pattern: 'half', icon: 'laurel', frame: 'gold', accentColor: '#F59E0B' },
  },
];

export interface CreateClubInput {
  name: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  crest?: ClubIdentity['crest'];
}

function deriveShortCode(name: string): string {
  return deriveClubShortCode(name);
}

const LEGACY_SURNAME_REPLACEMENTS: Record<string, string> = {
  modric: 'Kovacic',
  gueye: 'Ndiaye',
  paredes: 'Valdes',
  bellingham: 'Aldridge',
  ramos: 'Ibarra',
  dragic: 'Kovacevic',
  alonso: 'Serrano',
  mendes: 'Tavares',
  nunez: 'Salazar',
  son: 'Hwang',
};

function sanitizeLegacyPersonName(name: string): string {
  if (!name) return name;
  return name
    .split(/\s+/)
    .map((part) => {
      const clean = part.toLowerCase().replace(/[^a-z]/g, '');
      const repl = LEGACY_SURNAME_REPLACEMENTS[clean];
      if (!repl) return part;
      return part.replace(/[A-Za-z]+/, repl);
    })
    .join(' ');
}

function enrichDivision(div: SportDivisionState): SportDivisionState {
  return {
    ...div,
    cohesion: div.cohesion ?? 68,
    detailedTactics: div.detailedTactics ?? getDefaultDetailedTactics(div.sportId),
    prep: div.prep ?? createInitialPrep(),
    cup: ensureDivisionCup(div),
    roster: div.roster.map((a, idx) => {
      const cleanName = sanitizeLegacyPersonName(a.name);
      const origin = inferOriginForAthlete(a);
      const six = getAthleteSixStats(a);
      return {
        ...a,
        name: cleanName,
        nationality: a.nationality ?? origin.nationality,
        countryName: a.countryName ?? origin.countryName,
        region: a.region ?? origin.region,
        portraitVariant: a.portraitVariant ?? idx,
        technique: a.technique ?? six.technique,
        mentality: a.mentality ?? six.mentality,
        condition: a.condition ?? 92,
        sharpness: a.sharpness ?? 78,
        recentRatings: a.recentRatings ?? [],
        satisfaction: a.satisfaction ?? clamp(Math.round(a.morale * 0.85 + 10), 50, 92),
        benchedStreak: a.benchedStreak ?? 0,
        contract: a.contract ?? getDefaultContractTerms(a),
        jerseyNumber: a.jerseyNumber ?? idx + 1,
        personality: a.personality ?? deterministicPersonality(a.id + cleanName),
        playerRole: a.playerRole ?? getRolesForPosition(a.position)[0],
        trainingFocus: a.trainingFocus ?? 'attack',
        contractSeasons: a.contractSeasons ?? (a.age <= 22 ? 4 : 2),
        traits: a.traits ?? assignTraitsForAthlete(a),
      };
    }),
    unitSync: div.unitSync ?? createInitialUnitSync(div),
  };
}

/**
 * Seamlessly migrates v1/v2/v3 saved franchises to v4 (FM Depth + 8 Campus Facilities & Sub-Wings).
 */
export function migrateFranchiseState(
  raw: FranchiseState,
  now: number = Date.now()
): FranchiseState {
  // Automatically upgrade legacy prefix-letter shortCodes (e.g. AC Valen: AVA -> VAL, FK Jadran: FJA -> JAD)
  const oldClubCode = (raw.club.shortCode ?? '').toUpperCase();
  const upgradedClubCode =
    !oldClubCode || oldClubCode === deriveLegacyShortCode(raw.club.name)
      ? deriveClubShortCode(raw.club.name)
      : raw.club.shortCode;
  const migratedClub: ClubIdentity =
    upgradedClubCode !== raw.club.shortCode
      ? {
          ...raw.club,
          shortCode: upgradedClubCode,
          kits: raw.club.kits
            ? {
                ...raw.club.kits,
                sponsorText:
                  raw.club.kits.sponsorText === `${oldClubCode} AIR`
                    ? `${upgradedClubCode} AIR`
                    : raw.club.kits.sponsorText,
              }
            : raw.club.kits,
        }
      : raw.club;

  const nextSports: Partial<Record<SportId, SportDivisionState>> = {};
  for (const sid of raw.unlockedSports) {
    if (raw.sports[sid]) {
      const enriched = enrichDivision(raw.sports[sid]!);
      const usedCodes = new Set<string>([migratedClub.shortCode.toUpperCase()]);
      const migratedTeams = enriched.teams.map((t) => {
        if (t.isUser) {
          return { ...t, shortCode: migratedClub.shortCode };
        }
        if (t.isOnlineGhost) {
          usedCodes.add(t.shortCode.toUpperCase());
          return t;
        }
        const cur = (t.shortCode ?? '').toUpperCase();
        const isLegacyCode = !cur || cur === deriveLegacyShortCode(t.name);
        const nextCode = isLegacyCode ? deriveClubShortCode(t.name, usedCodes) : t.shortCode;
        usedCodes.add(nextCode.toUpperCase());
        return nextCode !== t.shortCode ? { ...t, shortCode: nextCode } : t;
      });
      nextSports[sid] = { ...enriched, teams: migratedTeams };
    }
  }

  // Ensure all 8 Campus facilities exist with subLevels map
  const nextFacilities = createInitialFacilities();
  for (const fid of FACILITY_ORDER) {
    const existing = raw.facilities?.[fid];
    if (existing) {
      nextFacilities[fid] = {
        ...existing,
        subLevels: existing.subLevels ?? {},
      };
    } else {
      nextFacilities[fid] = {
        id: fid,
        level: FACILITY_SPECS[fid].initialLevel,
        upgradeEndsAt: null,
        subLevels: {},
      };
    }
  }

  const mergedStaff = { ...createInitialStaff(), ...(raw.staff ?? {}) };
  for (const roleKey of Object.keys(mergedStaff) as (keyof typeof mergedStaff)[]) {
    const member = mergedStaff[roleKey];
    if (member && member.name) {
      mergedStaff[roleKey] = { ...member, name: sanitizeLegacyPersonName(member.name) };
    }
  }
  const scoutLvl = mergedStaff.chief_scout?.level ?? 0;
  const commLvl = mergedStaff.commercial_dir?.level ?? 0;
  const sanitizedTargets = (raw.transferMarket?.targets ?? []).map((t) => ({
    ...t,
    athlete: { ...t.athlete, name: sanitizeLegacyPersonName(t.athlete.name) },
  }));
  const sanitizedAuctions = (
    raw.transferMarket?.auctions && raw.transferMarket.auctions.length > 0
      ? raw.transferMarket.auctions
      : generateLiveAuctions(raw.unlockedSports, raw.prestige, scoutLvl, now)
  ).map((auc) => ({
    ...auc,
    athlete: { ...auc.athlete, name: sanitizeLegacyPersonName(auc.athlete.name) },
  }));
  const sanitizedAcademy = raw.academy
    ? {
        ...raw.academy,
        prospects: (raw.academy.prospects ?? []).map((p) => ({
          ...p,
          name: sanitizeLegacyPersonName(p.name),
        })),
      }
    : raw.academy;
  const sanitizedHof = (raw.hallOfFame ?? []).map((h) => ({
    ...h,
    athlete: { ...h.athlete, name: sanitizeLegacyPersonName(h.athlete.name) },
  }));

  const rawPass = raw.seasonPass ?? createInitialSeasonPass();
  const migratedPass = {
    ...rawPass,
    bonusVaultsClaimed: rawPass.bonusVaultsClaimed ?? 0,
    prestigeCrestUnlocked: rawPass.prestigeCrestUnlocked ?? false,
    seasonBannerUnlocked: rawPass.seasonBannerUnlocked ?? false,
  };
  const rawVip = raw.vip ?? createInitialVip();
  const seededOwnedCosmetics = new Set<StoreSkuId>(rawVip.ownedCosmetics ?? []);
  if (rawVip.theme === 'champions_gold') seededOwnedCosmetics.add('theme_champions_gold');
  if (rawVip.theme === 'cyber_arena') seededOwnedCosmetics.add('theme_cyber_arena');
  if (rawVip.theme === 'sunset_derby') seededOwnedCosmetics.add('theme_sunset_derby');
  if (rawVip.trophyPedestal === 'obsidian_gold') seededOwnedCosmetics.add('cosmetic_obsidian_pedestal');
  if (rawVip.heritagePinstripeEquipped) seededOwnedCosmetics.add('cosmetic_heritage_pinstripe');
  const migratedVip = {
    ...rawVip,
    ownedCosmetics: Array.from(seededOwnedCosmetics),
    crestFrame: rawVip.crestFrame ?? (migratedPass.prestigeCrestUnlocked ? 'prestige_gold' : 'default'),
    trophyPedestal: rawVip.trophyPedestal ?? 'default',
    heritagePinstripeEquipped: rawVip.heritagePinstripeEquipped ?? false,
  };
  const rawDaily = raw.daily ?? createInitialDaily(now);
  const migratedDaily = {
    ...rawDaily,
    adCardClaimsToday: rawDaily.adCardClaimsToday ?? {},
    claimedAdMilestones: rawDaily.claimedAdMilestones ?? [],
  };
  const maxDivisionSeason = Math.max(
    1,
    migratedPass.seasonNumber,
    ...Object.values(nextSports).map((d) => d?.season ?? 1)
  );
  const migratedSeasonCaps =
    raw.storeSeasonCaps && raw.storeSeasonCaps.seasonKey >= maxDivisionSeason
      ? raw.storeSeasonCaps
      : {
          seasonKey: maxDivisionSeason,
          prodigyContractsBought: raw.storeSeasonCaps?.prodigyContractsBought ?? 0,
          eliteTrialistsBought: raw.storeSeasonCaps?.eliteTrialistsBought ?? 0,
        };

  const migratedRivalryLedger: NonNullable<FranchiseState['rivalryLedger']> = {};
  for (const [key, entry] of Object.entries(raw.rivalryLedger ?? {})) {
    const cur = (entry.shortCode ?? '').toUpperCase();
    const upgraded =
      !cur || cur === deriveLegacyShortCode(entry.clubName)
        ? deriveClubShortCode(entry.clubName)
        : entry.shortCode;
    migratedRivalryLedger[key] =
      upgraded !== entry.shortCode ? { ...entry, shortCode: upgraded } : entry;
  }

  const migrated: FranchiseState = {
    ...raw,
    club: migratedClub,
    schemaVersion: FRANCHISE_SCHEMA_VERSION,
    tokens: typeof raw.tokens === 'number' ? raw.tokens : STARTING_TOKENS,
    ticketPriceTier: raw.ticketPriceTier ?? 'standard',
    supplies: raw.supplies ?? createInitialSupplies(),
    staff: mergedStaff,
    staffMarket:
      raw.staffMarket && raw.staffMarket.length > 0
        ? raw.staffMarket.map((c) => ({ ...c, name: sanitizeLegacyPersonName(c.name) }))
        : generateStaffMarket(raw.prestige),
    sponsorOffers:
      raw.sponsorOffers && raw.sponsorOffers.length > 0
        ? raw.sponsorOffers
        : generateSponsorOffers(raw.prestige, commLvl),
    seasonPass: migratedPass,
    storeSeasonCaps: migratedSeasonCaps,
    campusRushCharges: raw.campusRushCharges ?? 0,
    trophies: (raw.trophies ?? []).map((tr) =>
      tr.title.includes('Continental Meisterschale')
        ? { ...tr, title: tr.title.replace(/Continental Meisterschale/g, 'Continental Laurel Salver') }
        : tr
    ),
    hallOfFame: sanitizedHof,
    legacyMonumentLevel: raw.legacyMonumentLevel ?? 0,
    legendTrophies: raw.legendTrophies ?? 0,
    supporterPulse:
      raw.supporterPulse ??
      createInitialSupporterPulse(
        now,
        nextFacilities.commercial_plaza?.level ?? 1,
        raw.clubRecords?.currentWinStreak ?? 0
      ),
    hqDirective: raw.hqDirective ?? null,
    rivalryLedger: migratedRivalryLedger,
    doctrine: raw.doctrine ?? { unlockedPerks: [] },
    seasonHonorsArchive: raw.seasonHonorsArchive ?? [],
    inbox:
      raw.inbox && raw.inbox.length > 0
        ? raw.inbox.map((msg) => {
            const cleanBody = msg.body
              .replace(/\bRed Medical Kits?\b/gi, (m) => (m.endsWith('s') ? 'Med-Lab Packs' : 'Med-Lab Pack'))
              .replace(/\bMedical Kits?\b/gi, (m) => (m.endsWith('s') ? 'Med-Lab Packs' : 'Med-Lab Pack'))
              .replace(/\bGreen Rest Packs?\b/gi, (m) => (m.endsWith('s') ? 'Recovery Kits' : 'Recovery Kit'))
              .replace(/\bBlue Morale Packs?\b/gi, (m) => (m.endsWith('s') ? 'Morale Boosts' : 'Morale Boost'));
            return cleanBody !== msg.body ? { ...msg, body: cleanBody } : msg;
          })
        : createInitialInbox(raw.club.name, now),
    board: raw.board ?? createInitialBoard(),
    energy: raw.energy ?? createInitialEnergy(now),
    daily: migratedDaily,
    vip: migratedVip,
    pvp: raw.pvp ?? createInitialPvpRecord(),
    devFastMode: typeof raw.devFastMode === 'boolean' ? raw.devFastMode : false,
    facilities: nextFacilities,
    sports: nextSports,
    academy: sanitizedAcademy,
    transferMarket: {
      ...raw.transferMarket,
      targets: sanitizedTargets,
      incomingOffers: raw.transferMarket.incomingOffers ?? [],
      auctions: sanitizedAuctions,
    },
  };
  const synced = evaluateBoardObjectives(syncDailyState(syncEnergy(migrated, now), now));
  return synced.dilemmasResolved === undefined && !synced.activeDilemma
    ? maybeSpawnDilemma(synced, now)
    : synced;
}

export function createNewFranchise(
  input: CreateClubInput,
  now: number = Date.now(),
  rng: Rng = createRng(),
  onlineGhosts: PublicClubSnapshot[] = []
): FranchiseState {
  const club: ClubIdentity = {
    name: input.name.trim() || 'Franchise United',
    shortCode: deriveShortCode(input.name.trim() || 'Franchise United'),
    city: input.city.trim() || 'Metro City',
    primaryColor: input.primaryColor || '#0284C7',
    secondaryColor: input.secondaryColor || '#F59E0B',
    crest: input.crest ?? CLUB_PRESETS[0].crest,
    foundedAt: now,
  };

  const unlockedSports: SportId[] = [...DEFAULT_UNLOCKED_SPORTS];
  const sports: Partial<Record<SportId, SportDivisionState>> = {};

  for (const sportId of unlockedSports) {
    sports[sportId] = enrichDivision(createSportDivision(sportId, club, 1, rng, onlineGhosts));
  }

  const market = createInitialTransferMarket(unlockedSports, STARTING_PRESTIGE, now, rng);
  market.auctions = generateLiveAuctions(unlockedSports, STARTING_PRESTIGE, 0, now, rng);

  const baseState: FranchiseState = {
    schemaVersion: FRANCHISE_SCHEMA_VERSION,
    club,
    treasury: STARTING_TREASURY,
    tokens: STARTING_TOKENS,
    prestige: STARTING_PRESTIGE,
    ticketPriceTier: 'standard',
    supplies: createInitialSupplies(),
    staff: createInitialStaff(),
    staffMarket: generateStaffMarket(STARTING_PRESTIGE, rng),
    sponsorOffers: generateSponsorOffers(STARTING_PRESTIGE, 0, rng),
    seasonPass: createInitialSeasonPass(),
    trophies: [],
    hallOfFame: [],
    legacyMonumentLevel: 0,
    legendTrophies: 0,
    supporterPulse: createInitialSupporterPulse(now, 1, 0),
    hqDirective: null,
    rivalryLedger: {},
    doctrine: { unlockedPerks: [] },
    seasonHonorsArchive: [],
    inbox: createInitialInbox(club.name, now),
    board: createInitialBoard(),
    energy: createInitialEnergy(now),
    daily: createInitialDaily(now),
    vip: createInitialVip(),
    pvp: createInitialPvpRecord(),
    devFastMode: false,
    activeSportId: unlockedSports[0],
    unlockedSports,
    facilities: createInitialFacilities(),
    sponsor: createInitialSponsor(STARTING_PRESTIGE, now),
    sports,
    transferMarket: market,
    academy: {
      prospects: [],
      nextScoutingAt: now + ACADEMY_SCOUT_COOLDOWN_MS,
      matchesSinceScout: 0,
    },
    totalMatchesPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };

  baseState.academy.prospects = generateYouthProspects(baseState, now, rng);
  return maybeSpawnDilemma(baseState, now, rng);
}

export function swapLineupPlayers(
  state: FranchiseState,
  sportId: SportId,
  playerAId: string,
  playerBId: string,
  now: number = Date.now()
): FranchiseState {
  if (playerAId === playerBId) return state;
  const division = state.sports[sportId];
  if (!division) return state;

  const idxA = division.starterIds.indexOf(playerAId);
  const idxB = division.starterIds.indexOf(playerBId);
  const aIsStarter = idxA !== -1;
  const bIsStarter = idxB !== -1;
  // Bench <-> Bench has no lineup effect
  if (!aIsStarter && !bIsStarter) return state;

  const aObj = division.roster.find((a) => a.id === playerAId);
  const bObj = division.roster.find((a) => a.id === playerBId);
  if (!aObj || !bObj || aObj.onLoan || bObj.onLoan) return state;

  const nextStarterIds = [...division.starterIds];
  if (aIsStarter && bIsStarter) {
    // Starter <-> Starter: exchange their exact formation slots
    nextStarterIds[idxA] = playerBId;
    nextStarterIds[idxB] = playerAId;
  } else {
    // Starter <-> Bench: drop bench player into the exact slot vacated by the starter
    const starterIdx = aIsStarter ? idxA : idxB;
    const benchObj = aIsStarter ? bObj : aObj;
    if (isAthleteUnavailable(benchObj)) return state;
    nextStarterIds[starterIdx] = benchObj.id;
  }

  const userRating = getLineupAverageRating(division.roster, nextStarterIds);
  const nextTeams = division.teams.map((t) => (t.isUser ? { ...t, rating: userRating } : t));
  const nextDetailed = division.detailedTactics?.autoManage
    ? { ...division.detailedTactics, autoManage: false }
    : division.detailedTactics;

  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...division,
        starterIds: nextStarterIds,
        detailedTactics: nextDetailed,
        teams: nextTeams,
      },
    },
    updatedAt: now,
  };
}

export function autoPickBestLineup(
  state: FranchiseState,
  sportId: SportId,
  now: number
): FranchiseState {
  const division = state.sports[sportId];
  if (!division) return state;

  const formationId = division.detailedTactics?.formation;
  const nextStarterIds = pickBestFormationStarterIds(sportId, division.roster, formationId);
  if (nextStarterIds.length === 0) return state;

  const unchanged =
    nextStarterIds.length === division.starterIds.length &&
    nextStarterIds.every((id, i) => id === division.starterIds[i]);
  if (unchanged) return state;

  const userRating = getLineupAverageRating(division.roster, nextStarterIds);
  const nextTeams = division.teams.map((t) => (t.isUser ? { ...t, rating: userRating } : t));

  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...division,
        starterIds: nextStarterIds,
        teams: nextTeams,
      },
    },
    updatedAt: now,
  };
}

export function setDivisionTactic(
  state: FranchiseState,
  sportId: SportId,
  tactic: TacticStyle,
  now: number
): FranchiseState {
  const division = state.sports[sportId];
  if (!division) return state;

  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...division,
        tactic,
        detailedTactics: {
          ...(division.detailedTactics ?? getDefaultDetailedTactics(sportId)),
          mentality: tactic,
        },
        teams: division.teams.map((t) => (t.isUser ? { ...t, tactic } : t)),
      },
    },
    updatedAt: now,
  };
}

export function trainDivisionAthlete(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; improvedStats?: string[]; state: FranchiseState } {
  const division = state.sports[sportId];
  if (!division) return { ok: false, reason: 'Sport division not found.', state };

  const athlete = division.roster.find((a) => a.id === athleteId);
  if (!athlete) return { ok: false, reason: 'Athlete not found.', state };

  const medLabLvl = state.facilities.medical_lab?.level ?? 1;
  const directiveFx = getActiveDirectiveEffects(state, sportId);
  const res = trainAthlete(athlete, medLabLvl, now, rng, directiveFx.u21GrowthChanceBonus);
  if (!res.ok || !res.athlete) {
    return { ok: false, reason: res.reason, state };
  }

  const fitnessLvl = state.staff?.fitness_coach?.level ?? 0;
  const trainedWithCond = {
    ...res.athlete,
    condition: clamp((res.athlete.condition ?? 90) - Math.max(2, 6 - fitnessLvl), 25, 100),
    sharpness: clamp((res.athlete.sharpness ?? 75) + 5, 40, 100),
  };

  const nextRoster = division.roster.map((a) => (a.id === athleteId ? trainedWithCond : a));
  const userRating = getLineupAverageRating(nextRoster, division.starterIds);

  const nextState = addSeasonPassXp(
    recordQuestProgress(
      {
        ...state,
        sports: {
          ...state.sports,
          [sportId]: {
            ...division,
            roster: nextRoster,
            teams: division.teams.map((t) => (t.isUser ? { ...t, rating: userRating } : t)),
          },
        },
        updatedAt: now,
      },
      'train',
      1
    ),
    25
  );

  return {
    ok: true,
    improvedStats: res.improvedStats,
    state: nextState,
  };
}

export function unlockSportDivision(
  state: FranchiseState,
  sportId: SportId,
  now: number,
  rng: Rng = createRng(),
  onlineGhosts: PublicClubSnapshot[] = []
): { ok: boolean; reason?: string; state: FranchiseState } {
  const resolved = resolveCompletedUpgrades(state, now).state;
  const check = checkSportUnlock(resolved, sportId, now);
  if (!check.canUnlock) {
    return { ok: false, reason: check.reasons[0], state: resolved };
  }

  const config = getSportConfig(sportId);
  const newDivision = enrichDivision(
    createSportDivision(sportId, resolved.club, 1, rng, onlineGhosts)
  );
  const nextUnlocked = [...resolved.unlockedSports, sportId];
  const nextPrestige = resolved.prestige + 25;

  const freshTargets = generateTransferPool([sportId], nextPrestige, now, rng);

  return {
    ok: true,
    state: addSeasonPassXp(
      {
        ...resolved,
        treasury: resolved.treasury - config.unlockRequirements.cost,
        prestige: nextPrestige,
        activeSportId: sportId,
        unlockedSports: nextUnlocked,
        sponsor: syncSponsorWithPrestige(resolved.sponsor, nextPrestige),
        sports: {
          ...resolved.sports,
          [sportId]: newDivision,
        },
        transferMarket: {
          ...resolved.transferMarket,
          targets: [...freshTargets, ...resolved.transferMarket.targets].slice(0, 18),
        },
        updatedAt: now,
      },
      120
    ),
  };
}

export interface PreparedLeagueMatch {
  sportId: SportId;
  fixtureId: string;
  season: number;
  round: number;
  homeTeam: LeagueTeam;
  awayTeam: LeagueTeam;
}

export function getNextLeagueFixtureWaitMs(
  state: FranchiseState,
  sportId: SportId,
  now: number
): number {
  if (state.devFastMode) return 0;
  const div = state.sports[sportId];
  if (!div?.nextScheduledMatchAt) return 0;
  return Math.max(0, div.nextScheduledMatchAt - now);
}

/**
 * Validates daily schedule window (1 league fixture/day in retention mode; bypassable
 * with Express Token Ticket or Dev Fast Mode) and Match Energy.
 */
export function prepareNextLeagueMatch(
  state: FranchiseState,
  sportId: SportId,
  now: number,
  useExpressTokens = false
): { ok: boolean; reason?: string; prepared?: PreparedLeagueMatch; state: FranchiseState } {
  const resolved = resolveCompletedUpgrades(state, now).state;
  const division = resolved.sports[sportId];
  if (!division) {
    return { ok: false, reason: 'Division is not unlocked.', state: resolved };
  }
  if (division.pendingSeasonSummary) {
    return { ok: false, reason: 'Season complete! Start the next season first.', state: resolved };
  }

  let working = resolved;
  const waitMs = getNextLeagueFixtureWaitMs(working, sportId, now);
  if (waitMs > 0) {
    if (useExpressTokens) {
      if (working.tokens < EXPRESS_MATCH_TOKEN_COST) {
        return {
          ok: false,
          reason: `Need ${EXPRESS_MATCH_TOKEN_COST} Club Tokens to play ahead of the daily schedule.`,
          state: working,
        };
      }
      working = { ...working, tokens: working.tokens - EXPRESS_MATCH_TOKEN_COST };
    } else {
      return {
        ok: false,
        reason:
          'Next League Match is scheduled tomorrow (1/day cadence). Train tactics, play Online PvP/Scrimmages, use 15 Tokens to advance early, or enable Dev Fast Mode in Settings.',
        state: working,
      };
    }
  }

  const roundFixtures = division.fixtures.filter(
    (f) => f.round === division.currentRound && !f.played
  );
  const userTeam = division.teams.find((t) => t.isUser);
  const userFixture = roundFixtures.find(
    (f) => f.homeTeamId === userTeam?.id || f.awayTeamId === userTeam?.id
  );
  if (!userFixture || !userTeam) {
    return { ok: false, reason: 'No fixture found for current round.', state: working };
  }

  const energyCheck = consumeMatchEnergy(working, 1, now);
  if (!energyCheck.ok) {
    return { ok: false, reason: energyCheck.reason, state: energyCheck.state };
  }

  // If Division Auto-Manage is enabled, let the Head Coach rotate fatigued players & pick counter-tactics
  const autoPrepared = energyCheck.state.sports[sportId]?.detailedTactics?.autoManage
    ? applyCoachAutoManagePrep(energyCheck.state, sportId, now)
    : energyCheck.state;
  const activeDiv = autoPrepared.sports[sportId]!;
  const homeTeam = activeDiv.teams.find((t) => t.id === userFixture.homeTeamId)!;
  const awayTeam = activeDiv.teams.find((t) => t.id === userFixture.awayTeamId)!;

  return {
    ok: true,
    state: autoPrepared,
    prepared: {
      sportId,
      fixtureId: userFixture.id,
      season: activeDiv.season,
      round: activeDiv.currentRound,
      homeTeam,
      awayTeam,
    },
  };
}

export function commitLeagueMatchResult(
  state: FranchiseState,
  sportId: SportId,
  fixtureId: string,
  matchResult: MatchResult,
  now: number,
  seed?: number
): FranchiseState {
  const division = state.sports[sportId];
  if (!division) return state;

  const rng = createRng(seed ? seed + 7919 : undefined);

  const nextFixtures = division.fixtures.map((fix) => {
    if (fix.id === fixtureId) {
      return {
        ...fix,
        played: true,
        homeScore: matchResult.homeScore,
        awayScore: matchResult.awayScore,
      };
    }
    if (fix.round === division.currentRound && !fix.played) {
      const aiHome = division.teams.find((t) => t.id === fix.homeTeamId)!;
      const aiAway = division.teams.find((t) => t.id === fix.awayTeamId)!;
      const score = simulateAiScoreline(sportId, aiHome, aiAway, rng);
      return {
        ...fix,
        played: true,
        homeScore: score.homeScore,
        awayScore: score.awayScore,
      };
    }
    return fix;
  });

  const medLabLvl = state.facilities.medical_lab?.level ?? 1;
  const medCoachLvl = state.staff?.medical_coach?.level ?? 0;
  const fitCoachLvl = state.staff?.fitness_coach?.level ?? 0;
  const coachLvl = Math.max(state.staff?.head_coach?.level ?? 0, state.staff?.tactician?.level ?? 0);
  const directiveFx = getActiveDirectiveEffects(state, sportId);
  const userScore = matchResult.userIsHome ? matchResult.homeScore : matchResult.awayScore;
  const oppScore = matchResult.userIsHome ? matchResult.awayScore : matchResult.homeScore;
  const teamWon = userScore > oppScore;
  const teamLost = userScore < oppScore;
  const outcome: 'win' | 'draw' | 'loss' = teamWon ? 'win' : teamLost ? 'loss' : 'draw';
  const resultMoraleShift = teamWon ? 4 : userScore === oppScore ? 1 : -3;
  const recoveryBoost = Math.floor(medLabLvl * 0.8 + medCoachLvl * 0.7);
  const medicalCondBonus = Math.min(8, medCoachLvl * 2 + fitCoachLvl) + directiveFx.extraConditionRecovery;

  const ratingMap = new Map(
    (matchResult.playerRatings ?? []).map((r) => [r.athleteId, r])
  );
  const newTransferRequesters: string[] = [];
  const nextRoster = division.roster.map((a) => {
    const pr = ratingMap.get(a.id);
    const played = division.starterIds.includes(a.id) || Boolean(pr);
    const baseDrain = a.specialAbility === 'iron_lungs' ? -7 : -12;
    const condDelta = played
      ? Math.min(-2, baseDrain + Math.floor(medicalCondBonus * 0.5))
      : 6 + medicalCondBonus;
    const prevStats = a.seasonStats ?? {
      matches: 0,
      goalsOrPoints: 0,
      stops: 0,
      ratingSum: 0,
      motm: 0,
    };
    const prevCareer = a.careerStats ?? {
      appearances: prevStats.matches,
      goalsOrPoints: prevStats.goalsOrPoints,
      assists: 0,
      trophies: 0,
      seasonsAtClub: 1,
    };
    const inferredAssist = pr && pr.rating >= 7.6 && pr.goalsOrPoints === 0 ? 1 : 0;
    // Youth Academy HQ Directive: U21 players who feature earn bonus match development progress
    let u21BoostPatch: Partial<typeof a> = {};
    if (
      played &&
      a.age <= 21 &&
      directiveFx.u21GrowthChanceBonus > 0 &&
      a.overall < a.potential &&
      rng.chance(clamp(directiveFx.u21GrowthChanceBonus * 0.85, 0.15, 0.55))
    ) {
      const focusKey = a.trainingFocus ?? 'attack';
      const curVal = a[focusKey] ?? a.overall;
      const bumped = clamp(curVal + 1, 35, Math.min(99, a.potential));
      if (bumped > curVal) {
        const nextOvr = clamp(Math.round(a.overall + 0.35), a.overall, a.potential);
        u21BoostPatch = {
          [focusKey]: bumped,
          overall: nextOvr,
        };
      }
    }
    const baseUpdated = {
      ...a,
      ...u21BoostPatch,
      morale: clamp(a.morale + resultMoraleShift + recoveryBoost, 40, 100),
      condition: clamp((a.condition ?? 90) + condDelta, 25, 100),
      seasonStats: pr
        ? {
            matches: prevStats.matches + 1,
            goalsOrPoints: prevStats.goalsOrPoints + pr.goalsOrPoints,
            stops: prevStats.stops + pr.stops,
            ratingSum: Math.round((prevStats.ratingSum + pr.rating) * 10) / 10,
            motm: prevStats.motm + (pr.isMotm ? 1 : 0),
          }
        : a.seasonStats,
      careerStats: played
        ? {
            appearances: prevCareer.appearances + 1,
            goalsOrPoints: prevCareer.goalsOrPoints + (pr?.goalsOrPoints ?? 0),
            assists: prevCareer.assists + inferredAssist,
            trophies: prevCareer.trophies,
            seasonsAtClub: Math.max(1, prevCareer.seasonsAtClub),
          }
        : prevCareer,
    };

    const formSat = updateAthleteFormAndSatisfaction(baseUpdated, {
      played,
      matchRating: pr?.rating,
      teamWon,
      teamLost,
      coachLevel: coachLvl,
    });
    if (formSat.newTransferRequest) {
      newTransferRequesters.push(a.name);
    }
    return formSat.athlete;
  });

  const availabilityRes = applyPostMatchAvailability(
    nextRoster,
    division.starterIds,
    matchResult,
    medLabLvl,
    medCoachLvl,
    rng
  );

  const maxRound = Math.max(...nextFixtures.map((f) => f.round));
  const seasonCompleted = division.currentRound >= maxRound;

  // Decay training prep slightly after each match so daily prep stays meaningful
  const prevPrep = division.prep ?? createInitialPrep();
  const nextPrep = {
    ...prevPrep,
    attackBonus: Math.max(0, prevPrep.attackBonus - 2),
    defenseBonus: Math.max(0, prevPrep.defenseBonus - 2),
    controlBonus: Math.max(0, prevPrep.controlBonus - 2),
    conditionBonus: Math.max(0, prevPrep.conditionBonus - 2),
  };

  const updatedDivision: SportDivisionState = {
    ...division,
    currentRound: seasonCompleted ? division.currentRound : division.currentRound + 1,
    nextScheduledMatchAt: seasonCompleted ? undefined : now + DAILY_LEAGUE_COOLDOWN_MS,
    secretCampActive: false,
    prep: nextPrep,
    roster: availabilityRes.roster,
    starterIds: availabilityRes.starterIds,
    fixtures: nextFixtures,
    lastMatchResult: matchResult,
    pendingSeasonSummary: null,
  };

  let nextTrophies = state.trophies ?? [];
  let seasonSponsorClauseCash = 0;
  if (seasonCompleted) {
    const summary = buildSeasonSummary(updatedDivision, now);
    updatedDivision.pendingSeasonSummary = summary;
    // Evaluate end-of-season sponsor clauses (Top-3 finish bonus / Bottom-2 penalty)
    for (const cl of state.sponsor.clauses ?? []) {
      if (cl.kind === 'top_3_finish' && summary.userRank <= 3) {
        seasonSponsorClauseCash += cl.amount;
      } else if (cl.kind === 'bottom_2_penalty' && summary.userRank >= division.teams.length - 1) {
        seasonSponsorClauseCash += cl.amount;
      }
    }
    if (summary.userRank === 1) {
      nextTrophies = [
        {
          id: createId('trp', rng),
          title: `${getSportConfig(sportId).shortName} Tier ${division.divisionTier} Champion`,
          sportId,
          kind: 'league',
          tier: division.divisionTier,
          season: division.season,
          wonAt: now,
        },
        ...nextTrophies,
      ];
    }
  }

  const nextRecords = updateClubRecordsFromMatch(state, matchResult);
  const oppTeam = matchResult.userIsHome
    ? division.teams.find((t) => t.name === matchResult.awayTeamName)
    : division.teams.find((t) => t.name === matchResult.homeTeamName);
  const oppName = matchResult.userIsHome ? matchResult.awayTeamName : matchResult.homeTeamName;
  const preMatchGrudge = detectCrossSportGrudge(state, oppName, sportId);
  const avengedGrudge = preMatchGrudge.active && teamWon;

  const pulseRes = applyMatchToSupporterPulse(state, {
    sportId,
    outcome,
    userIsHome: matchResult.userIsHome,
    isDerby: Boolean(matchResult.isDerby || avengedGrudge),
    isCupWin: false,
    newWinStreak: nextRecords.currentWinStreak,
    now,
  });

  const nextRivalryLedger = recordRivalryMatch(state, {
    opponentName: oppName,
    opponentShortCode: oppTeam?.shortCode ?? deriveClubShortCode(oppName),
    opponentColor: oppTeam?.primaryColor ?? '#64748B',
    sportId,
    userScore,
    oppScore,
    now,
  });

  const doctrineFx = getDoctrineEffects(state.doctrine);
  updatedDivision.unitSync = advanceDivisionUnitSync(
    updatedDivision,
    doctrineFx.unitSyncGrowthMul
  );

  const clauseEval = evaluateSponsorMatchClauses(
    state.sponsor,
    outcome,
    oppScore,
    sportId,
    nextRecords.currentWinStreak
  );
  const extraClauseCash = clauseEval.bonusCash - (state.sponsor.basePerMatch ?? 0) + seasonSponsorClauseCash;

  const nextTreasury = Math.max(0, state.treasury + matchResult.financials.netProfit + extraClauseCash);
  const nextPrestige = state.prestige + matchResult.financials.prestigeDelta;
  const nextSponsor = {
    ...syncSponsorWithPrestige(clauseEval.nextSponsor, nextPrestige),
    matchesSinceClaim: state.sponsor.matchesSinceClaim + 1,
  };
  const nextSponsorOffers =
    nextSponsor.matchesRemaining === 0
      ? generateSponsorOffers(nextPrestige, state.staff?.commercial_dir?.level ?? 0, rng)
      : state.sponsorOffers;

  const board = state.board ?? createInitialBoard();
  const boardDelta = teamWon ? 3 : userScore === oppScore ? 0 : -4;
  const nextBoard = {
    ...board,
    confidence: clamp(board.confidence + boardDelta, 15, 100),
  };

  updatedDivision.cohesion = clamp(
    (division.cohesion ?? 68) + (userScore >= oppScore ? 2 : 1) + directiveFx.extraCohesionGain,
    30,
    100
  );

  const committed: FranchiseState = {
    ...state,
    treasury: nextTreasury,
    prestige: nextPrestige,
    trophies: nextTrophies,
    clubRecords: nextRecords,
    supporterPulse: pulseRes.pulse,
    rivalryLedger: nextRivalryLedger,
    board: nextBoard,
    sponsor: nextSponsor,
    sponsorOffers: nextSponsorOffers,
    sports: {
      ...state.sports,
      [sportId]: updatedDivision,
    },
    academy: {
      ...state.academy,
      matchesSinceScout: state.academy.matchesSinceScout + 1,
    },
    totalMatchesPlayed: state.totalMatchesPlayed + 1,
    updatedAt: now,
  };

  const clauseNote =
    clauseEval.triggeredLabels.length > 0 ? ` · ${clauseEval.triggeredLabels.join(' · ')}` : '';
  const grudgeNote = avengedGrudge
    ? ` · Cross-Sport Grudge avenged vs ${oppName}!`
    : '';
  const surgeNote = pulseRes.triggeredSurge
    ? ' · 24h Society Surge active across all other club divisions!'
    : '';
  let withInbox = pushInboxMessage(committed, {
    category: 'match',
    sender: `${getSportConfig(sportId).shortName} Match Report`,
    subject: `${matchResult.homeTeamName} ${matchResult.homeScore}–${matchResult.awayScore} ${matchResult.awayTeamName}`,
    body: `Gate attendance: ${matchResult.financials.attendance.toLocaleString()} · Net gate: €${matchResult.financials.netProfit.toLocaleString()} · Board Confidence: ${nextBoard.confidence}%${clauseNote}${grudgeNote}${surgeNote}.`,
    timestamp: now,
  });

  for (const alertBody of availabilityRes.alerts.slice(0, 2)) {
    withInbox = pushInboxMessage(withInbox, {
      category: 'match',
      sender: `${getSportConfig(sportId).shortName} Medical & Discipline`,
      subject: alertBody.startsWith('Medical') ? 'Squad Injury Report' : 'Disciplinary Suspension',
      body: alertBody,
      timestamp: now,
    });
  }

  for (const playerName of newTransferRequesters.slice(0, 2)) {
    withInbox = pushInboxMessage(withInbox, {
      category: 'transfer',
      sender: 'Dressing Room Alert',
      subject: `Transfer Request: ${playerName} is Unsettled`,
      body: `${playerName} is unhappy with playing time or club setup and has handed in a Transfer Request! Open their Player Dossier to resolve it via 1-on-1 Praise / New Contract, or cash in via Transfers → Transfer List.`,
      timestamp: now,
    });
  }

  const withBids = generateIncomingOffersForListedPlayers(withInbox, now, rng);
  const afterProgress = evaluateBoardObjectives(
    addSeasonPassXp(recordQuestProgress(withBids, 'match', 1), 75)
  );
  return maybeSpawnDilemma(consumeDilemmaMatchBuff(afterProgress), now, rng);
}

/**
 * Pure single-call match play (used by unit tests & quick matchday sim).
 */
export function playNextMatch(
  state: FranchiseState,
  sportId: SportId,
  now: number,
  seed?: number,
  ignoreConstraints = true
): { ok: boolean; reason?: string; match?: MatchResult; state: FranchiseState } {
  const prepState = ignoreConstraints ? { ...state, devFastMode: true } : state;
  const prep = prepareNextLeagueMatch(prepState, sportId, now);
  if (!prep.ok || !prep.prepared) {
    return { ok: false, reason: prep.reason, state };
  }

  const matchResult = simulateMatch({
    state: prep.state,
    sportId,
    mode: 'league',
    season: prep.prepared.season,
    round: prep.prepared.round,
    homeTeam: prep.prepared.homeTeam,
    awayTeam: prep.prepared.awayTeam,
    now,
    seed,
  });

  const nextState = commitLeagueMatchResult(
    ignoreConstraints ? { ...prep.state, devFastMode: state.devFastMode } : prep.state,
    sportId,
    prep.prepared.fixtureId,
    matchResult,
    now,
    seed
  );

  return { ok: true, match: matchResult, state: nextState };
}

export function playFullClubMatchday(
  state: FranchiseState,
  now: number
): { results: MatchResult[]; state: FranchiseState } {
  let working = state;
  const results: MatchResult[] = [];

  for (const sportId of working.unlockedSports) {
    const res = playNextMatch(working, sportId, now, undefined, false);
    if (res.ok && res.match) {
      working = res.state;
      results.push(res.match);
    }
  }

  return { results, state: working };
}
