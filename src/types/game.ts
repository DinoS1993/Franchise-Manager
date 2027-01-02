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
  | 'medical_lab'
  | 'commercial_plaza'
  | 'analytics_hub';

export type TacticStyle = 'attacking' | 'balanced' | 'defensive';
export type PassingStyle = 'short' | 'mixed' | 'direct';
export type PressingStyle = 'low' | 'medium' | 'high';
export type FocusZone = 'center' | 'wings' | 'balanced';
export type TempoStyle = 'slow' | 'balanced' | 'fast';
export type TransitionStyle = 'possession' | 'balanced' | 'counter';

export type LiveShoutType = 'push_forward' | 'tighten_up' | 'calm_control' | 'demand_more';
export type TeamTalkType = 'expect_win' | 'no_pressure' | 'for_the_fans' | 'stay_disciplined';
export type MatchFormat = 'timed_periods' | 'sets' | 'club_tie';
export type StadiumThemeId = 'classic_night' | 'champions_gold' | 'cyber_arena' | 'sunset_derby';

export type AthleteRarity = 'bronze' | 'silver' | 'gold' | 'elite' | 'world_class' | 'legend';

export type AthletePersonality =
  | 'Model Professional'
  | 'Born Leader'
  | 'Determined'
  | 'Big-Game Player'
  | 'Flair Maverick'
  | 'Team First';

export type TrainingFocus =
  | 'attack'
  | 'defense'
  | 'physical'
  | 'tacticalIQ'
  | 'technique'
  | 'mentality';

export type SquadRolePromise = 'star' | 'starter' | 'rotation' | 'prospect';

export interface AthleteContractTerms {
  rolePromise: SquadRolePromise;
  releaseClause: number;
  signingBonus?: number;
  goalBonus?: number;
}

export type SpecialAbilityId =
  | 'clinical_finisher'
  | 'playmaker'
  | 'defensive_wall'
  | 'clutch_shooter'
  | 'set_piece_master'
  | 'iron_lungs'
  | 'shot_stopper';

export interface DivisionTactics {
  formation: string;
  mentality: TacticStyle;
  passing: PassingStyle;
  pressing: PressingStyle;
  focusZone: FocusZone;
  tempo?: TempoStyle;
  transition?: TransitionStyle;
  autoManage?: boolean;
  captainId?: string;
  setPieceTakerId?: string;
}

export interface SubstitutionRules {
  maxSubs: number | null;
  allowReEntry: boolean;
  timeoutsPerMatch: number;
  ruleSummary: string;
}

export interface FormationPreset {
  id: string;
  name: string;
  description: string;
  attackMod: number;
  defenseMod: number;
  controlMod: number;
  slots: { label: string; roleTitle?: string; x: number; y: number }[];
}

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

export type AthleteRegion =
  | 'africa'
  | 'asia'
  | 'north_america'
  | 'south_america'
  | 'western_europe'
  | 'balkans_east'
  | 'oceania';

export interface AthleteCareerStats {
  appearances: number;
  goalsOrPoints: number;
  assists: number;
  trophies: number;
  seasonsAtClub: number;
}

export interface AthleteSeasonStats {
  matches: number;
  goalsOrPoints: number;
  stops: number;
  ratingSum: number;
  motm: number;
}

/**
 * Unified Athlete Schema across all 8 divisions + deep tactical & career attributes.
 */
export interface Athlete {
  id: string;
  name: string;
  sportId: SportId;
  position: string;
  age: number;
  nationality?: string; // ISO-2 country code e.g. 'JP', 'NG', 'US', 'BR', 'RS'
  countryName?: string;
  region?: AthleteRegion;
  portraitVariant?: number;
  attack: number;
  defense: number;
  physical: number;
  tacticalIQ: number;
  technique?: number;
  mentality?: number;
  overall: number;
  potential: number;
  wage: number;
  morale: number;
  marketValue: number;
  condition?: number;
  sharpness?: number;
  recentRatings?: number[]; // Last 5 match ratings (drives live Form boost/dip)
  satisfaction?: number; // 0–100 manager/club happiness (drives Transfer Requests)
  transferRequested?: boolean;
  transferListed?: boolean;
  askingPrice?: number;
  benchedStreak?: number;
  contract?: AthleteContractTerms;
  specialAbility?: SpecialAbilityId;
  traits?: AthleteTraitId[];
  jerseyNumber?: number;
  personality?: AthletePersonality;
  playerRole?: string;
  trainingFocus?: TrainingFocus;
  contractSeasons?: number;
  lastPraisedAt?: number;
  lastTrainedAt?: number;
  seasonStats?: AthleteSeasonStats;
  careerStats?: AthleteCareerStats;
  onLoan?: boolean;
  loanClubName?: string;
  loanReturnSeason?: number;
  injuredMatches?: number;
  injuryLabel?: string;
  suspendedMatches?: number;
  seasonYellowCards?: number;
}

