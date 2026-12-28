import type { FacilityId, SportId } from '../types/game';

export interface VenueBackdropSpec {
  imageUrl: string;
  overlayGradient: string;
  filterCss: string;
  venueLabel: string;
}

/**
 * Returns the dedicated championship arena / debut stage photography for each sport.
 * Used across Trophy Lift 3D, Signing 3D Act 3 (Arena Debut), and Match / Lobby headers.
 */
export function getCeremonyVenueBackdrop(sportId: SportId | 'pvp'): string {
  switch (sportId) {
    case 'football':
    case 'womens_football':
      return '/assets/venues/ceremony_football.jpg';
    case 'basketball':
      return '/assets/venues/ceremony_basketball.jpg';
    case 'ice_hockey':
      return '/assets/venues/ceremony_hockey.jpg';
    case 'water_polo':
      return '/assets/venues/ceremony_waterpolo.jpg';
    case 'handball':
    case 'volleyball':
      return '/assets/venues/ceremony_indoor_court.jpg';
    case 'tennis':
      return '/assets/venues/ceremony_tennis.jpg';
    case 'pvp':
      return '/assets/venues/ceremony_legend.jpg';
  }
}

/**
 * Returns the horizon-cropped photorealistic stadium/arena stands & crowd texture
 * (strictly above the playing-surface horizon) mounted behind 3D LED ad-boards in
 * Trophy Lift, Signing Act 3, and Live 3D Match Engine.
 */
export function getVenueStandsTexture(sportId: SportId | 'pvp'): string {
  switch (sportId) {
    case 'football':
    case 'womens_football':
      return '/assets/venues/stands_football.jpg';
    case 'basketball':
      return '/assets/venues/stands_basketball.jpg';
    case 'ice_hockey':
      return '/assets/venues/stands_hockey.jpg';
    case 'water_polo':
      return '/assets/venues/stands_waterpolo.jpg';
    case 'handball':
    case 'volleyball':
      return '/assets/venues/stands_indoor_court.jpg';
    case 'tennis':
      return '/assets/venues/stands_tennis.jpg';
    case 'pvp':
      return '/assets/venues/stands_legend.jpg';
  }
}

/**
 * Returns the architectural progression image for a facility based on its visual tier
 * (Early Tier 0-II vs. Elite/Iconic Tier III-IV).
 */
export function getFacilityProgressionImage(facilityId: FacilityId, tier: number): string {
  const stageSlug = tier >= 3 ? 'elite' : 'early';
  return `/assets/facilities/${facilityId}_${stageSlug}.jpg`;
}

/**
 * Maps every sport to dedicated photorealistic venue photography with tailored broadcast lighting grades.
 */
export function getSportVenueBackdrop(sportId: SportId): VenueBackdropSpec {
  switch (sportId) {
    case 'football':
    case 'womens_football':
      return {
        imageUrl: '/assets/venues/ceremony_football.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(2,6,23,0.42) 0%, rgba(2,6,23,0.78) 100%)',
        filterCss: 'contrast(1.06) saturate(1.08)',
        venueLabel: 'Main Championship Stadium · Floodlit Night',
      };
    case 'basketball':
      return {
        imageUrl: '/assets/venues/ceremony_basketball.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(15,23,42,0.40) 0%, rgba(2,6,23,0.80) 100%)',
        filterCss: 'contrast(1.06) saturate(1.08)',
        venueLabel: 'Multi-Purpose Indoor Arena · Hardwood',
      };
    case 'handball':
    case 'volleyball':
      return {
        imageUrl: '/assets/venues/ceremony_indoor_court.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(14,116,144,0.26) 0%, rgba(2,6,23,0.82) 100%)',
        filterCss: 'contrast(1.06) saturate(1.08)',
        venueLabel:
          sportId === 'volleyball'
            ? 'Indoor Arena · Pro Championship Court'
            : 'Indoor Arena · Pro Handball Court',
      };
    case 'water_polo':
      return {
        imageUrl: '/assets/venues/ceremony_waterpolo.jpg',
        overlayGradient:
          'linear-gradient(180deg, rgba(3,105,161,0.34) 0%, rgba(2,132,199,0.22) 50%, rgba(2,6,23,0.84) 100%)',
        filterCss: 'contrast(1.06) saturate(1.1)',
        venueLabel: 'Championship Aquatic Center · Competition Pool',
      };
    case 'ice_hockey':
      return {
        imageUrl: '/assets/venues/ceremony_hockey.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(56,189,248,0.22) 0%, rgba(15,23,42,0.82) 100%)',
        filterCss: 'contrast(1.08) saturate(1.02)',
        venueLabel: 'Ice Arena · Championship Rink',
      };
    case 'tennis':
      return {
        imageUrl: '/assets/venues/ceremony_tennis.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(30,58,138,0.34) 0%, rgba(2,6,23,0.82) 100%)',
        filterCss: 'contrast(1.06) saturate(1.08)',
        venueLabel: 'Major Open Tennis Center · Show Court',
      };
  }
}

