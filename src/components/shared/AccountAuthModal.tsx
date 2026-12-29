import React, { useState } from 'react';
import { CheckCircle2, Cloud, KeyRound, LogIn, LogOut, Mail, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useGame } from '../../context/GameContext';

interface AccountAuthModalProps {
  onClose: () => void;
  initialMode?: 'signup' | 'signin';
}

export const AccountAuthModal: React.FC<AccountAuthModalProps> = ({
  onClose,
  initialMode = 'signup',
}) => {
  const {
    storageMode,
    user,
    signInGoogle,
    signUpEmail,
    signInEmail,
    sendResetPassword,
    signOutUser,
  } = useGame();

  const [mode, setMode] = useState<'signup' | 'signin' | 'reset'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const isLinkedPermanent = storageMode === 'firebase' && Boolean(user && !user.isAnonymous);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      const res = await sendResetPassword(trimmedEmail);
      setBusy(false);
      if (res.ok) setInfo('Reset link sent! Check your email inbox.');
      else setError(res.error ?? 'Could not send reset email.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    const res =
      mode === 'signup'
        ? await signUpEmail(trimmedEmail, password, displayName)
        : await signInEmail(trimmedEmail, password);
    setBusy(false);

    if (res.ok) {
      onClose();
    } else {
      setError(res.error ?? 'Authentication failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/85 p-3">
      <div className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-sky-400/35 bg-[#0b1324] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-sky-400" />
            <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-white">
              Cloud Account & Sync
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:text-white"
            aria-label="Close account modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="fm-scroll-pane space-y-3 p-4 text-xs">
          {storageMode !== 'firebase' ? (
            <div className="rounded-xl border border-amber-400/40 bg-amber-950/30 p-3 text-amber-100">
              <p className="font-bold">Local Demo Storage Active</p>
              <p className="mt-1 text-[11px] text-amber-200/85">
                Configure your Firebase environment keys (<code className="text-amber-100">VITE_FIREBASE_*</code>) to enable Google & Email cloud sync across devices.
              </p>
            </div>
          ) : isLinkedPermanent ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/25 p-3">
                <div className="flex items-center gap-2 text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="font-bold uppercase tracking-wider">Cloud Save Protected</span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-white">
                  {user?.displayName || user?.email || 'Verified Manager'}
                </p>
                {user?.email && <p className="text-[11px] text-slate-300">{user.email}</p>}
                <p className="mt-1 font-mono-num text-[10px] text-slate-400">
                  Manager ID: {user?.uid.slice(0, 12)}…
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await signOutUser();
                  setBusy(false);
                  onClose();
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 font-bold text-rose-200 hover:bg-rose-900/50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out & Switch Account</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-2 rounded-xl border border-sky-400/30 bg-sky-950/25 p-2.5 text-[11px] text-sky-100">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <p>
                  You are currently playing as a <strong>Guest</strong>. Create an account or sign in with Google to back up your club and play across devices.
                </p>
              </div>

              {/* Google Quick Button */}
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setError(null);
                  setBusy(true);
                  await signInGoogle();
                  setBusy(false);
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-slate-950 shadow hover:bg-slate-100 disabled:opacity-60"
              >
                <Cloud className="h-4 w-4 text-sky-600" />
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <div className="h-px flex-1 bg-slate-800" />
                <span>Or with Email</span>
                <div className="h-px flex-1 bg-slate-800" />
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                    setInfo(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 font-bold ${
                    mode === 'signup' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <UserPlus className="h-3 w-3" />
                  <span>Create</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setInfo(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 font-bold ${
                    mode === 'signin' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <LogIn className="h-3 w-3" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setError(null);
                    setInfo(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 font-bold ${
                    mode === 'reset' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <KeyRound className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-2">
                {mode === 'signup' && (
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Manager Name (optional)"
                    maxLength={32}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                )}
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    autoComplete="email"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
                {mode !== 'reset' && (
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'Create password (min 6 chars)' : 'Password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                )}

                {error && (
                  <p className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200">
                    {error}
                  </p>
                )}
                {info && (
                  <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200">
                    {info}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-sky-500 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-sky-400 disabled:opacity-60"
                >
                  {busy
                    ? 'Please wait…'
                    : mode === 'signup'
                      ? 'Create Account & Save Club'
                      : mode === 'signin'
                        ? 'Sign In & Load Cloud Club'
                        : 'Send Password Reset Email'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
