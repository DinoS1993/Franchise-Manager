import { getSportConfig, SPORT_ORDER } from '../data/sports';
import type { FranchiseState, SportId, TrophyEntry } from '../types/game';

export type TrophyCategory = 'league' | 'cup' | 'legend';

export interface TrophyMuseumSpec {
  id: string;
  category: TrophyCategory;
  sportId: SportId | 'pvp';
  sportLabel: string;
  accentColor: string;
  officialName: string;
  competitionLabel: string;
  imageUrl: string;
  materials: string;
  dimensions: string;
  weightKg: string;
  dynastyPointsLabel: string;
  craftsmanshipLore: string;
  unlockRequirement: string;
}

export interface TrophyCabinetSlot {
  spec: TrophyMuseumSpec;
  wonCount: number;
  unlocked: boolean;
  records: TrophyEntry[];
  latestSeason: number | null;
  highestTier: number | null;
}

const LEAGUE_TROPHY_META: Record<
  SportId,
  {
    officialName: string;
    imageUrl: string;
    materials: string;
    dimensions: string;
    weightKg: string;
    lore: string;
  }
> = {
  football: {
    officialName: 'European Crown Chalice',
    imageUrl: '/assets/trophies/trophy_football.jpg',
    materials: '24k Brushed Gold, Emerald Enamel & Black Obsidian',
    dimensions: '62 cm tall · 34 cm span',
    weightKg: '11.4 kg',
    lore: 'Hand-chased geometric football relief wrapped by twin sculpted laurel wings and anchored by an emerald collar ring.',
  },
  basketball: {
    officialName: 'Apex Court Trophy',
    imageUrl: '/assets/trophies/trophy_basketball.jpg',
    materials: 'Satin 24k Gold, Braided Brass Rim & Black Marble',
    dimensions: '58 cm tall · 29 cm span',
    weightKg: '9.4 kg',
    lore: 'A sculpted brushed-gold basketball poised atop a tilted championship rim and finely braided metallic net rising from a stepped black marble pedestal.',
  },
  womens_football: {
    officialName: 'Nova Crystal Crown',
    imageUrl: '/assets/trophies/trophy_womens_football.jpg',
    materials: 'Brushed Rose Gold, Mirror Silver & Faceted Crystal',
    dimensions: '56 cm tall · 25 cm span',
    weightKg: '8.8 kg',
    lore: 'Four symmetrical faceted rose-gold and silver petal-pillars rising from stepped black marble to cradle a diamond-cut crystal football.',
  },
  volleyball: {
    officialName: 'Sunburst Winged Orb',
    imageUrl: '/assets/trophies/trophy_volleyball.jpg',
    materials: 'Brushed Titanium, 24k Gold & Mother-of-Pearl',
    dimensions: '56 cm tall · 31 cm span',
    weightKg: '7.8 kg',
    lore: 'Fluted titanium-and-gold column opening into feathered golden wings that elevate a precision-panelled pearl volleyball.',
  },
  handball: {
    officialName: 'Continental Laurel Salver',
    imageUrl: '/assets/trophies/trophy_handball.jpg',
    materials: 'Hammered Sterling Silver, Gold Filigree & Cyan Enamel',
    dimensions: '52 cm diameter · 6 cm depth',
    weightKg: '10.8 kg',
    lore: 'Monumental European championship shield-salver ringed with raised golden laurels, turquoise enamel inlays, and a royal crown centerpiece.',
  },
  water_polo: {
    officialName: 'Sapphire Wave Crest',
    imageUrl: '/assets/trophies/trophy_water_polo.jpg',
    materials: 'Optical Aqua Crystal, Sterling Silver & 24k Crown',
    dimensions: '55 cm tall · 28 cm span',
    weightKg: '12.1 kg',
    lore: 'Hand-blown translucent aqua crystal wave crest wrapping a mirror-silver water polo sphere topped by a sculpted sovereign crown.',
  },
  tennis: {
    officialName: 'Sovereign Court Trophy',
    imageUrl: '/assets/trophies/trophy_tennis.jpg',
    materials: 'Satin 24k Gold, Bright Platinum & Stepped Marble',
    dimensions: '54 cm tall · 28 cm span',
    weightKg: '8.6 kg',
    lore: 'Twin sweeping architectural gold-and-platinum arches cradling a faceted golden tennis sphere beneath a sculpted championship star apex.',
  },
  ice_hockey: {
    officialName: 'Glacier Spire Trophy',
    imageUrl: '/assets/trophies/trophy_ice_hockey.jpg',
    materials: 'Brushed Chrome Silver, Frosted Ice Crystal & Dark Titanium',
    dimensions: '64 cm tall · 28 cm span',
    weightKg: '13.2 kg',
    lore: 'Twin brushed-silver blade pillars rising from black marble to frame a frosted ice-blue faceted crystal obelisk inlaid with a dark titanium puck.',
  },
};

