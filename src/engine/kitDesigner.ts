import type {
  ClubIdentity,
  ClubKitPattern,
  ClubKitsConfig,
  FranchiseState,
} from '../types/game';

export const KIT_PATTERNS: { id: ClubKitPattern; label: string }[] = [
  { id: 'solid', label: 'Classic Solid' },
  { id: 'stripes', label: 'Vertical Stripes' },
  { id: 'hoops', label: 'Horizontal Hoops' },
  { id: 'sash', label: 'Diagonal Sash' },
  { id: 'chevron', label: 'Victory Chevron' },
];

export const KIT_COLOR_SWATCHES: string[] = [
  '#0284C7',
  '#10B981',
  '#DC2626',
  '#F59E0B',
  '#7C3AED',
  '#EC4899',
  '#0F172A',
  '#F8FAFC',
  '#06B6D4',
  '#EA580C',
];

export function getResolvedClubKits(club: ClubIdentity): ClubKitsConfig {
  if (club.kits) return club.kits;
  return {
    home: {
      primary: club.primaryColor || '#0284C7',
      secondary: club.secondaryColor || '#F59E0B',
      accent: '#F8FAFC',
      pattern: 'stripes',
    },
    away: {
      primary: '#F8FAFC',
      secondary: club.primaryColor || '#0284C7',
      accent: club.secondaryColor || '#F59E0B',
      pattern: 'sash',
    },
    sponsorText: `${club.shortCode} AIR`,
  };
}

export function updateClubKits(
  state: FranchiseState,
  kits: ClubKitsConfig,
  now: number
): FranchiseState {
  const cleanSponsor = kits.sponsorText.trim().slice(0, 14) || state.club.shortCode;
  const nextKits: ClubKitsConfig = {
    home: { ...kits.home },
    away: { ...kits.away },
    sponsorText: cleanSponsor,
  };

  // Keep user team primaryColor synced across all unlocked sport divisions
  const nextSports: FranchiseState['sports'] = { ...state.sports };
  for (const sid of state.unlockedSports) {
    const div = nextSports[sid];
    if (!div) continue;
    nextSports[sid] = {
      ...div,
      teams: div.teams.map((t) =>
        t.isUser ? { ...t, primaryColor: nextKits.home.primary } : t
      ),
    };
  }

  return {
    ...state,
    club: {
      ...state.club,
      primaryColor: nextKits.home.primary,
      secondaryColor: nextKits.home.secondary,
      kits: nextKits,
    },
    sports: nextSports,
    updatedAt: now,
  };
}