export type CrestShapeId = 'classic' | 'hexagon' | 'circle' | 'royal' | 'diamond' | 'vanguard';
export type CrestPatternId = 'solid' | 'stripes' | 'sash' | 'half' | 'chevron' | 'quartered';
export type CrestIconId = 'star' | 'crown' | 'wings' | 'bolt' | 'flame' | 'trophy' | 'swords' | 'laurel';
export type CrestFrameStyle = 'gold' | 'platinum' | 'carbon';

export interface ClubCrestConfig {
  shape: CrestShapeId;
  pattern: CrestPatternId;
  icon: CrestIconId;
  frame: CrestFrameStyle;
  accentColor: string;
}

export type ClubKitPattern = 'solid' | 'stripes' | 'hoops' | 'sash' | 'chevron';

export interface ClubKitStyle {
  primary: string;
  secondary: string;
  accent: string;
  pattern: ClubKitPattern;
}

export interface ClubKitsConfig {
  home: ClubKitStyle;
  away: ClubKitStyle;
  sponsorText: string;
}

export interface ClubIdentity {
  name: string;
  shortCode: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  crest?: ClubCrestConfig;
  kits?: ClubKitsConfig;
  foundedAt: number;
}

export interface FacilityState {
  id: FacilityId;
  level: number;
  upgradeEndsAt: number | null;
  subLevels?: Record<string, number>; // Nested sub-department upgrades inside each campus building!
}

export type SponsorContractStyle = 'steady' | 'performance' | 'contender';

export type SponsorBrandId =
  | 'metrosport'
  | 'adriatel'
  | 'veloce'
  | 'euroairways'
  | 'helios'
  | 'omniglobal'
  | 'voltrix'
  | 'kronos';

export type SponsorClauseKind =
  | 'win_bonus'
  | 'win_streak_3'
  | 'clean_sheet'
  | 'top_3_finish'
  | 'cup_finalist'
  | 'bottom_2_penalty';

export interface SponsorClause {
  id: string;
  kind: SponsorClauseKind;
  label: string;
  amount: number; // positive = bonus, negative = penalty
  triggeredCount?: number;
}

export interface SponsorOffer {
  id: string;
  brandId: SponsorBrandId;
  name: string;
  tagline: string;
  tierIndex: number;
  contractStyle: SponsorContractStyle;
  signingBonus: number;
  basePerMatch: number;
  payoutPerClaim: number;
  winBonus: number;
  durationMatches: number;
  clauses: SponsorClause[];
}

export interface SponsorState {
  tierIndex: number;
  brandId?: SponsorBrandId;
  name: string;
  tagline?: string;
  contractStyle?: SponsorContractStyle;
  signingBonus?: number;
  basePerMatch?: number;
  payoutPerClaim: number;
  winBonus?: number;
  matchesRemaining?: number;
  durationMatches?: number;
  clauses?: SponsorClause[];
  nextClaimAt: number;
  matchesSinceClaim: number;
  matchesRequired: number;
}

export type StaffRoleId =
  | 'head_coach'
  | 'tactician'
  | 'fitness_coach'
  | 'medical_coach'
  | 'chief_scout'
  | 'analyst'
  | 'commercial_dir'
  | 'youth_dir';

export interface StaffMemberState {
  role: StaffRoleId;
  level: number;
  name: string;
  stars?: number;
  wagePerMatch?: number;
  specialty?: string;
  nationality?: string;
  contractSeasons?: number;
}

export interface StaffCandidate {
  id: string;
  role: StaffRoleId;
  name: string;
  nationality: string;
  stars: number; // 1–5
  level: number; // 1–8
  hireFee: number;
  wagePerMatch: number;
  specialty: string;
}

export interface TrainingPrepState {
  attackBonus: number;
  defenseBonus: number;
  controlBonus: number;
  conditionBonus: number;
  drillsRunToday: number;
  lastDrillAt: number;
}

