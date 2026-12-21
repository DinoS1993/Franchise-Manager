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

export type MatchFormat = 'timed_periods' | 'sets' | 'club_tie';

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
  // Timed periods (Football, Basketball, Handball, Water Polo, Ice Hockey)
  eventsPerPeriod?: number;
  baseScoreChance?: number;
  scoreOptions?: ScoreOption[];
  // Set-based sports (Volleyball)
  setsToWin?: number;
  pointsPerSet?: number;
  decidingSetPoints?: number;
  winBy?: number;
  // Club Tie format (Tennis Academy: multi-rubber singles & doubles tie)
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
  type: 'kickoff' | 'score' | 'defense' | 'highlight' | 'period_end' | 'full_time';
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
  season: number;
  round: number;
  homeTeamId: string;
  homeTeamName: string;
  awayTeamId: string;
  awayTeamName: string;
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

export interface FranchiseState {
  schemaVersion: number;
  club: ClubIdentity;
  treasury: number;
  prestige: number;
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