export const LEGEND_TROPHY_SPEC: TrophyMuseumSpec = {
  id: 'pvp_legend',
  category: 'legend',
  sportId: 'pvp',
  sportLabel: 'PvP Arena',
  accentColor: '#38BDF8',
  officialName: 'Sovereign Sapphire Prism',
  competitionLabel: 'Legends League Trophy',
  imageUrl: '/assets/trophies/trophy_legend.jpg',
  materials: 'Faceted Cobalt Sapphire Crystal, 24k Royal Cage & Obsidian',
  dimensions: '66 cm tall · 36 cm wing span',
  weightKg: '14.0 kg',
  dynastyPointsLabel: '+2 Dynasty Pts / banked trophy',
  craftsmanshipLore:
    'A monumental faceted cobalt-sapphire prism locked inside a crowned 24k gold filigree cage—forged for clubs who transcend 1,200 PvP ELO.',
  unlockRequirement:
    'Reach 1,225+ PvP ELO and trigger Legends League Reset to bank permanent Legend Trophies.',
};

export const TROPHY_MUSEUM_CATALOG: TrophyMuseumSpec[] = [
  ...SPORT_ORDER.map((sportId): TrophyMuseumSpec => {
    const cfg = getSportConfig(sportId);
    const meta = LEAGUE_TROPHY_META[sportId];
    return {
      id: `league_${sportId}`,
      category: 'league',
      sportId,
      sportLabel: cfg.shortName,
      accentColor: cfg.accentColor,
      officialName: meta.officialName,
      competitionLabel: `${cfg.shortName} League Championship`,
      imageUrl: meta.imageUrl,
      materials: meta.materials,
      dimensions: meta.dimensions,
      weightKg: meta.weightKg,
      dynastyPointsLabel: '+350 Dynasty Pts',
      craftsmanshipLore: meta.lore,
      unlockRequirement: `Finish #1 after 22 rounds in ${cfg.name} League (any Division Tier).`,
    };
  }),
  ...SPORT_ORDER.map((sportId): TrophyMuseumSpec => {
    const cfg = getSportConfig(sportId);
    return {
      id: `cup_${sportId}`,
      category: 'cup',
      sportId,
      sportLabel: cfg.shortName,
      accentColor: cfg.accentColor,
      officialName: `${cfg.shortName} Winged Knockout Cup`,
      competitionLabel: `${cfg.shortName} Division Cup`,
      imageUrl: '/assets/trophies/trophy_knockout_cup.jpg',
      materials: 'Brushed Platinum, 24k Gold Trim & Diamond-Cut Crystal Core',
      dimensions: '49 cm tall · 36 cm wing span',
      weightKg: '7.4 kg',
      dynastyPointsLabel: '+350 Dynasty Pts',
      craftsmanshipLore: `Sculptural winged platinum knockout chalice with a prism-cut crystal stem and ${cfg.shortName} engraved division collar.`,
      unlockRequirement: `Win QF → SF → Final in the 8-team ${cfg.shortName} Division Knockout Cup.`,
    };
  }),
  LEGEND_TROPHY_SPEC,
];

export function isCupTrophyEntry(entry: TrophyEntry): boolean {
  if (entry.kind === 'cup') return true;
  if (entry.kind === 'league') return false;
  return /\bcup\b/i.test(entry.title);
}

export function extractTrophyTier(entry: TrophyEntry): number | null {
  if (typeof entry.tier === 'number') return entry.tier;
  const match = entry.title.match(/Tier\s+(\d+)/i);
  return match ? Number(match[1]) : null;
}

export function getTrophySpecForEntry(entry: TrophyEntry): TrophyMuseumSpec {
  if (entry.sportId === 'club') return LEGEND_TROPHY_SPEC;
  const cat: TrophyCategory = isCupTrophyEntry(entry) ? 'cup' : 'league';
  const targetId = `${cat}_${entry.sportId}`;
  return (
    TROPHY_MUSEUM_CATALOG.find((s) => s.id === targetId) ?? TROPHY_MUSEUM_CATALOG[0]
  );
}

export function buildTrophyCabinetSlots(state: FranchiseState): TrophyCabinetSlot[] {
  const won = state.trophies ?? [];
  const legendCount = state.legendTrophies ?? 0;

  return TROPHY_MUSEUM_CATALOG.map((spec) => {
    if (spec.category === 'legend') {
      return {
        spec,
        wonCount: legendCount,
        unlocked: legendCount > 0,
        records: [],
        latestSeason: null,
        highestTier: null,
      };
    }

    const matching = won.filter((entry) => {
      if (entry.sportId !== spec.sportId) return false;
      const isCup = isCupTrophyEntry(entry);
      return spec.category === 'cup' ? isCup : !isCup;
    });

    const latestSeason =
      matching.length > 0 ? Math.max(...matching.map((m) => m.season)) : null;
    const tiers = matching
      .map((m) => extractTrophyTier(m))
      .filter((t): t is number => t !== null);
    const highestTier = tiers.length > 0 ? Math.max(...tiers) : null;

    return {
      spec,
      wonCount: matching.length,
      unlocked: matching.length > 0,
      records: matching,
      latestSeason,
      highestTier,
    };
  });
}
