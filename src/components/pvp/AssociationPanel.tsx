import React, { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Crown,
  Gift,
  LogOut,
  Play,
  Plus,
  Shield,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import {
  ASSOCIATION_WEEKLY_CHESTS,
  ASSOCIATION_WEEKLY_MATCH_LIMIT,
  buildAssociationGroupLadder,
  getDivisionBadgeClass,
  MAX_ASSOCIATION_MEMBERS,
} from '../../engine/associations';
import type { ClubAssociation, FranchiseState, SportId } from '../../types/game';
import { formatCurrency } from '../../utils/format';

interface AssociationPanelProps {
  franchise: FranchiseState;
  currentUid: string;
  association: ClubAssociation | null;
  loading: boolean;
  activeSportId: SportId;
  onSelectSport: (sportId: SportId) => void;
  onCreate: (name: string, tag: string, color: string) => Promise<void>;
  onJoinCode: (code: string) => Promise<boolean>;
  onRecruitPartner: () => Promise<void>;
  onLeave: () => Promise<void>;
  onPlayMatch: (sportId: SportId) => Promise<void>;
  onClaimChest: (tier: 1 | 2 | 3) => void;
}

const EMBLEM_COLORS = ['#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

export const AssociationPanel: React.FC<AssociationPanelProps> = ({
  franchise,
  currentUid,
  association,
  loading,
  activeSportId,
  onSelectSport,
  onCreate,
  onJoinCode,
  onRecruitPartner,
  onLeave,
  onPlayMatch,
  onClaimChest,
}) => {
  const [nameInput, setNameInput] = useState(`${franchise.club.city} Alliance`);
  const [tagInput, setTagInput] = useState(franchise.club.shortCode.slice(0, 3));
  const [emblemColor, setEmblemColor] = useState(franchise.club.primaryColor || '#0EA5E9');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const groupLadder = useMemo(
    () => (association ? buildAssociationGroupLadder(association) : []),
    [association]
  );

  if (loading && !association) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center text-xs text-slate-400">
        Loading Club Association…
      </div>
    );
  }

  // NOT IN AN ASSOCIATION: FOUND OR JOIN BY CODE
  if (!association) {
    const handleFound = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!nameInput.trim() || busy) return;
      setBusy(true);
      try {
        await onCreate(nameInput, tagInput, emblemColor);
      } finally {
        setBusy(false);
      }
    };

    const handleJoin = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!joinCode.trim() || busy) return;
      setBusy(true);
      try {
        const ok = await onJoinCode(joinCode);
        if (ok) setJoinCode('');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <section className="surface-card rounded-2xl p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                4–6 Manager Alliances · Weekly Async Tournaments
              </p>
              <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                Club Associations
              </h3>
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Team up with up to <strong>6 managers</strong> (real friends via invite code or recruited partner clubs) to battle rival Associations each week, climb from <strong>Bronze → Diamond</strong>, and unlock Weekly Token Chests!
          </p>
        </section>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <form
            onSubmit={(e) => void handleFound(e)}
            className="surface-card space-y-3 rounded-2xl p-5"
          >
            <h4 className="font-display text-xl font-extrabold uppercase text-white">
              Found a New Association
            </h4>
            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-slate-300">Association Name</span>
                <input
                  type="text"
                  maxLength={36}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white focus:border-sky-400 focus:outline-none"
                  placeholder="e.g. Belgrade Champions Union"
                />
              </label>

              <div className="grid grid-cols-[120px_1fr] gap-3">
                <label className="block space-y-1">
                  <span className="font-bold text-slate-300">Tag (3–4)</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono-num uppercase text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>

                <div className="space-y-1">
                  <span className="block font-bold text-slate-300">Emblem Color</span>
                  <div className="flex items-center gap-1.5 pt-1">
                    {EMBLEM_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setEmblemColor(hex)}
                        className={`h-7 w-7 rounded-lg transition ${
                          emblemColor === hex ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-950' : ''
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Select color ${hex}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !nameInput.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Found Association (Free)</span>
            </button>
          </form>

          <form
            onSubmit={(e) => void handleJoin(e)}
            className="surface-card flex flex-col justify-between space-y-4 rounded-2xl p-5"
          >
            <div className="space-y-2.5">
              <h4 className="font-display text-xl font-extrabold uppercase text-white">
                Join Friend&apos;s Association
              </h4>
              <p className="text-xs text-slate-400">
                Enter an Association Invite Code (e.g., <code className="text-sky-300">BGD-492</code>) shared by a friend to join their 6-club roster immediately.
              </p>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Paste Invite Code (e.g. FMA-742)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono-num text-sm uppercase text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !joinCode.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              <span>Join by Invite Code</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ACTIVE ASSOCIATION HQ
  const myMember = association.members.find((m) => m.uid === currentUid);
  const myMatchesPlayed = myMember?.matchesPlayedThisWeek ?? 0;
  const matchesLeft = franchise.devFastMode
    ? 99
    : Math.max(0, ASSOCIATION_WEEKLY_MATCH_LIMIT - myMatchesPlayed);
  const sameWeek = franchise.associationWeekKey === association.seasonWeekKey;
  const claimedChests = sameWeek ? (franchise.associationClaimedChests ?? []) : [];

  const handleCopyInvite = () => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(association.code);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4">
      {/* Association Banner */}
      <section className="surface-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl font-display text-base font-black text-white shadow-lg"
              style={{ backgroundColor: association.emblemColor }}
            >
              {association.tag}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                  {association.name}
                </h3>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase ${getDivisionBadgeClass(association.division)}`}
                >
                  <Crown className="h-3 w-3" />
                  {association.division} Div
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Week {association.seasonWeekKey} · {association.members.length}/{MAX_ASSOCIATION_MEMBERS} Clubs ·{' '}
                <strong className="font-mono-num text-amber-300">{association.weeklyPoints} Weekly Pts</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 font-mono-num text-xs font-bold text-sky-200 hover:bg-sky-500/25"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Code Copied!' : `Invite: ${association.code}`}</span>
            </button>

            {association.members.length < MAX_ASSOCIATION_MEMBERS && (
              <button
                type="button"
                onClick={() => void onRecruitPartner()}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                title="Add a partner club so your Association can compete with a full 6-club roster"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Recruit Partner</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void onLeave()}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-400 hover:border-rose-500/50 hover:text-rose-300"
              title="Leave Association"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Weekly Milestone Chests */}
      <section className="surface-card space-y-3 rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <h4 className="inline-flex items-center gap-1.5 font-display text-lg font-extrabold uppercase text-white">
            <Gift className="h-4 w-4 text-amber-400" />
            Weekly Association Chests
          </h4>
          <span className="font-mono-num text-xs font-bold text-amber-300">
            {association.weeklyPoints} / 220 Pts
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {ASSOCIATION_WEEKLY_CHESTS.map((chest) => {
            const reached = association.weeklyPoints >= chest.pointsRequired;
            const claimed = claimedChests.includes(chest.tier);
            const claimable = reached && !claimed;
            return (
              <div
                key={chest.tier}
                className={`flex flex-col justify-between gap-2 rounded-xl border p-3 text-xs ${
                  claimable
                    ? 'border-amber-400/70 bg-amber-950/30'
                    : claimed
                      ? 'border-emerald-500/35 bg-emerald-950/15'
                      : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{chest.label}</span>
                    <span className="font-mono-num text-[10px] font-bold text-slate-400">
                      {chest.pointsRequired} Pts
                    </span>
                  </div>
                  <p className="mt-1 font-mono-num text-[11px] font-bold text-emerald-300">
                    +{formatCurrency(chest.rewardCash, true)} ·{' '}
                    <span className="inline-flex items-center gap-0.5 text-amber-300">
                      <Coins className="h-3 w-3" />+{chest.rewardTokens}T
                    </span>{' '}
                    · <span className="text-cyan-300">+{chest.rewardPrestige} Pres</span>
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!claimable}
                  onClick={() => onClaimChest(chest.tier)}
                  className={`w-full rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                    claimable
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : claimed
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-900 text-slate-500'
                  }`}
                >
                  {claimed ? 'Claimed ✓' : claimable ? 'Claim Chest' : `Need ${chest.pointsRequired - association.weeklyPoints} more pts`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Weekly Tournament Play + 4-Association Group Standings + Members */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_1fr]">
        {/* Play Tournament Tie + Group Ladder */}
        <section className="surface-card space-y-4 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-lg font-extrabold uppercase text-white">
                Weekly Association Tournament
              </h4>
              <p className="text-[11px] text-slate-400">
                Win = +30 Pts · Draw = +15 Pts · Loss = +8 Pts (Finish 180+ Pts to promote!)
              </p>
            </div>
            <span className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono-num text-[11px] font-bold text-sky-300">
              {franchise.devFastMode
                ? 'Fast Mode ∞'
                : `${myMatchesPlayed}/${ASSOCIATION_WEEKLY_MATCH_LIMIT} Ties Played`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <select
              value={activeSportId}
              onChange={(e) => onSelectSport(e.target.value as SportId)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-bold text-white outline-none"
              aria-label="Select sport for Association match"
            >
              {franchise.unlockedSports.map((sid) => (
                <option key={sid} value={sid}>
                  {getSportConfig(sid).shortName}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={matchesLeft <= 0}
              onClick={() => void onPlayMatch(activeSportId)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>
                {matchesLeft > 0
                  ? `Play ${getSportConfig(activeSportId).shortName} Association Tie`
                  : 'Weekly Ties Complete (Resets Next Week)'}
              </span>
            </button>
          </div>

          {/* 4-Association Weekly Group Table */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Weekly Group Standings ({association.division} Division)
            </p>
            {groupLadder.map((row, idx) => (
              <div
                key={row.id}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                  row.isUserAssociation
                    ? 'border-sky-400/50 bg-sky-500/15 font-bold text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded font-mono-num text-[11px] font-extrabold ${
                      idx === 0
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="font-mono-num text-[10px] text-sky-300">[{row.tag}]</span>
                  <span>{row.name}</span>
                  {idx === 0 && (
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-emerald-300">
                      Promote
                    </span>
                  )}
                </div>
                <span className="font-mono-num font-extrabold text-amber-300">
                  {row.points} pts
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Association Member Roster */}
        <section className="surface-card space-y-3 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <h4 className="inline-flex items-center gap-1.5 font-display text-lg font-extrabold uppercase text-white">
              <Shield className="h-4 w-4 text-sky-400" />
              Association Roster ({association.members.length}/{MAX_ASSOCIATION_MEMBERS})
            </h4>
            <Trophy className="h-4 w-4 text-amber-400" />
          </div>

          <div className="space-y-2">
            {[...association.members]
              .sort((a, b) => b.weeklyPoints - a.weeklyPoints)
              .map((m) => (
                <div
                  key={m.uid}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                    m.uid === currentUid
                      ? 'border-sky-400/45 bg-sky-500/10'
                      : 'border-slate-800 bg-slate-950/65'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-[10px] font-black text-white"
                      style={{ backgroundColor: m.primaryColor }}
                    >
                      {m.shortCode}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-white">
                        {m.clubName}
                        {m.uid === association.founderUid && (
                          <span className="ml-1.5 rounded bg-amber-400/20 px-1 py-0.5 text-[9px] font-bold text-amber-300">
                            Founder
                          </span>
                        )}
                        {m.isBot && (
                          <span className="ml-1.5 rounded bg-slate-800 px-1 py-0.5 text-[9px] font-semibold text-slate-400">
                            Partner
                          </span>
                        )}
                      </p>
                      <p className="font-mono-num text-[10px] text-slate-400">
                        ELO {m.pvpElo} · {m.matchesPlayedThisWeek}/{ASSOCIATION_WEEKLY_MATCH_LIMIT} ties
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-num font-extrabold text-amber-300">
                    +{m.weeklyPoints} pts
                  </span>
                </div>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
};
