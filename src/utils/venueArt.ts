import type { FacilityId, SportId } from '../types/game';

export interface VenueBackdropSpec {
  imageUrl: string;
  overlayGradient: string;
  filterCss: string;
  venueLabel: string;
}

/**
 * Maps every sport to photorealistic venue photography with tailored broadcast lighting grades.
 */
export function getSportVenueBackdrop(sportId: SportId): VenueBackdropSpec {
  switch (sportId) {
    case 'football':
    case 'womens_football':
      return {
        imageUrl: '/assets/venues/stadium.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(2,6,23,0.45) 0%, rgba(2,6,23,0.78) 100%)',
        filterCss: 'contrast(1.06) saturate(1.08)',
        venueLabel: 'Main Championship Stadium · Floodlit Night',
      };
    case 'basketball':
      return {
        imageUrl: '/assets/venues/arena.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(15,23,42,0.42) 0%, rgba(2,6,23,0.8) 100%)',
        filterCss: 'contrast(1.06) saturate(1.08)',
        venueLabel: 'Multi-Purpose Indoor Arena · Hardwood',
      };
    case 'handball':
    case 'volleyball':
      return {
        imageUrl: '/assets/venues/arena.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(14,116,144,0.35) 0%, rgba(2,6,23,0.82) 100%)',
        filterCss: 'contrast(1.08) hue-rotate(-14deg) saturate(1.1)',
        venueLabel: sportId === 'volleyball' ? 'Indoor Arena · Taraflex Championship Court' : 'Indoor Arena · Pro Handball Court',
      };
    case 'water_polo':
      return {
        imageUrl: '/assets/venues/arena.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(3,105,161,0.52) 0%, rgba(2,132,199,0.38) 50%, rgba(2,6,23,0.85) 100%)',
        filterCss: 'contrast(1.1) hue-rotate(155deg) saturate(1.25)',
        venueLabel: 'Olympic Aquatic Center · Competition Pool',
      };
    case 'ice_hockey':
      return {
        imageUrl: '/assets/venues/arena.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(56,189,248,0.28) 0%, rgba(15,23,42,0.82) 100%)',
        filterCss: 'contrast(1.12) saturate(0.55) brightness(1.05)',
        venueLabel: 'Ice Arena · Championship Rink',
      };
    case 'tennis':
      return {
        imageUrl: '/assets/venues/stadium.jpg',
        overlayGradient: 'linear-gradient(180deg, rgba(30,58,138,0.45) 0%, rgba(2,6,23,0.82) 100%)',
        filterCss: 'contrast(1.06) hue-rotate(42deg) saturate(1.12)',
        venueLabel: 'Grand Slam Tennis Center · Show Court',
      };
  }
}

/**
 * Maps all 8 Campus facilities to photorealistic architectural photography banners,
 * graded cleanly by facility visual evolution tier (0 = blueprint plot -> 4 = golden iconic landmark).
 */
export function getFacilityBackdrop(
  facilityId: FacilityId,
  tier?: number,
  clubPrimary = '#0EA5E9'
): VenueBackdropSpec {
  let base: VenueBackdropSpec;
  switch (facilityId) {
    case 'stadium':
      base = getSportVenueBackdrop('football');
      break;
    case 'arena':
      base = getSportVenueBackdrop('basketball');
      break;
    case 'aquatic_center':
      base = getSportVenueBackdrop('water_polo');
      break;
    case 'tennis_center':
      base = getSportVenueBackdrop('tennis');
      break;
    case 'youth_academy':
      base = {
        imageUrl: '/assets/venues/stadium.jpg',
        overlayGradient: 'linear-gradient(135deg, rgba(16,185,129,0.42) 0%, rgba(2,6,23,0.88) 100%)',
        filterCss: 'contrast(1.05) saturate(1.1)',
        venueLabel: 'La Masia-Style Multi-Sport Youth Complex',
      };
      break;
    case 'medical_lab':
      base = {
        imageUrl: '/assets/venues/arena.jpg',
        overlayGradient: 'linear-gradient(135deg, rgba(244,63,94,0.34) 0%, rgba(2,6,23,0.9) 100%)',
        filterCss: 'contrast(1.08) saturate(0.75)',
        venueLabel: 'Sports Science & Cryotherapy Lab',
      };
      break;
    case 'commercial_plaza':
      base = {
        imageUrl: '/assets/campus_aerial.jpg',
        overlayGradient: 'linear-gradient(135deg, rgba(245,158,11,0.34) 0%, rgba(2,6,23,0.88) 100%)',
        filterCss: 'contrast(1.08) saturate(1.15)',
        venueLabel: 'Club Megastore, Broadcast Studio & Museum',
      };
      break;
    case 'analytics_hub':
      base = {
        imageUrl: '/assets/campus_aerial.jpg',
        overlayGradient: 'linear-gradient(135deg, rgba(14,165,233,0.42) 0%, rgba(2,6,23,0.9) 100%)',
        filterCss: 'contrast(1.1) saturate(0.9)',
        venueLabel: 'FM Video Scouting & Data Science Center',
      };
      break;
  }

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
      filterCss: `${base.filterCss} brightness(0.76) saturate(0.78)`,
      overlayGradient:
        'linear-gradient(180deg, rgba(15,23,42,0.5) 0%, rgba(2,6,23,0.86) 100%)',
    };
  }
  if (tier === 2) {
    return {
      ...base,
      filterCss: `${base.filterCss} brightness(0.96) saturate(1.04)`,
    };
  }
  if (tier === 3) {
    return {
      ...base,
      filterCss: `${base.filterCss} brightness(1.08) saturate(1.2)`,
      overlayGradient: `linear-gradient(135deg, ${clubPrimary}45 0%, rgba(2,6,23,0.35) 45%, rgba(2,6,23,0.88) 100%)`,
    };
  }
  return {
    ...base,
    filterCss: `${base.filterCss} brightness(1.15) saturate(1.28) contrast(1.08)`,
    overlayGradient:
      'linear-gradient(135deg, rgba(251,191,36,0.42) 0%, rgba(245,158,11,0.16) 40%, rgba(2,6,23,0.88) 100%)',
  };
}
