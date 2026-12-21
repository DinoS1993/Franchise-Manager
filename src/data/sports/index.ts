import type { SportConfig, SportId } from '../../types/game';
import football from './football.json';
import basketball from './basketball.json';
import womensFootball from './womens_football.json';
import volleyball from './volleyball.json';
import handball from './handball.json';
import waterPolo from './water_polo.json';
import tennis from './tennis.json';
import iceHockey from './ice_hockey.json';

export const SPORT_CONFIGS: Record<SportId, SportConfig> = {
  football: football as SportConfig,
  basketball: basketball as SportConfig,
  womens_football: womensFootball as SportConfig,
  volleyball: volleyball as SportConfig,
  handball: handball as SportConfig,
  water_polo: waterPolo as SportConfig,
  tennis: tennis as SportConfig,
  ice_hockey: iceHockey as SportConfig,
};

export const SPORT_ORDER: SportId[] = [
  'football',
  'basketball',
  'womens_football',
  'volleyball',
  'handball',
  'water_polo',
  'tennis',
  'ice_hockey',
];

export const DEFAULT_UNLOCKED_SPORTS: SportId[] = SPORT_ORDER.filter(
  (id) => SPORT_CONFIGS[id].unlockedByDefault
);

export function getSportConfig(sportId: SportId): SportConfig {
  return SPORT_CONFIGS[sportId];
}
