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
  getPvpRankProgress,
  PVP_RANK_TIERS,
  snapshotToLeagueTeam,
} from '../engine/pvp';
import type { SportId } from '../types/game';
import { AssociationPanel } from '../components/pvp/AssociationPanel';
import { OmniShowdownPanel } from '../components/pvp/OmniShowdownPanel';
import { ClubShield } from '../components/shared/ClubShield';
import { MatchOddsBar } from '../components/shared/MatchOddsBar';
import { SportPills } from '../components/shared/SportPills';
import { formatCurrency } from '../utils/format';

type PvpHubTab = 'arena' | 'omni' | 'association';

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

  const [pvpTab, setPvpTab] = useState<PvpHubTab>('arena');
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

  if (!franchise) return null;

  const activeConfig = getSportConfig(sportId);
  const division = franchise.sports[sportId];
  const userTeam = division?.teams.find((t) => t.isUser);
  const opponentsForSport = onlineClubs.filter((c) => Boolean(c.sportRatings[sportId]));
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
            Async Online Multiplayer · Firebase Spark
          </p>
          <h2 className="font-display text-2xl font-extrabold uppercase text-white">
            PvP Arena, Omni-Derby &amp; Associations
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs">
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            <span className="font-mono-num font-bold text-white">{franchise.pvp.elo} ELO</span>
            <span className="text-slate-500">|</span>
            <span className="font-mono-num text-emerald-300">{franchise.pvp.wins}W</span>
            <span className="font-mono-num text-slate-400">{franchise.pvp.draws}D</span>
            <span className="font-mono-num text-rose-300">{franchise.pvp.losses}L</span>
          </div>

          <button
            type="button"
            disabled={loadingOnlineClubs}
            onClick={() => {
              void refreshOnlineClubs();
              void refreshAssociation();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingOnlineClubs ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* 3-Tab Multiplayer Mode Bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/80 p-1.5 text-xs">
        {([
          { id: 'arena', label: 'Ranked Arena', icon: Swords, badge: null },
          {
            id: 'omni',
            label: 'Omni-Sport Derby',
            icon: Flame,
            badge:
              franchise.activeOmniShowdown?.status === 'in_progress'
                ? `${franchise.activeOmniShowdown.userWins}-${franchise.activeOmniShowdown.oppWins}`
                : null,
          },
          {
            id: 'association',
            label: association ? `Association [${association.tag}]` : 'Associations (4-6)',
            icon: Users,
            badge: association ? `${association.weeklyPoints} pts` : null,
          },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = pvpTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPvpTab(tab.id)}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-extrabold transition ${
                active
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-black ${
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

      {/* TAB 2: OMNI-SPORT CLUB VS CLUB SHOWDOWN */}
      {pvpTab === 'omni' && (
        <OmniShowdownPanel
          franchise={franchise}
          onlineClubs={onlineClubs}
          now={now}
          onLaunch={launchOmniShowdown}
          onSimNextLeg={simOmniShowdownLeg}
          onSimFull={simFullOmniShowdown}
          onDismiss={dismissOmniShowdown}
        />
      )}

      {/* TAB 3: CLUB ASSOCIATIONS (4-6 MANAGERS) */}
      {pvpTab === 'association' && (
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
      )}

      {/* TAB 1: RANKED ARENA & LEADERBOARD */}
      {pvpTab === 'arena' && (
        <div className="space-y-4">
      {/* PvP Ranked Division Progress & Direct Friend Challenge */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.35fr_1fr]">
        <section className="surface-card space-y-2.5 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-extrabold uppercase ${rankProgress.current.accentClass}`}
              >
                <Crown className="h-3.5 w-3.5" />
                {rankProgress.current.name}
              </span>
              <span className="text-xs text-slate-400">
                {rankProgress.next
                  ? `${rankProgress.next.minElo - franchise.pvp.elo} ELO to ${rankProgress.next.name}`
                  : 'Maximum PvP Tier Reached!'}
              </span>
            </div>
            <span className="font-mono-num text-xs font-bold text-sky-300">
              {rankProgress.progressPct}%
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900 ring-1 ring-white/10">
            <div
              className="h-full bg-gradient-to-r from-sky-500 via-cyan-400 to-amber-300 transition-all duration-300"
              style={{ width: `${rankProgress.progressPct}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-1.5 pt-0.5">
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
                  title={`Reward: ${formatCurrency(tier.rewardCash, true)} + ${tier.rewardTokens} Tokens + ${tier.rewardPrestige} Prestige`}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                    claimable
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : claimed
                        ? 'border-slate-800 bg-slate-900/70 text-slate-500'
                        : 'border-slate-800/80 bg-slate-950/60 text-slate-400'
                  }`}
                >
                  {claimed ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Gift className={`h-3 w-3 ${claimable ? 'text-emerald-300' : 'text-slate-500'}`} />
                  )}
                  <span>{`${tier.name.split(' ')[0]} (${tier.minElo})`}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="surface-card space-y-2.5 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              Direct Friend Challenge
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-mono-num text-[10px] font-bold text-slate-300 hover:border-sky-400 hover:text-white"
              title="Copy your Club Code to share with friends"
            >
              {copiedCode ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              <span>{copiedCode ? 'Copied!' : `My Code: ${myClubCode.slice(0, 8)}`}</span>
            </button>
          </div>
          <form onSubmit={(e) => void handleChallengeCode(e)} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={friendQuery}
                onChange={(e) => setFriendQuery(e.target.value)}
                placeholder="Paste Friend Club Code or Name..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searchingFriend || !friendQuery.trim()}
              className="shrink-0 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-45"
            >
              {searchingFriend ? '...' : 'Challenge'}
            </button>
          </form>
          <p className="text-[10px] text-slate-500">
            {`Searches live online clubs & global rivals for ${activeConfig.shortName} (1 Energy).`}
          </p>
        </section>
      </div>

      <SportPills
        unlockedSports={franchise.unlockedSports}
        activeSportId={sportId}
        onSelect={setSportId}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
        {/* LEFT: Challengeable Online Clubs */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              {`${activeConfig.shortName} Online Opponents (${opponentsForSport.length})`}
            </h3>
            <span className="text-[11px] text-slate-400">1 Match Energy · Live 3D Broadcast</span>
          </div>

          {opponentsForSport.map((opp) => {
            const meta = opp.sportRatings[sportId]!;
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
                className="surface-card space-y-2.5 rounded-2xl p-3.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ClubShield
                      shortCode={opp.shortCode}
                      primaryColor={opp.primaryColor}
                      secondaryColor={opp.secondaryColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="truncate text-sm font-bold text-white">{opp.clubName}</h4>
                        {!opp.isBot ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                            <UserCheck className="h-2.5 w-2.5" />
                            <span>Live Player</span>
                          </span>
                        ) : (
                          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-400">
                            Global Rival
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {opp.city} · <strong className="font-mono-num text-amber-300">{`${opp.pvpElo} ELO`}</strong> ·{' '}
                        <strong className="font-mono-num text-sky-300">{`${meta.rating} OVR`}</strong> ·{' '}
                        <span className="capitalize">{meta.tactic}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{`Star: ${meta.starPlayer}`}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => challengeOnlineClub(opp, sportId)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-400"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    <span>3D Match</span>
                  </button>
                </div>

                {prediction && (
                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2">
                    <MatchOddsBar
                      prediction={prediction}
                      compact
                      showEdges={false}
                      userLabel="Your Win"
                      oppLabel={`${opp.shortCode} Win`}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* RIGHT: Global Leaderboard + Recent PvP History */}
        <div className="space-y-4">
          <section className="surface-card overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-1.5">
                <Globe2 className="h-4 w-4 text-sky-400" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Global Club Ladder
                </h3>
              </div>
              <span className="text-[10px] text-slate-400">Ranked by PvP ELO</span>
            </div>

            <div className="divide-y divide-slate-800/70">
              {leaderboard.slice(0, 8).map((club, idx) => {
                const isMe = club.uid === (user?.uid ?? 'me');
                return (
                  <div
                    key={club.uid}
                    className={`flex items-center justify-between gap-2 px-4 py-2.5 text-xs ${
                      isMe ? 'bg-sky-500/15 font-bold text-white' : 'text-slate-300'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono-num text-[11px] font-bold ${
                          idx === 0
                            ? 'bg-amber-400/25 text-amber-300'
                            : idx <= 2
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="truncate">{club.clubName}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 font-mono-num">
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-cyan-300">
                        <Award className="h-3 w-3" />
                        {club.prestige}
                      </span>
                      <span className="font-bold text-amber-300">{club.pvpElo}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="surface-card rounded-2xl p-4">
            <div className="mb-2 flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-emerald-400" />
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Recent PvP Results
              </h3>
            </div>
            {franchise.pvp.history.length === 0 ? (
              <p className="text-xs text-slate-400">
                Challenge any online club to earn ELO trophies, bonus Euro payouts, and Club Tokens.
              </p>
            ) : (
              <div className="space-y-1.5">
                {franchise.pvp.history.slice(0, 5).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <span className="truncate text-slate-200">
                      vs <strong>{h.opponentName}</strong> ({getSportConfig(h.sportId).shortName})
                    </span>
                    <div className="flex shrink-0 items-center gap-2 font-mono-num">
                      <span className="font-bold text-white">
                        {h.userScore}–{h.oppScore}
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          h.eloDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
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
        </div>
      )}
    </div>
  );
};
