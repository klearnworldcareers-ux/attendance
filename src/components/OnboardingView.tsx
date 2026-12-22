import React, { useState } from 'react';
import { AuthUser as User } from '../lib/supabase';
import {
  DEFAULT_DEPARTMENTS,
  INITIAL_EMPLOYEES,
  ORGANIZATION,
  WORK_LOCATIONS,
} from '../data/organization';
import { AttendancePolicy, EmploymentType } from '../types/attendance';
import { AllowedEmail } from '../types/portal';
import { isBootstrappedAdminEmail } from '../lib/portalService';
import { getTodayISO } from '../utils/dateUtils';
import { BrandLogo } from './EmployeeAvatar';

interface OnboardingViewProps {
  authUser: User;
  policy: AttendancePolicy;
  allowedEntry?: AllowedEmail | null;
  onComplete: (data: {
    displayName: string;
    employeeCode: string;
    roleTitle: string;
    department: string;
    employmentType: EmploymentType;
    defaultLocation: string;
    phone: string;
    joinedOn: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  authUser,
  policy,
  allowedEntry,
  onComplete,
  onSignOut,
}) => {
  const isFounder = isBootstrappedAdminEmail(authUser.email, authUser.emailVerified);
  const preset = isFounder
    ? INITIAL_EMPLOYEES.find((e) => e.employeeCode === 'KLW-001')
    : allowedEntry?.employeeCode
      ? INITIAL_EMPLOYEES.find(
          (e) =>
            e.employeeCode.toLowerCase() === allowedEntry.employeeCode.toLowerCase()
        )
      : undefined;

  const [displayName, setDisplayName] = useState(
    preset?.name || allowedEntry?.name || authUser.displayName || ''
  );
  const [employeeCode, setEmployeeCode] = useState(
    preset?.employeeCode || allowedEntry?.employeeCode || ''
  );
  const [roleTitle, setRoleTitle] = useState(preset?.roleTitle || '');
  const [department, setDepartment] = useState(
    preset?.department || 'Technical Instruction'
  );
  const [employmentType, setEmploymentType] = useState<EmploymentType>(
    preset?.employmentType || 'Full-Time'
  );
  const [defaultLocation, setDefaultLocation] = useState(
    preset?.defaultLocation || 'Guntur HQ'
  );
  const [phone, setPhone] = useState('');
  const [joinedOn, setJoinedOn] = useState(preset?.joinedOn || getTodayISO());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!displayName.trim() || !roleTitle.trim()) {
      setError('Please enter your full name and role title.');
      return;
    }
    const generatedCode =
      employeeCode.trim() ||
      `KLW-${authUser.uid.slice(0, 4).toUpperCase()}`;

    setSubmitting(true);
    try {
      await onComplete({
        displayName: displayName.trim(),
        employeeCode: generatedCode,
        roleTitle: roleTitle.trim(),
        department,
        employmentType,
        defaultLocation,
        phone: phone.trim(),
        joinedOn,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 sm:p-6">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div>
              <h1 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                Set up your employee profile
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Authorized email: {authUser.email}
                {isFounder ? ' · Portal Admin' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white whitespace-nowrap"
          >
            Sign out
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Your email is approved for the {ORGANIZATION.shortName} attendance portal. Confirm these details once to enter. Default shift hours are{' '}
          <span className="font-mono text-slate-900 dark:text-white">
            {policy.shiftStart}–{policy.shiftEnd}
          </span>
          .
        </p>

        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Employee ID
              </label>
              <input
                type="text"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="e.g. KLW-009"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Role / Designation
              </label>
              <input
                type="text"
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g. Technical Trainer"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Department
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              >
                {DEFAULT_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Staff Type
              </label>
              <select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              >
                <option value="Full-Time">Full-Time</option>
                <option value="Intern">Intern</option>
                <option value="Part-Time">Part-Time</option>
                <option value="Contract">Contract</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Base Location
              </label>
              <select
                value={defaultLocation}
                onChange={(e) => setDefaultLocation(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              >
                {WORK_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Joined Date
              </label>
              <input
                type="date"
                value={joinedOn}
                onChange={(e) => setJoinedOn(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Phone (optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-lg bg-[#B8331A] hover:bg-[#9A2914] disabled:opacity-60 text-sm font-semibold text-white transition-colors"
          >
            {submitting ? 'Creating your portal...' : 'Enter Attendance Portal'}
          </button>
        </form>
      </div>
    </div>
  );
};