export interface SuppliesInventory {
  restPacks: number;
  moralePacks: number;
  medicalKits: number;
}

export interface TransferAuctionItem {
  id: string;
  athlete: Athlete;
  currentBid: number;
  buyoutPrice: number;
  highestBidder: 'none' | 'user' | string;
  endsAt: number;
  bidCount: number;
}

export interface ScoutMission {
  id: string;
  regionName: string;
  sportId: SportId;
  endsAt: number;
  completed: boolean;
  foundAthlete?: Athlete;
}

export interface SeasonPassState {
  seasonNumber: number;
  xp: number;
  premiumUnlocked: boolean;
  claimedFreeTiers: number[];
  claimedPremiumTiers: number[];
  bonusVaultsClaimed?: number;
  prestigeCrestUnlocked?: boolean;
  seasonBannerUnlocked?: boolean;
}

export interface TrophyEntry {
  id: string;
  title: string;
  sportId: SportId | 'club';
  kind?: 'league' | 'cup';
  tier?: number;
  season: number;
  wonAt: number;
}

export interface InboxMessage {
  id: string;
  category: 'scout' | 'board' | 'medical' | 'transfer' | 'match';
  sender: string;
  subject: string;
  body: string;
  timestamp: number;
  read: boolean;
}

export interface BoardObjective {
  id: string;
  title: string;
  rewardCash: number;
  rewardPrestige: number;
  completed: boolean;
  claimed: boolean;
}

export interface BoardState {
  confidence: number; // 0–100% FM Board Confidence
  objectives: BoardObjective[];
}

