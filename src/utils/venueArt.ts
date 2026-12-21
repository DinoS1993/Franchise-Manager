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
 * Maps all 8 Campus facilities to photorealistic architectural photography banners.
 */
export function getFacilityBackdrop(facilityId: FacilityId): VenueBackdropSpec {
  switch (facilityId) {
    case 'stadium':
      return getSportVenueBackdrop('football');
    case 'arena':
      return getSportVenueBackdrop('basketball');
    case 'aquatic_center':
      return getSportVenueBackdrop('water_polo');
    case 'tennis_center':
      return getSportVenueBackdrop('tennis');
    case 'youth_academy':
      return {
        imageUrl: '/assets/venues/stadium.jpg',
        overlayGradient: 'linear-gradient(135deg, rgba(16,185,129,0.42) 0%, rgba(2,6,23,0.88) 100%)',
        filterCss: 'contrast(1.05) saturate(1.1)',
        venueLabel: 'La Masia-Style Multi-Sport Youth Complex',
      };
    case 'medical_lab':
      return {
        imageUrl: '/assets/venues/arena.jpg',
        overlayGradient: 'linear-gradient(135deg, rgba(244,63,94,0.34) 0%, rgba(2,6,23,0.9) 100%)',
        filterCss: 'contrast(1.08) saturate(0.75)',
        venueLabel: 'Sports Science & Cryotherapy Lab',
      };
    case 'commercial_plaza':
      return {
        imageUrl: '/assets/campus_aerial.jpg',
        overlayGradient: 'linear-gradient(135deg, rgba(245,158,11,0.34) 0%, rgba(2,6,23,0.88) 100%)',
        filterCss: 'contrast(1.08) saturate(1.15)',
        venueLabel: 'Club Megastore, Broadcast Studio & Museum',
      };
    case 'analytics_hub':
      return {
        imageUrl: '/assets/campus_aerial.jpg',
        overlayGradient: 'linear-gradient(135deg, rgba(14,165,233,0.42) 0%, rgba(2,6,23,0.9) 100%)',
        filterCss: 'contrast(1.1) saturate(0.9)',
        venueLabel: 'FM Video Scouting & Data Science Center',
      };
  }
}
