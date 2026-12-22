import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { UserProfile } from '../types/portal';
import { WORK_LOCATIONS } from '../data/organization';
import { EmployeeAvatar } from './EmployeeAvatar';

interface EmployeeProfileViewProps {
  profile: UserProfile;
  isAdmin: boolean;
  onSaveProfile: (updates: {
    displayName: string;
    phone: string;
    defaultLocation: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const EmployeeProfileView: React.FC<EmployeeProfileViewProps> = ({
  profile,
  isAdmin,
  onSaveProfile,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phone, setPhone] = useState(profile.phone);
  const [defaultLocation, setDefaultLocation] = useState(profile.defaultLocation);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        phone: phone.trim(),
        defaultLocation,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          My Profile
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Update your contact details and default check-in location.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <EmployeeAvatar
              name={profile.displayName}
              photoPath={profile.photoURL}
              size="lg"
            />
            <div>
              <div className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {profile.displayName}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300">
                {profile.roleTitle} · {profile.department}
              </div>
              <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                {profile.employeeCode} · {profile.email}
                {isAdmin ? ' · Administrator' : ''}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

        {/* Organization info (read-only) */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Employee ID</dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
              {profile.employeeCode}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Staff Type</dt>
            <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">
              {profile.employmentType}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Assigned Shift</dt>
            <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-white">
              {profile.shiftStart}–{profile.shiftEnd}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Joined On</dt>
            <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-white">
              {profile.joinedOn}
            </dd>
          </div>
        </dl>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 pt-5 border-t border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Work Location
            </label>
            <select
              value={defaultLocation}
              onChange={(e) => setDefaultLocation(e.target.value)}
              className="w-full sm:max-w-xs h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
            >
              {WORK_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-[#B8331A] hover:bg-[#9A2914] disabled:opacity-60 px-5 text-sm font-semibold text-white transition-colors"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