export interface LeagueTeam {
  id: string;
  name: string;
  shortCode: string;
  isUser: boolean;
  isOnlineGhost?: boolean;
  rating: number;
  tactic: TacticStyle;
  formation?: string;
  passing?: PassingStyle;
  pressing?: PressingStyle;
  focusZone?: FocusZone;
  tempo?: TempoStyle;
  transition?: TransitionStyle;
  styleSummary?: string;
  /** Compact readiness/staff/cohesion bonus carried by human online clubs (-0.04..0.12) */
  clubBonusPct?: number;
  /** Compact scaled squad traits + special abilities bonus carried by human online clubs (0..3.2) */
  traitBonus?: number;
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
  type:
    | 'kickoff'
    | 'score'
    | 'defense'
    | 'highlight'
    | 'tactic'
    | 'drama'
    | 'period_end'
    | 'full_time';
  dramaKind?: 'card' | 'red_card' | 'knock' | 'derby';
  injuredAthleteId?: string;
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

export interface MatchBoxStats {
  homePossession: number;
  awayPossession: number;
  homeChances: number;
  awayChances: number;
  homeSaves: number;
  awaySaves: number;
  homeXg: number;
  awayXg: number;
}

export interface MatchPlayerRating {
  athleteId: string;
  name: string;
  position: string;
  rating: number;
  goalsOrPoints: number;
  stops: number;
  isMotm?: boolean;
}

export interface MatchOddsEdge {
  label: string;
  tone: 'positive' | 'negative' | 'neutral';
}

export interface MatchPrediction {
  winPct: number;
  drawPct: number;
  lossPct: number;
  userIsHome: boolean;
  userEffectiveOvr: number;
  oppEffectiveOvr: number;
  userAttack: number;
  userDefense: number;
  userControl: number;
  oppAttack: number;
  oppDefense: number;
  oppControl: number;
  edges: MatchOddsEdge[];
  allowDraws: boolean;
}

export interface MatchDeskTelemetry {
  avgStarterCondition: number;
  tacticCounterActive: boolean;
  oppCounterActive: boolean;
  usedFormationName?: string;
  usedTactic?: TacticStyle;
  subsMade?: number;
  shoutsUsed?: number;
  societySurgeActive?: boolean;
  societySurgeSourceSport?: SportId;
  directiveActive?: CampusDirectiveId | null;
}

export interface MatchResult {
  id: string;
  sportId: SportId;
  mode?: 'league' | 'pvp' | 'scrimmage' | 'cup';
  isDerby?: boolean;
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
  stats?: MatchBoxStats;
  playerRatings?: MatchPlayerRating[];
  matchDeskMeta?: MatchDeskTelemetry;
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
  isOnlineGhost?: boolean;
  primaryColor: string;
  rating: number;
  tactic: TacticStyle;
  styleLabel: string;
  form: ('W' | 'D' | 'L')[];
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
}

export type CupStage = 'quarterfinal' | 'semifinal' | 'final' | 'complete';

export interface CupMatch {
  id: string;
  stage: 'quarterfinal' | 'semifinal' | 'final';
  slot: number;
  homeTeamId: string | null;
  awayTeamId: string | null;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
  winnerTeamId?: string;
}

export interface DivisionCupState {
  season: number;
  name: string;
  stage: CupStage;
  matches: CupMatch[];
  championTeamId?: string;
  championName?: string;
  userEliminated: boolean;
  rewardClaimed?: boolean;
  isContinental?: boolean;
  participants?: LeagueTeam[];
}

export interface SeasonAwards {
  mvp: { name: string; statLine: string };
  topScorer: { name: string; statLine: string };
  youngStar: { name: string; statLine: string };
  defensiveWall: { name: string; statLine: string };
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
  awards?: SeasonAwards;
  completedAt: number;
}

export interface SportDivisionState {
  sportId: SportId;
  season: number;
  divisionTier: number;
  currentRound: number;
  nextScheduledMatchAt?: number;
  cohesion?: number; // 0–100% Team Cohesion
  unitSync?: Record<string, UnitSyncSlot>;
  tactic: TacticStyle;
  detailedTactics?: DivisionTactics;
  prep?: TrainingPrepState;
  roster: Athlete[];
  starterIds: string[];
  captainId?: string;
  specialistId?: string;
  rivalTeamId?: string;
  secretCampsUsed?: number;
  secretCampActive?: boolean;
  mentorshipsUsed?: number;
  teams: LeagueTeam[];
  fixtures: Fixture[];
  cup?: DivisionCupState;
  continentalCup?: DivisionCupState;
  continentalQualified?: boolean;
  continentalQualifiedNext?: boolean;
  lastMatchResult: MatchResult | null;
  pendingSeasonSummary: SeasonSummary | null;
  history: SeasonSummary[];
}

export interface IncomingTransferOffer {
  id: string;
  sportId: SportId;
  athleteId: string;
  athleteName: string;
  athleteOvr: number;
  buyingClubName: string;
  buyingClubColor: string;
  fee: number;
  sellOnPct: number;
  createdAt: number;
  expiresAt: number;
}

export interface TransferTarget {
  id: string;
  athlete: Athlete;
  price: number;
  originalPrice?: number;
  fairValue?: number;
  sellingClubName?: string;
  sellingClubColor?: string;
  listingReason?: 'transfer_listed' | 'key_player' | 'unhappy' | 'expiring' | 'free_agent';
  negotiated?: boolean;
  isFreeAgent: boolean;
  listedAt: number;
}

export interface TransferMarketState {
  targets: TransferTarget[];
  auctions?: TransferAuctionItem[];
  incomingOffers?: IncomingTransferOffer[];
  scoutMission?: ScoutMission | null;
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
  energyAdsWatchedToday?: number;
  adCardClaimsToday?: Partial<Record<RewardedAdType, number>>;
  claimedAdMilestones?: number[];
  maxAdsPerDay: number;
  drawFrenzyPlayedDayKey?: string;
  quests: DailyQuest[];
}

export interface VipState {
  active: boolean;
  expiresAt: number | null;
  bannerAdsRemoved: boolean;
  extraBuilderSlot: boolean;
  theme: StadiumThemeId;
  cosmeticsUnlocked?: boolean;
  extraTacticalSlots?: number;
  ownedCosmetics?: StoreSkuId[];
  crestFrame?: 'default' | 'prestige_gold';
  trophyPedestal?: 'default' | 'obsidian_gold';
  heritagePinstripeEquipped?: boolean;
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
  claimedRankIds?: string[];
  history: PvpMatchLog[];
}

export interface PublicClubSnapshot {
  uid: string;
  clubName: string;
  shortCode: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  prestige: number;
  pvpElo: number;
  trophiesCount?: number;
  dynastyTier?: string;
  unlockedAchievementIds?: string[];
  unlockedSports: SportId[];
  sportRatings: Partial<
    Record<
      SportId,
      {
        rating: number;
        tactic: TacticStyle;
        starPlayer: string;
        formation?: string;
        passing?: PassingStyle;
        pressing?: PressingStyle;
        focusZone?: FocusZone;
        tempo?: TempoStyle;
        transition?: TransitionStyle;
        styleSummary?: string;
        avgCondition?: number;
        clubBonusPct?: number;
        traitBonus?: number;
        snapshotLockedAt?: number;
      }
    >
  >;
  isBot?: boolean;
  updatedAt: number;
}

export type RewardedAdType =
  | 'energy_refill'
  | 'facility_speedup'
  | 'sponsor_double'
  | 'free_tokens'
  | 'free_scout'
  | 'rest_pack_bundle';

export type StoreSkuId =
  | 'vip_chairman_monthly'
  | 'season_pass_premium'
  | 'club_identity_cosmetics'
  | 'academy_scout_tickets'
  | 'prodigy_academy_contract'
  | 'elite_youth_trialist'
  | 'star_signing_pack'
  | 'wonderkid_pack'
  | 'supplies_mega_kit'
  | 'tokens_starter'
  | 'tokens_director'
  | 'tokens_president'
  | 'bundle_campus_starter'
  | 'pack_energy_medical'
  | 'theme_champions_gold'
  | 'theme_cyber_arena'
  | 'theme_sunset_derby'
  | 'cosmetic_obsidian_pedestal'
  | 'cosmetic_heritage_pinstripe';

export interface StoreSeasonCaps {
  seasonKey: number;
  prodigyContractsBought: number;
  eliteTrialistsBought: number;
}

export interface HallOfFameEntry {
  id: string;
  athlete: Athlete;
  retiredJersey: number;
  inductedSeason: number;
  inductedAt: number;
}

export interface DilemmaMatchBuff {
  label: string;
  attackBonusPct: number;
  defenseBonusPct: number;
  remainingMatches: number;
}

export interface ManagerDilemmaChoice {
  id: string;
  label: string;
  tone: 'bold' | 'diplomatic' | 'pragmatic';
  previewEffect: string;
  cashDelta?: number;
  tokensDelta?: number;
  prestigeDelta?: number;
  moraleDelta?: number;
  boardConfidenceDelta?: number;
  matchBuff?: Omit<DilemmaMatchBuff, 'remainingMatches'>;
  outcomeNote: string;
}

export interface ManagerDilemma {
  id: string;
  templateId: string;
  category: 'press' | 'dressing_room' | 'board' | 'sponsor' | 'derby';
  speaker: string;
  speakerRole: string;
  headline: string;
  prompt: string;
  sportId: SportId;
  choices: [ManagerDilemmaChoice, ManagerDilemmaChoice, ManagerDilemmaChoice];
  createdAt: number;
}

export interface OmniShowdownLeg {
  legNumber: number;
  sportId: SportId;
  userRating: number;
  oppRating: number;
  played: boolean;
  userScore?: number;
  oppScore?: number;
  winner?: 'user' | 'opponent';
  summary?: string;
}

export interface OmniShowdownState {
  id: string;
  opponentUid: string;
  opponentName: string;
  opponentShortCode: string;
  opponentColor: string;
  opponentCity: string;
  bestOf: 3 | 5;
  legs: OmniShowdownLeg[];
  userWins: number;
  oppWins: number;
  status: 'in_progress' | 'won' | 'lost';
  startedAt: number;
  completedAt?: number;
  rewardCash?: number;
  rewardTokens?: number;
  rewardPrestige?: number;
  eloDelta?: number;
}

export type AssociationDivision = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond';

export interface AssociationMember {
  uid: string;
  clubName: string;
  shortCode: string;
  primaryColor: string;
  pvpElo: number;
  prestige: number;
  weeklyPoints: number;
  matchesPlayedThisWeek: number;
  isBot?: boolean;
  joinedAt: number;
}

export interface ClubAssociation {
  id: string;
  code: string;
  name: string;
  tag: string;
  emblemColor: string;
  founderUid: string;
  division: AssociationDivision;
  seasonWeekKey: string;
  weeklyPoints: number;
  tournamentWins: number;
  members: AssociationMember[];
  createdAt: number;
  updatedAt: number;
}

export interface ClubRecords {
  biggestWinMargin: number;
  biggestWinSummary: string;
  currentWinStreak: number;
  longestWinStreak: number;
  highestMatchRating: number;
  highestMatchRatingSummary: string;
  totalWins: number;
  totalGoalsOrPoints: number;
}

export type SupporterPulseTier = 'calm' | 'energized' | 'electric' | 'fever_pitch';

export interface SupporterPulseState {
  score: number; // 0-100 club-wide crowd energy
  tier: SupporterPulseTier;
  surgeActiveUntil: number | null; // 24h cross-sport Society Surge expiry timestamp
  surgeSourceSport?: SportId;
  surgeReason?: string;
  lastUpdatedAt: number;
}

export type CampusDirectiveId =
  | 'recovery_priority'
  | 'match_prep_focus'
  | 'prospect_spotlight';

export interface CampusDirectiveState {
  directiveId: CampusDirectiveId;
  targetSportId: SportId;
  assignedAt: number;
  nextChangeAt: number;
}

export type AthleteTraitId =
  | 'clutch_composure'
  | 'tireless_motor'
  | 'set_piece_architect'
  | 'rim_protector'
  | 'net_enforcer'
  | 'crowd_catalyst'
  | 'big_match_temperament'
  | 'press_breaker'
  | 'transition_spark'
  | 'baseline_grinder'
  | 'crease_guardian'
  | 'locker_room_anchor';

export interface UnitSyncSlot {
  score: number; // 0-100% unit familiarity
  matchesTogether: number;
  memberSignature: string;
}

export interface RivalryMatchSnapshot {
  sportId: SportId;
  userScore: number;
  oppScore: number;
  outcome: 'W' | 'D' | 'L';
  playedAt: number;
}

export interface RivalryLedgerEntry {
  key: string;
  clubName: string;
  shortCode: string;
  primaryColor: string;
  wins: number;
  draws: number;
  losses: number;
  currentStreak: number; // positive = user win streak, negative = user loss streak
  lastThree: RivalryMatchSnapshot[];
  lastPlayedAt: number;
}

export type DoctrinePillarId =
  | 'sporting_identity'
  | 'campus_architecture'
  | 'club_commerce';

export type DoctrinePerkId =
  | 'touchline_authority'
  | 'unit_cohesion_protocol'
  | 'big_game_mentality'
  | 'rapid_blueprints'
  | 'eco_efficient_works'
  | 'master_complex'
  | 'premium_partnerships'
  | 'matchday_hospitality'
  | 'global_merchandising';

export interface PresidentDoctrineState {
  unlockedPerks: DoctrinePerkId[];
}

export interface SeasonHonorArchiveEntry {
  id: string;
  season: number;
  sportId: SportId;
  divisionTier: number;
  userRank: number;
  mvpName: string;
  mvpStatLine: string;
  topPerformerName: string;
  topPerformerStatLine: string;
  youngStarName?: string;
  recordedAt: number;
}

export interface SeasonRolloverReveal {
  sportId: SportId;
  completedSeason: number;
  nextSeason: number;
  userRank: number;
  prizeMoney: number;
  prestigeBonus: number;
  honor: SeasonHonorArchiveEntry;
  intakeProspects: YouthProspect[];
}

export interface FranchiseState {
  schemaVersion: number;
  club: ClubIdentity;
  treasury: number;
  tokens: number;
  prestige: number;
  ticketPriceTier?: 'low' | 'standard' | 'premium';
  supplies?: SuppliesInventory;
  staff?: Record<StaffRoleId, StaffMemberState>;
  staffMarket?: StaffCandidate[];
  sponsorOffers?: SponsorOffer[];
  seasonPass?: SeasonPassState;
  storeSeasonCaps?: StoreSeasonCaps;
  campusRushCharges?: number;
  trophies?: TrophyEntry[];
  claimedAchievementIds?: string[];
  activeDilemma?: ManagerDilemma | null;
  dilemmaMatchBuff?: DilemmaMatchBuff | null;
  dilemmasResolved?: number;
  activeOmniShowdown?: OmniShowdownState | null;
  lastOmniShowdownAt?: number;
  omniShowdownsWon?: number;
  associationId?: string | null;
  associationWeekKey?: string;
  associationClaimedChests?: number[];
  clubRecords?: ClubRecords;
  hallOfFame?: HallOfFameEntry[];
  legacyMonumentLevel?: number; // Infinite post-max prestige & treasury sink!
  legendTrophies?: number; // Permanent Clash-style Legends League trophies
  supporterPulse?: SupporterPulseState;
  hqDirective?: CampusDirectiveState | null;
  rivalryLedger?: Record<string, RivalryLedgerEntry>;
  doctrine?: PresidentDoctrineState;
  seasonHonorsArchive?: SeasonHonorArchiveEntry[];
  inbox?: InboxMessage[];
  board?: BoardState;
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
