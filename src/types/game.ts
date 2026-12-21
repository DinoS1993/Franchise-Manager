export type SportId =
  | 'football'
  | 'basketball'
  | 'womens_football'
  | 'volleyball'
  | 'handball'
  | 'water_polo'
  | 'tennis'
  | 'ice_hockey';

export type FacilityId =
  | 'stadium'
  | 'arena'
  | 'aquatic_center'
  | 'tennis_center'
  | 'youth_academy'
  | 'medical_lab';

export type TacticStyle = 'attacking' | 'balanced' | 'defensive';

export type LiveShoutType = 'push_forward' | 'tighten_up' | 'calm_control';

export type MatchFormat = 'timed_periods' | 'sets' | 'club_tie';

export type StadiumThemeId = 'classic_night' | 'champions_gold' | 'cyber_arena';

export interface AttributeWeights {
  attack: number;
  defense: number;
  physical: number;
  tacticalIQ: number;
}

export interface PositionSpec {
  code: string;
  label: string;
  starterSlots: number;
  benchSlots: number;
  weights: AttributeWeights;
}

export interface ScoreOption {
  label: string;
  points: number;
  weight: number;
}

export interface ScoringModel {
  eventsPerPeriod?: number;
  baseScoreChance?: number;
  scoreOptions?: ScoreOption[];
  setsToWin?: number;
  pointsPerSet?: number;
  decidingSetPoints?: number;
  winBy?: number;
  rubbersCount?: number;
  setsToWinRubber?: number;
  rubberLabels?: string[];
}

export interface CommentaryTemplates {
  kickoff: string[];
  score: string[];
  defense: string[];
  highlight: string[];
  periodEnd: string[];
  fullTime: string[];
}

export interface UnlockRequirements {
  prestige: number;
  cost: number;
  facilityId?: FacilityId;
  facilityLevel?: number;
}

export interface SportConfig {
  id: SportId;
  name: string;
  shortName: string;
  gender: 'men' | 'women' | 'mixed';
  tagline: string;
  accentColor: string;
  venueFacilityId: FacilityId;
  unlockedByDefault: boolean;
  unlockRequirements: UnlockRequirements;
  positions: PositionSpec[];
  starterCount: number;
  benchSize: number;
  maxSquadSize: number;
  matchFormat: MatchFormat;
  periods: number;
  periodDurationMinutes: number;
  periodLabel: string;
  allowDraws: boolean;
  pointsSystem: {
    win: number;
    draw: number;
    loss: number;
  };
  scoringModel: ScoringModel;
  commentaryTemplates: CommentaryTemplates;
  aiTeamNames: string[];
}

/**
 * Unified Athlete Schema across all sports.
 */
export interface Athlete {
  id: string;
  name: string;
  sportId: SportId;
  position: string;
  age: number;
  attack: number;
  defense: number;
  physical: number;
  tacticalIQ: number;
  overall: number;
  potential: number;
  wage: number;
  morale: number;
  marketValue: number;
  lastTrainedAt?: number;
}

export interface ClubIdentity {
  name: string;
  shortCode: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  foundedAt: number;
}

export interface FacilityState {
  id: FacilityId;
  level: number;
  upgradeEndsAt: number | null;
}

export interface SponsorState {
  tierIndex: number;
  name: string;
  payoutPerClaim: number;
  nextClaimAt: number;
  matchesSinceClaim: number;
  matchesRequired: number;
}

export interface LeagueTeam {
  id: string;
  name: string;
  shortCode: string;
  isUser: boolean;
  isOnlineGhost?: boolean;
  rating: number;
  tactic: TacticStyle;
  primaryColor: string;
}

export interface MatchPeriodScore {
  label: string;
  home: number;
  away: number;
  detail?: string;
}

export interface MatchEvent {
  id: string;
  clock: string;
  period: number;
  team: 'home' | 'away' | 'neutral';
  type: 'kickoff' | 'score' | 'defense' | 'highlight' | 'tactic' | 'period_end' | 'full_time';
  actorName?: string;
  points?: number;
  homeScore: number;
  awayScore: number;
  text: string;
}

export interface MatchFinancials {
  ticketIncome: number;
  wageCost: number;
  netProfit: number;
  prestigeDelta: number;
  attendance: number;
}

