import React, { useState } from 'react';
import { LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { ORGANIZATION } from '../data/organization';
import { BrandLogo } from './EmployeeAvatar';

interface AccessRestrictedScreenProps {
  email: string;
  onCheckAgain: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const AccessRestrictedScreen: React.FC<AccessRestrictedScreenProps> = ({
  email,
  onCheckAgain,
  onSignOut,
}) => {
  const [checking, setChecking] = useState(false);

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onCheckAgain();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 sm:p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <span className="font-display text-base font-bold tracking-tight text-slate-950 dark:text-white">
              {ORGANIZATION.shortName}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>

        <div className="space-y-3">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-400">
            <ShieldAlert className="h-5 w-5" />
          </div>

          <h1 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            Email not authorized
          </h1>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Only employee Google accounts added by the {ORGANIZATION.shortName} administrator can enter this attendance portal.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2 text-xs">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">Signed-in email</span>
            <span className="font-mono font-medium text-slate-900 dark:text-white text-right truncate">
              {email}
            </span>
          </div>
          <div className="flex justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Access status</span>
            <span className="font-semibold text-red-700 dark:text-red-400">
              Not on allowed list
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          If you are a {ORGANIZATION.shortName} employee, share the email above with your administrator so they can add it in <strong>Team &amp; Accounts → Allowed Emails</strong>, then click <strong>Check Again</strong>.
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheck()}
            className="flex-1 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#B8331A] hover:bg-[#9A2914] disabled:opacity-60 px-4 text-sm font-semibold text-white transition-colors"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking...' : 'Check Again'}
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors"
          >
            Use Another Account
          </button>
        </div>
      </div>
    </div>
  );
};
