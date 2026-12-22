import React, { useState } from 'react';
import { CalendarCheck, CalendarRange, ClipboardCheck, Moon, Sun } from 'lucide-react';
import { ORGANIZATION } from '../data/organization';
import { ThemeMode } from '../types/attendance';
import { BrandLogo } from './EmployeeAvatar';

interface SignInScreenProps {
  onSignIn: (
    action: 'sign-in' | 'sign-up',
    email: string,
    password: string
  ) => Promise<string | null>;
  onGoogleSignIn: () => Promise<void>;
  theme: ThemeMode;
  onToggleTheme: () => void;
  errorMessage: string | null;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({
  onSignIn,
  onGoogleSignIn,
  theme,
  onToggleTheme,
  errorMessage,
}) => {
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogle = async () => {
    setGoogleLoading(true);
    setNotice(null);
    try {
      await onGoogleSignIn();
    } finally {
      // On success the browser navigates to Google; this only matters if it failed to start.
      setGoogleLoading(false);
    }
  };
  const [action, setAction] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setNotice(null);
    try {
      const message = await onSignIn(action, email, password);
      if (message) {
        setNotice(message);
        setAction('sign-in');
        setPassword('');
      }
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B8331A]';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Clean top bar */}
      <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 lg:px-10 flex items-center justify-between gap-4">
        <div className="inline-flex items-center gap-3">
          <BrandLogo size="sm" />
          <span className="font-display text-base font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
            {ORGANIZATION.shortName}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle appearance"
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              Light
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-slate-500" />
              Dark
            </>
          )}
        </button>
      </header>

      {/* Main split */}
      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:px-6 lg:px-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 items-stretch rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Left: Organization overview */}
          <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-between bg-slate-950 text-white">
            <div className="space-y-6">
              <p className="text-xs font-medium tracking-wide text-amber-300/90">
                {ORGANIZATION.legalName} · {ORGANIZATION.tagline}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
                Employee Attendance Portal
              </h1>
              <p className="max-w-lg text-sm sm:text-base leading-relaxed text-slate-300">
                Each K-Learn World team member gets a private workspace to record daily check-ins, track monthly hours, and submit leave or campus-duty requests.
              </p>

              <div className="pt-4 space-y-4 border-t border-slate-800">
                <div className="flex items-start gap-3.5">
                  <CalendarCheck className="h-5 w-5 text-[#E25B40] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Personal Check-In & Check-Out
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Log your daily arrival, departure, work mode, and campus visit location in one click.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3.5">
                  <CalendarRange className="h-5 w-5 text-[#E25B40] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Private Monthly Calendar & History
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      View only your own attendance log, payable days, total hours, and exportable records.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3.5">
                  <ClipboardCheck className="h-5 w-5 text-[#E25B40] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Leave & Regularization Requests
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Submit leave, WFH, on-duty, or correction requests directly for director approval.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-10 text-xs text-slate-400 space-y-0.5">
              <div>{ORGANIZATION.officeHours}</div>
              <div>{ORGANIZATION.addressLines.join(', ')}</div>
            </div>
          </div>

          {/* Right: Email Sign-In panel */}
          <div className="lg:col-span-5 p-8 sm:p-12 flex flex-col justify-center">
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                  {action === 'sign-in' ? 'Sign in to your account' : 'Create your account'}
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Use your work email to access your personal attendance sheet. Administrators automatically see the team console after sign-in.
                </p>
              </div>

              {errorMessage && (
                <div role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 leading-relaxed">
                  {errorMessage}
                </div>
              )}

              {notice && !errorMessage && (
                <div role="status" className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                  {notice}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleGoogle()}
                disabled={googleLoading || loading}
                className="w-full h-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#B8331A]"
              >
                <img
                  src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/google/google-original.svg"
                  alt=""
                  aria-hidden="true"
                  className="h-5 w-5"
                />
                {googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}
              </button>

              <div className="flex items-center gap-3" aria-hidden="true">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span className="text-xs text-slate-500 dark:text-slate-400">or use email</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="signin-email" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Work email
                  </label>
                  <input
                    id="signin-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@klearnworld.com"
                    className={inputClass}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="signin-password" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <input
                    id="signin-password"
                    type="password"
                    required
                    minLength={action === 'sign-up' ? 8 : undefined}
                    autoComplete={action === 'sign-up' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-lg bg-[#B8331A] hover:bg-[#9A2914] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#B8331A]"
                >
                  {loading
                    ? 'Please wait...'
                    : action === 'sign-in'
                      ? 'Sign in'
                      : 'Create account'}
                </button>
              </form>

              <p className="text-sm text-slate-600 dark:text-slate-300">
                {action === 'sign-in' ? 'New to the portal?' : 'Already have an account?'}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAction(action === 'sign-in' ? 'sign-up' : 'sign-in');
                    setNotice(null);
                  }}
                  className="font-semibold text-[#B8331A] dark:text-[#E25B40] hover:underline"
                >
                  {action === 'sign-in' ? 'Create an account' : 'Sign in'}
                </button>
              </p>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Your attendance records are private to your account and synced securely with {ORGANIZATION.shortName}.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