export interface MatchResult {
  id: string;
  sportId: SportId;
  mode?: 'league' | 'pvp';
  season: number;
  round: number;
  homeTeamId: string;
  homeTeamName: string;
  homeColor?: string;
  awayTeamId: string;
  awayTeamName: string;
  awayColor?: string;
  userIsHome: boolean;
  homeScore: number;
  awayScore: number;
  overtime?: boolean;
  periodScores: MatchPeriodScore[];
  events: MatchEvent[];
  topPerformers: {
    name: string;
    team: 'home' | 'away';
    contribution: string;
  }[];
  financials: MatchFinancials;
  playedAt: number;
}

export interface Fixture {
  id: string;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
}

export interface StandingRow {
  teamId: string;
  teamName: string;
  shortCode: string;
  isUser: boolean;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
}

export interface SeasonSummary {
  season: number;
  sportId: SportId;
  championName: string;
  userRank: number;
  userPoints: number;
  prizeMoney: number;
  prestigeBonus: number;
  topScorerOrMvp: string;
  completedAt: number;
}

export interface SportDivisionState {
  sportId: SportId;
  season: number;
  divisionTier: number;
  currentRound: number;
  tactic: TacticStyle;
  roster: Athlete[];
  starterIds: string[];
  teams: LeagueTeam[];
  fixtures: Fixture[];
  lastMatchResult: MatchResult | null;
  pendingSeasonSummary: SeasonSummary | null;
  history: SeasonSummary[];
}

export interface TransferTarget {
  id: string;
  athlete: Athlete;
  price: number;
  isFreeAgent: boolean;
  listedAt: number;
}

export interface TransferMarketState {
  targets: TransferTarget[];
  nextRefreshAt: number;
}

export interface YouthProspect {
  id: string;
  athlete: Athlete;
  scoutedAt: number;
  signingFee: number;
}

export interface AcademyState {
  prospects: YouthProspect[];
  nextScoutingAt: number;
  matchesSinceScout: number;
}

export interface EnergyState {
  current: number;
  max: number;
  lastRegenAt: number;
}

export interface DailyQuest {
  id: string;
  title: string;
  type: 'match' | 'train' | 'upgrade' | 'pvp';
  target: number;
  progress: number;
  rewardCash: number;
  rewardTokens: number;
  claimed: boolean;
}

export interface DailyState {
  dayKey: string;
  streak: number;
  loginClaimed: boolean;
  adsWatchedToday: number;
  maxAdsPerDay: number;
  quests: DailyQuest[];
}

export interface VipState {
  active: boolean;
  expiresAt: number | null;
  bannerAdsRemoved: boolean;
  extraBuilderSlot: boolean;
  theme: StadiumThemeId;
}

export interface PvpMatchLog {
  id: string;
  sportId: SportId;
  opponentUid: string;
  opponentName: string;
  userScore: number;
  oppScore: number;
  eloDelta: number;
  playedAt: number;
}

export interface PvpRecord {
  elo: number;
  wins: number;
  draws: number;
  losses: number;
  history: PvpMatchLog[];
}

/**
 * Compact public club profile stored in Firestore clubs_public/{uid}
 * for async Online PvP challenges, Global Leaderboard, and Ghost Leagues.
 */
export interface PublicClubSnapshot {
  uid: string;
  clubName: string;
  shortCode: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  prestige: number;
  pvpElo: number;
  unlockedSports: SportId[];
  sportRatings: Partial<
    Record<SportId, { rating: number; tactic: TacticStyle; starPlayer: string }>
  >;
  isBot?: boolean;
  updatedAt: number;
}

export type RewardedAdType =
  | 'energy_refill'
  | 'facility_speedup'
  | 'sponsor_double'
  | 'free_tokens'
  | 'free_scout';

export type StoreSkuId =
  | 'tokens_starter'
  | 'tokens_director'
  | 'tokens_president'
  | 'vip_chairman_monthly'
  | 'bundle_campus_starter'
  | 'pack_energy_medical'
  | 'theme_champions_gold'
  | 'theme_cyber_arena';

export interface FranchiseState {
  schemaVersion: number;
  club: ClubIdentity;
  treasury: number;
  tokens: number;
  prestige: number;
  energy: EnergyState;
  daily: DailyState;
  vip: VipState;
  pvp: PvpRecord;
  devFastMode: boolean;
  activeSportId: SportId;
  unlockedSports: SportId[];
  facilities: Record<FacilityId, FacilityState>;
  sponsor: SponsorState;
  sports: Partial<Record<SportId, SportDivisionState>>;
  transferMarket: TransferMarketState;
  academy: AcademyState;
  totalMatchesPlayed: number;
  createdAt: number;
  updatedAt: number;
}