const FACILITY_VENUE_LABELS: Record<FacilityId, string> = {
  stadium: 'Main Championship Stadium · Floodlit Bowl',
  arena: 'Multi-Purpose Indoor Arena · Hardwood & Ice',
  aquatic_center: 'Championship Aquatic Center · Competition Pool',
  tennis_center: 'Major Open Tennis Center · Show Court',
  youth_academy: 'Elite Multi-Sport Youth Academy Complex',
  medical_lab: 'Sports Science & Cryotherapy Lab',
  commercial_plaza: 'Club Megastore, Broadcast Studio & Museum',
  analytics_hub: 'Pro Video Scouting & Data Science Center',
};

/**
 * Maps all 8 Campus facilities to dedicated Early (Tier 0-II) vs Elite (Tier III-IV) architectural imagery,
 * graded cleanly by facility visual evolution tier (0 = blueprint plot -> 4 = golden iconic landmark).
 */
export function getFacilityBackdrop(
  facilityId: FacilityId,
  tier?: number,
  clubPrimary = '#0EA5E9'
): VenueBackdropSpec {
  const effectiveTier = tier ?? 3;
  const base: VenueBackdropSpec = {
    imageUrl: getFacilityProgressionImage(facilityId, effectiveTier),
    overlayGradient: 'linear-gradient(180deg, rgba(2,6,23,0.34) 0%, rgba(2,6,23,0.84) 100%)',
    filterCss: 'contrast(1.05) saturate(1.08)',
    venueLabel: FACILITY_VENUE_LABELS[facilityId],
  };

  if (tier === undefined) return base;
  if (tier === 0) {
    return {
      ...base,
      filterCss: 'grayscale(0.92) brightness(0.46) contrast(1.18)',
      overlayGradient:
        'linear-gradient(135deg, rgba(15,23,42,0.82) 0%, rgba(30,58,138,0.45) 55%, rgba(2,6,23,0.94) 100%)',
    };
  }
  if (tier === 1) {
    return {
      ...base,
      filterCss: 'contrast(1.04) brightness(0.84) saturate(0.86)',
      overlayGradient:
        'linear-gradient(180deg, rgba(15,23,42,0.42) 0%, rgba(2,6,23,0.84) 100%)',
    };
  }
  if (tier === 2) {
    return {
      ...base,
      filterCss: 'contrast(1.06) brightness(0.98) saturate(1.06)',
    };
  }
  if (tier === 3) {
    return {
      ...base,
      filterCss: 'contrast(1.08) brightness(1.06) saturate(1.18)',
      overlayGradient: `linear-gradient(135deg, ${clubPrimary}42 0%, rgba(2,6,23,0.28) 45%, rgba(2,6,23,0.86) 100%)`,
    };
  }
  return {
    ...base,
    filterCss: 'contrast(1.10) brightness(1.12) saturate(1.25)',
    overlayGradient:
      'linear-gradient(135deg, rgba(251,191,36,0.40) 0%, rgba(245,158,11,0.14) 40%, rgba(2,6,23,0.86) 100%)',
  };
}
