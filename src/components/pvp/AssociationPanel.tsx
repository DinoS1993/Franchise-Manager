import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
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
  const [rightTab, setRightTab] = useState<'chests' | 'roster'>('chests');
  const [sportMenuOpen, setSportMenuOpen] = useState(false);

  const groupLadder = useMemo(
    () => (association ? buildAssociationGroupLadder(association) : []),
    [association]
  );

  if (loading && !association) {
    return (
      <div className="surface-card flex h-full items-center justify-center rounded-2xl p-6 text-center text-xs text-slate-400">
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
      <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
        <section className="surface-card flex shrink-0 items-center justify-between gap-3 rounded-xl px-3 py-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-400/40 bg-sky-500/15 text-sky-300">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold uppercase text-white sm:text-lg">
                Club Associations
              </h3>
              <p className="text-[10px] text-slate-400">
                Team up with up to 6 managers to battle rival Alliances weekly, climb Bronze → Diamond, and claim Token Chests.
              </p>
            </div>
          </div>
        </section>

        <div className="grid min-h-0 flex-1 grid-cols-2 gap-2.5 overflow-hidden">
          <form
            onSubmit={(e) => void handleFound(e)}
            className="surface-card fm-scroll-pane flex min-h-0 flex-col justify-between gap-2 rounded-2xl p-3"
          >
            <div className="space-y-2">
              <h4 className="font-display text-base font-extrabold uppercase text-white">
                Found a New Association
              </h4>
              <label className="block space-y-0.5 text-[11px]">
                <span className="font-bold text-slate-300">Association Name</span>
                <input
                  type="text"
                  maxLength={36}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                  placeholder="e.g. Belgrade Champions Union"
                />
              </label>

              <div className="grid grid-cols-[90px_1fr] gap-2">
                <label className="block space-y-0.5 text-[11px]">
                  <span className="font-bold text-slate-300">Tag (3–4)</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono-num text-xs uppercase text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>

                <div className="space-y-0.5 text-[11px]">
                  <span className="block font-bold text-slate-300">Emblem Color</span>
                  <div className="flex items-center gap-1 pt-0.5">
                    {EMBLEM_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setEmblemColor(hex)}
                        className={`h-6 w-6 rounded-md transition ${
                          emblemColor === hex ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-950' : ''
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
              className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Found Association (Free)</span>
            </button>
          </form>

          <form
            onSubmit={(e) => void handleJoin(e)}
            className="surface-card fm-scroll-pane flex min-h-0 flex-col justify-between gap-2 rounded-2xl p-3"
          >
            <div className="space-y-2">
              <h4 className="font-display text-base font-extrabold uppercase text-white">
                Join Friend&apos;s Association
              </h4>
              <p className="text-[11px] text-slate-400">
                Enter an Association Invite Code (e.g., <code className="text-sky-300">BGD-492</code>) shared by a friend to join immediately.
              </p>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Paste Invite Code (e.g. FMA-742)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono-num text-xs uppercase text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !joinCode.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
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
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      {/* Compact Association Header */}
      <section className="surface-card flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-1.5">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-xs font-black text-white shadow"
            style={{ backgroundColor: association.emblemColor }}
          >
            {association.tag}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-base font-extrabold uppercase text-white sm:text-lg">
                {association.name}
              </h3>
              <span
                className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${getDivisionBadgeClass(association.division)}`}
              >
                <Crown className="h-2.5 w-2.5" />
                {association.division}
              </span>
            </div>
            <p className="text-[10px] text-slate-400">
              Wk {association.seasonWeekKey} · {association.members.length}/{MAX_ASSOCIATION_MEMBERS} Clubs ·{' '}
              <strong className="font-mono-num text-amber-300">{association.weeklyPoints} Pts</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 font-mono-num text-[10px] font-bold text-sky-200 hover:bg-sky-500/25"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied!' : association.code}</span>
          </button>

          {association.members.length < MAX_ASSOCIATION_MEMBERS && (
            <button
              type="button"
              onClick={() => void onRecruitPartner()}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              <UserPlus className="h-3 w-3" />
              <span>Recruit</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onLeave()}
            className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 p-1 text-slate-400 hover:border-rose-500/50 hover:text-rose-300"
            title="Leave Association"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Always-Horizontal 2-Column Body */}
      <div className="grid min-h-0 flex-1 grid-cols-[1.15fr_1fr] gap-2.5 overflow-hidden">
        {/* LEFT: Weekly Tournament Play + 4-Association Group Ladder */}
        <section className="surface-card flex min-h-0 flex-col justify-between gap-2 overflow-hidden rounded-2xl p-2.5">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <h4 className="font-display text-sm font-extrabold uppercase text-white">
              Weekly Tournament
            </h4>
            <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono-num text-[10px] font-bold text-sky-300">
              {franchise.devFastMode
                ? 'Fast ∞'
                : `${myMatchesPlayed}/${ASSOCIATION_WEEKLY_MATCH_LIMIT} Ties`}
            </span>
          </div>

          <div className="relative flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/75 p-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setSportMenuOpen((v) => !v)}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:border-sky-400"
                aria-label="Select sport for Association match"
                aria-expanded={sportMenuOpen}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: getSportConfig(activeSportId).accentColor }}
                />
                <span>{getSportConfig(activeSportId).shortName}</span>
                <ChevronDown className={`h-3 w-3 text-slate-400 transition-transform ${sportMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {sportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setSportMenuOpen(false)}
                  />
                  <div className="absolute left-0 top-full z-40 mt-1 min-w-[150px] rounded-xl border border-sky-400/45 bg-[#0a1222] p-1 shadow-2xl">
                    {franchise.unlockedSports.map((sid) => {
                      const cfg = getSportConfig(sid);
                      const active = sid === activeSportId;
                      return (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => {
                            onSelectSport(sid);
                            setSportMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                            active
                              ? 'bg-sky-500/20 text-sky-200'
                              : 'text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cfg.accentColor }}
                            />
                            <span>{cfg.shortName}</span>
                          </span>
                          {active && <Check className="h-3 w-3 text-sky-300" />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={matchesLeft <= 0}
              onClick={() => void onPlayMatch(activeSportId)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
            >
              <Play className="h-3 w-3 fill-current" />
              <span className="truncate">
                {matchesLeft > 0
                  ? `Play ${getSportConfig(activeSportId).shortName} Tie`
                  : 'Weekly Ties Complete'}
              </span>
            </button>
          </div>

          <div className="fm-scroll-pane flex min-h-0 flex-1 flex-col gap-1 pr-1">
            {groupLadder.map((row, idx) => (
              <div
                key={row.id}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1 text-[11px] ${
                  row.isUserAssociation
                    ? 'border-sky-400/50 bg-sky-500/15 font-bold text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-200'
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono-num text-[10px] font-extrabold ${
                      idx === 0
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-slate-900 text-slate-300'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="font-mono-num text-[10px] text-sky-300">[{row.tag}]</span>
                  <span className="truncate">{row.name}</span>
                  {idx === 0 && (
                    <span className="shrink-0 rounded bg-emerald-500/20 px-1 py-0.5 text-[8px] font-extrabold uppercase text-emerald-300">
                      Promote
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-mono-num font-extrabold text-amber-300">
                  {row.points} pts
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* RIGHT: Sub-tabbed Chests & Alliance Roster */}
        <section className="surface-card flex min-h-0 flex-col gap-2 overflow-hidden rounded-2xl p-2.5">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRightTab('chests')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-extrabold ${
                  rightTab === 'chests'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-900 text-slate-200 hover:text-white'
                }`}
              >
                <Gift className="h-3 w-3" />
                <span>Chests ({association.weeklyPoints}/220)</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('roster')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-extrabold ${
                  rightTab === 'roster'
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-slate-900 text-slate-200 hover:text-white'
                }`}
              >
                <Shield className="h-3 w-3" />
                <span>Roster ({association.members.length}/{MAX_ASSOCIATION_MEMBERS})</span>
              </button>
            </div>
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
          </div>

          {rightTab === 'chests' ? (
            <div className="fm-scroll-pane flex min-h-0 flex-1 flex-col gap-1.5 pr-1">
              {ASSOCIATION_WEEKLY_CHESTS.map((chest) => {
                const reached = association.weeklyPoints >= chest.pointsRequired;
                const claimed = claimedChests.includes(chest.tier);
                const claimable = reached && !claimed;
                return (
                  <div
                    key={chest.tier}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
                      claimable
                        ? 'border-amber-400/70 bg-amber-950/30'
                        : claimed
                          ? 'border-emerald-500/35 bg-emerald-950/15'
                          : 'border-slate-800 bg-slate-950/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white">
                        {chest.label}{' '}
                        <span className="font-mono-num text-[10px] text-slate-300">
                          ({chest.pointsRequired} Pts)
                        </span>
                      </p>
                      <p className="font-mono-num text-[10px] font-bold text-emerald-300">
                        +{formatCurrency(chest.rewardCash, true)} ·{' '}
                        <span className="inline-flex items-center gap-0.5 text-amber-300">
                          <Coins className="h-2.5 w-2.5" />+{chest.rewardTokens}T
                        </span>{' '}
                        · <span className="text-cyan-300">+{chest.rewardPrestige}P</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!claimable}
                      onClick={() => onClaimChest(chest.tier)}
                      className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold transition ${
                        claimable
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : claimed
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      {claimed ? 'Claimed ✓' : claimable ? 'Claim' : `-${chest.pointsRequired - association.weeklyPoints}p`}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-1.5 pr-1">
              {[...association.members]
                .sort((a, b) => b.weeklyPoints - a.weeklyPoints)
                .map((m) => (
                  <div
                    key={m.uid}
                    className={`flex items-center justify-between gap-1.5 rounded-xl border px-2 py-1.5 text-[10px] ${
                      m.uid === currentUid
                        ? 'border-sky-400/45 bg-sky-500/10'
                        : 'border-slate-800 bg-slate-950/65'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded font-display text-[9px] font-black text-white"
                        style={{ backgroundColor: m.primaryColor }}
                      >
                        {m.shortCode}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white">{m.clubName}</p>
                        <p className="font-mono-num text-[9px] text-slate-400">
                          ELO {m.pvpElo} · {m.matchesPlayedThisWeek}/{ASSOCIATION_WEEKLY_MATCH_LIMIT}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-num font-extrabold text-amber-300">
                      +{m.weeklyPoints}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
