import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  Flame,
  Gift,
  Globe2,
  RefreshCw,
  Search,
  Shield,
  Swords,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import { predictMatchProbability } from '../engine/matchSimulator';
import {
  buildPublicClubSnapshot,
  filterFairPvpOpponents,
  getPvpRankProgress,
  PVP_RANK_TIERS,
  snapshotToLeagueTeam,
} from '../engine/pvp';
import type { SportId } from '../types/game';
import { AssociationPanel } from '../components/pvp/AssociationPanel';
import { OmniShowdownPanel } from '../components/pvp/OmniShowdownPanel';
import { ClubShield } from '../components/shared/ClubShield';
import { RollingNumber } from '../components/shared/RollingNumber';
import { SportPills } from '../components/shared/SportPills';
import { formatCurrency } from '../utils/format';

type PvpHubTab = 'opponents' | 'rank' | 'ladder' | 'omni' | 'association';

export const PvpView: React.FC = () => {
  const {
    franchise,
    user,
    now,
    onlineClubs,
    loadingOnlineClubs,
    association,
    loadingAssociation,
    refreshOnlineClubs,
    refreshAssociation,
    challengeOnlineClub,
    challengeClubByCode,
    claimPvpRank,
    launchOmniShowdown,
    simOmniShowdownLeg,
    simFullOmniShowdown,
    dismissOmniShowdown,
    createAssociation,
    joinAssociationByCode,
    recruitAssociationPartner,
    leaveAssociation,
    playAssociationMatch,
    claimAssociationChest,
  } = useGame();

  const [pvpTab, setPvpTab] = useState<PvpHubTab>('opponents');
  const [sportId, setSportId] = useState<SportId>(franchise?.activeSportId ?? 'football');
  const [friendQuery, setFriendQuery] = useState('');
  const [searchingFriend, setSearchingFriend] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    void refreshOnlineClubs();
    void refreshAssociation();
  }, [refreshOnlineClubs, refreshAssociation]);

  const leaderboard = useMemo(() => {
    if (!franchise) return [];
    const myCard = buildPublicClubSnapshot(user?.uid ?? 'me', franchise);
    return [myCard, ...onlineClubs].sort((a, b) => b.pvpElo - a.pvpElo);
  }, [franchise, user?.uid, onlineClubs]);

  const userOvr = franchise?.sports[sportId]?.teams.find((t) => t.isUser)?.rating ?? 60;

  const opponentsForSport = useMemo(
    () => filterFairPvpOpponents(onlineClubs, sportId, userOvr),
    [onlineClubs, sportId, userOvr]
  );

  if (!franchise) return null;

  const activeConfig = getSportConfig(sportId);
  const division = franchise.sports[sportId];
  const userTeam = division?.teams.find((t) => t.isUser);
  const rankProgress = getPvpRankProgress(franchise.pvp.elo);
  const claimedRanks = franchise.pvp.claimedRankIds ?? [];
  const myClubCode = user?.uid ?? 'local-demo-manager';

  const handleCopyCode = () => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(myClubCode);
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleChallengeCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendQuery.trim() || searchingFriend) return;
    setSearchingFriend(true);
    const ok = await challengeClubByCode(friendQuery, sportId);
    setSearchingFriend(false);
    if (ok) setFriendQuery('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      {/* Compact Multiplayer Mode Bar + ELO Pill */}
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-2.5 py-1.5">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar text-[11px]">
          {([
            { id: 'opponents', label: `Arena (${opponentsForSport.length})`, icon: Swords, badge: null },
            { id: 'rank', label: 'Rank & Friends', icon: Crown, badge: null },
            { id: 'ladder', label: 'Global Ladder', icon: Globe2, badge: null },
            {
              id: 'omni',
              label: 'Omni-Derby',
              icon: Flame,
              badge:
                franchise.activeOmniShowdown?.status === 'in_progress'
                  ? `${franchise.activeOmniShowdown.userWins}-${franchise.activeOmniShowdown.oppWins}`
                  : null,
            },
            {
              id: 'association',
              label: association ? `[${association.tag}]` : 'Association',
              icon: Users,
              badge: association ? `${association.weeklyPoints}p` : null,
            },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const active = pvpTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-sfx="tab"
                onClick={() => setPvpTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-extrabold transition ${
                  active ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`rounded px-1 font-mono-num text-[9px] font-black ${
                      active ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-400/20 text-amber-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 font-mono-num font-bold text-white">
            <Trophy className="h-3 w-3 text-amber-400" />
            <RollingNumber value={franchise.pvp.elo} durationMs={480} />
            <span className="text-emerald-300">{franchise.pvp.wins}W</span>
          </span>
          <button
            type="button"
            disabled={loadingOnlineClubs}
            onClick={() => {
              void refreshOnlineClubs();
              void refreshAssociation();
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loadingOnlineClubs ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* TAB 1: CHALLENGEABLE ONLINE OPPONENTS (Scrollable Arena Window — Outer App Locked) */}
      {pvpTab === 'opponents' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <SportPills
                unlockedSports={franchise.unlockedSports}
                activeSportId={sportId}
                onSelect={(id) => {
                  setSportId(id);
                }}
              />
            </div>
            <span className="shrink-0 rounded-md border border-sky-400/35 bg-[#122242] px-2 py-1 text-[10px] font-bold text-sky-200">
              {opponentsForSport.length} Rivals · 1 Energy
            </span>
          </div>

          <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2 pr-1">
            {opponentsForSport.map((opp) => {
              const meta = opp.sportRatings[sportId]!;
              let uidHash = 0;
              for (let i = 0; i < opp.uid.length; i++) {
                uidHash = (uidHash * 31 + opp.uid.charCodeAt(i)) >>> 0;
              }
              const shapes = ['classic', 'hexagon', 'circle', 'royal', 'diamond', 'vanguard'] as const;
              const patterns = ['stripes', 'sash', 'half', 'chevron', 'quartered', 'solid'] as const;
              const icons = ['crown', 'wings', 'bolt', 'flame', 'trophy', 'swords', 'laurel', 'star'] as const;
              const frames = ['gold', 'platinum', 'carbon'] as const;
              const rivalCrest = {
                shape: shapes[uidHash % shapes.length],
                pattern: patterns[(uidHash >>> 3) % patterns.length],
                icon: icons[(uidHash >>> 6) % icons.length],
                frame: frames[(uidHash >>> 9) % frames.length],
                accentColor: opp.secondaryColor || '#FDE047',
              };
              const prediction = userTeam
                ? predictMatchProbability({
                    state: franchise,
                    sportId,
                    homeTeam: userTeam,
                    awayTeam: snapshotToLeagueTeam(opp, sportId),
                  })
                : null;

              return (
                <div
                  key={opp.uid}
                  className="surface-card mlbb-tile flex flex-col justify-between gap-2 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <ClubShield
                        shortCode={opp.shortCode}
                        primaryColor={opp.primaryColor}
                        secondaryColor={opp.secondaryColor}
                        crest={rivalCrest}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h4 className="truncate text-xs font-extrabold text-white">{opp.clubName}</h4>
                          {!opp.isBot ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-sm bg-emerald-500/25 px-1 py-0.5 text-[8px] font-black uppercase text-emerald-300">
                              <UserCheck className="h-2.5 w-2.5" />
                              Live
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-sm bg-slate-800 px-1 py-0.5 text-[8px] font-bold uppercase text-slate-300">
                              Rival
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[10px] text-slate-200">
                          <strong className="font-mono-num text-amber-300">{opp.pvpElo} ELO</strong> ·{' '}
                          <strong className="font-mono-num text-sky-300">{meta.rating} OVR</strong> ·{' '}
                          <span className="text-slate-300">{meta.starPlayer}</span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => challengeOnlineClub(opp, sportId)}
                      className="mlbb-tile inline-flex shrink-0 items-center gap-1 border-amber-200 bg-gradient-to-b from-amber-400 to-orange-500 px-2.5 py-1.5 text-[10px] font-black uppercase text-slate-950"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      <span>Play</span>
                    </button>
                  </div>

                  {prediction && (
                    <div className="flex items-center gap-2 rounded-md border border-sky-400/20 bg-[#0b162d]/90 px-2 py-1 text-[10px]">
                      <span className="shrink-0 font-mono-num font-black text-emerald-300">
                        {prediction.winPct}% WIN
                      </span>
                      <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                        <div className="bg-emerald-400" style={{ width: `${prediction.winPct}%` }} />
                        {prediction.drawPct > 0 && (
                          <div className="bg-slate-400" style={{ width: `${prediction.drawPct}%` }} />
                        )}
                        <div className="bg-rose-400" style={{ width: `${prediction.lossPct}%` }} />
                      </div>
                      <span className="shrink-0 font-mono-num font-bold text-rose-300">
                        {prediction.lossPct}%
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: RANK PROGRESS, FRIEND CHALLENGE & RECENT HISTORY (Scroll-Safe 2-Column) */}
      {pvpTab === 'rank' && (
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 overflow-hidden">
          <section className="surface-card fm-scroll-pane flex min-h-0 flex-col justify-between rounded-2xl p-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-extrabold uppercase ${rankProgress.current.accentClass}`}>
                  <Crown className="h-3.5 w-3.5" />
                  {rankProgress.current.name}
                </span>
                <span className="font-mono-num text-xs font-bold text-sky-300">
                  {rankProgress.next ? `${rankProgress.next.minElo - franchise.pvp.elo} ELO to ${rankProgress.next.name}` : 'MAX TIER'}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900 ring-1 ring-white/10">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 via-cyan-400 to-amber-300"
                  style={{ width: `${rankProgress.progressPct}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {PVP_RANK_TIERS.filter((t) => t.minElo > 0).map((tier) => {
                  const reached = franchise.pvp.elo >= tier.minElo;
                  const claimed = claimedRanks.includes(tier.id);
                  const claimable = reached && !claimed;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      disabled={!claimable}
                      onClick={() => claimPvpRank(tier.id)}
                      title={`Reward: ${formatCurrency(tier.rewardCash, true)} + ${tier.rewardTokens}T`}
                      className={`inline-flex items-center justify-between rounded-lg border px-2 py-1.5 text-[10px] font-bold transition ${
                        claimable
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                          : claimed
                            ? 'border-slate-800 bg-slate-900/70 text-slate-400'
                            : 'border-slate-800/80 bg-slate-950/60 text-slate-300'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {claimed ? <Check className="h-3 w-3 text-emerald-400" /> : <Gift className="h-3 w-3" />}
                        {tier.name.split(' ')[0]}
                      </span>
                      <span className="font-mono-num">{tier.minElo}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <div className="flex min-h-0 flex-col gap-2.5 overflow-hidden">
            <section className="surface-card shrink-0 space-y-2 rounded-2xl p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Direct Friend Challenge ({activeConfig.shortName})
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono-num text-[10px] font-bold text-slate-200 hover:border-sky-400 hover:text-white"
                >
                  {copiedCode ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedCode ? 'Copied!' : `Code: ${myClubCode.slice(0, 8)}`}</span>
                </button>
              </div>
              <form onSubmit={(e) => void handleChallengeCode(e)} className="flex gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={friendQuery}
                    onChange={(e) => setFriendQuery(e.target.value)}
                    placeholder="Paste Friend Club Code or Name..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950/90 py-1.5 pl-8 pr-2 text-xs text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searchingFriend || !friendQuery.trim()}
                  className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-45"
                >
                  {searchingFriend ? '...' : 'Challenge'}
                </button>
              </form>
            </section>

            <section className="surface-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl p-3">
              <div className="mb-1.5 flex shrink-0 items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
                <h3 className="font-display text-sm font-bold uppercase text-white">Recent PvP Results</h3>
              </div>
              {franchise.pvp.history.length === 0 ? (
                <p className="text-[11px] text-slate-300">
                  Challenge any online club to earn ELO trophies, bonus cash, and Club Tokens.
                </p>
              ) : (
                <div className="fm-scroll-pane min-h-0 flex-1 space-y-1 pr-1">
                  {franchise.pvp.history.slice(0, 8).map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1 text-[11px]"
                    >
                      <span className="truncate text-slate-200">
                        vs <strong>{h.opponentName}</strong> ({getSportConfig(h.sportId).shortName})
                      </span>
                      <div className="flex shrink-0 items-center gap-2 font-mono-num">
                        <span className="font-bold text-white">
                          {h.userScore}–{h.oppScore}
                        </span>
                        <span className={`font-bold ${h.eloDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {h.eloDelta >= 0 ? `+${h.eloDelta}` : h.eloDelta}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL CLUB LADDER (Scroll-Safe Paginated) */}
      {pvpTab === 'ladder' && (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-2">
            <div className="flex items-center gap-1.5">
              <Globe2 className="h-4 w-4 text-sky-400" />
              <h3 className="font-display text-base font-bold uppercase text-white">Global Club Ladder</h3>
            </div>
            <span className="text-[10px] text-slate-300">Ranked by PvP ELO</span>
          </div>

          <div className="fm-scroll-pane min-h-0 flex-1 divide-y divide-slate-800/70">
            {leaderboard.map((club, idx) => {
              const rank = idx + 1;
              const isMe = club.uid === (user?.uid ?? 'me');
              return (
                <div
                  key={club.uid}
                  className={`flex items-center justify-between gap-2 px-4 py-2 text-xs ${
                    isMe ? 'bg-sky-500/15 font-bold text-white' : 'text-slate-200'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono-num text-[10px] font-bold ${
                        rank === 1
                          ? 'bg-amber-400/25 text-amber-300'
                          : rank <= 3
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {rank}
                    </span>
                    <span className="truncate">{club.clubName}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 font-mono-num">
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-cyan-300">
                      <Award className="h-3 w-3" />
                      {club.prestige}
                    </span>
                    <span className="font-bold text-amber-300">{club.pvpElo} ELO</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 4: OMNI-SPORT CLUB VS CLUB SHOWDOWN */}
      {pvpTab === 'omni' && (
        <div className="min-h-0 flex-1 overflow-hidden">
          <OmniShowdownPanel
            franchise={franchise}
            onlineClubs={onlineClubs}
            now={now}
            onLaunch={launchOmniShowdown}
            onSimNextLeg={simOmniShowdownLeg}
            onSimFull={simFullOmniShowdown}
            onDismiss={dismissOmniShowdown}
          />
        </div>
      )}

      {/* TAB 5: CLUB ASSOCIATIONS (4-6 MANAGERS) */}
      {pvpTab === 'association' && (
        <div className="min-h-0 flex-1 overflow-hidden">
          <AssociationPanel
            franchise={franchise}
            currentUid={myClubCode}
            association={association}
            loading={loadingAssociation}
            activeSportId={sportId}
            onSelectSport={setSportId}
            onCreate={createAssociation}
            onJoinCode={joinAssociationByCode}
            onRecruitPartner={recruitAssociationPartner}
            onLeave={leaveAssociation}
            onPlayMatch={playAssociationMatch}
            onClaimChest={claimAssociationChest}
          />
        </div>
      )}
    </div>
  );
};
