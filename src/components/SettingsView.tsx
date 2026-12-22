import React, { useMemo, useState } from 'react';
import { Download, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { AttendancePolicy, Holiday } from '../types/attendance';
import { ORGANIZATION } from '../data/organization';
import { getLateCutoffHHMM } from '../utils/dateUtils';
import { BrandLogo } from './EmployeeAvatar';

interface SettingsViewProps {
  policy: AttendancePolicy;
  holidays: Holiday[];
  onUpdatePolicy: (policy: AttendancePolicy) => void;
  onAddHoliday: (holiday: Omit<Holiday, 'id'>) => void;
  onDeleteHoliday: (holidayId: string) => void;
  onExportBackup: () => void;
  onRequestResetData: () => void;
}

const WEEKDAYS = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  policy,
  holidays,
  onUpdatePolicy,
  onAddHoliday,
  onDeleteHoliday,
  onExportBackup,
  onRequestResetData,
}) => {
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');
  const [holCategory, setHolCategory] = useState<Holiday['category']>('Company');

  const sortedHolidays = useMemo(
    () => [...holidays].sort((a, b) => a.date.localeCompare(b.date)),
    [holidays]
  );

  const toggleWeeklyOff = (day: number) => {
    const exists = policy.weeklyOffDays.includes(day);
    const next = exists
      ? policy.weeklyOffDays.filter((d) => d !== day)
      : [...policy.weeklyOffDays, day];
    onUpdatePolicy({ ...policy, weeklyOffDays: next });
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    onAddHoliday({
      date: holDate,
      name: holName.trim(),
      category: holCategory,
    });
    setHolDate('');
    setHolName('');
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
          Holidays & Attendance Policy
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure official office hours, grace periods, weekly offs, and the holiday calendar for {ORGANIZATION.shortName}.
        </p>
      </div>

      {/* Organization Reference */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex items-start gap-4">
            <BrandLogo size="md" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {ORGANIZATION.legalName}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {ORGANIZATION.shortName} · {ORGANIZATION.tagline}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {ORGANIZATION.addressLines.join(', ')}
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                CIN {ORGANIZATION.cin} · {ORGANIZATION.email}
              </p>
            </div>
          </div>
          <a
            href={ORGANIZATION.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[#B8331A] dark:text-[#E25B40] hover:underline whitespace-nowrap shrink-0"
          >
            Visit K-Learn World site
          </a>
        </div>
      </section>

      {/* Shift & Policy */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Working Hours & Grace Rules
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Default schedule matches {ORGANIZATION.officeHours}. Current late cutoff is{' '}
            <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
              {getLateCutoffHHMM(policy.shiftStart, policy.lateGraceMinutes)}
            </span>
            .
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Shift Start
            </label>
            <input
              type="time"
              value={policy.shiftStart}
              onChange={(e) =>
                onUpdatePolicy({ ...policy, shiftStart: e.target.value })
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Shift End
            </label>
            <input
              type="time"
              value={policy.shiftEnd}
              onChange={(e) =>
                onUpdatePolicy({ ...policy, shiftEnd: e.target.value })
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Late Grace (minutes)
            </label>
            <input
              type="number"
              min={0}
              max={120}
              value={policy.lateGraceMinutes}
              onChange={(e) =>
                onUpdatePolicy({
                  ...policy,
                  lateGraceMinutes: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Half-Day Threshold (hrs)
            </label>
            <input
              type="number"
              min={1}
              max={12}
              step={0.5}
              value={policy.halfDayHours}
              onChange={(e) =>
                onUpdatePolicy({
                  ...policy,
                  halfDayHours: Math.max(1, Number(e.target.value) || 4.5),
                })
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Weekly Off Days
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {WEEKDAYS.map((w) => {
              const active = policy.weeklyOffDays.includes(w.day);
              return (
                <button
                  key={w.day}
                  type="button"
                  onClick={() => toggleWeeklyOff(w.day)}
                  aria-pressed={active}
                  className={`h-9 min-w-[52px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#B8331A] text-white border-[#B8331A]'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Holiday Calendar */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Holiday Calendar
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Dates listed here appear as <span className="font-mono font-semibold">H</span> in the monthly register and are excluded from required working days.
          </p>
        </div>

        <form onSubmit={handleAddHoliday} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="date"
            required
            aria-label="Holiday date"
            value={holDate}
            onChange={(e) => setHolDate(e.target.value)}
            className="sm:col-span-3 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
          />
          <input
            type="text"
            required
            aria-label="Holiday name"
            value={holName}
            onChange={(e) => setHolName(e.target.value)}
            placeholder="Holiday name (e.g. Sankranti)"
            className="sm:col-span-5 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#B8331A] focus:outline-none"
          />
          <select
            aria-label="Holiday category"
            value={holCategory}
            onChange={(e) => setHolCategory(e.target.value as Holiday['category'])}
            className="sm:col-span-2 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-700 dark:text-slate-200 focus:border-[#B8331A] focus:outline-none"
          >
            <option value="National">National</option>
            <option value="Regional">Regional</option>
            <option value="Company">Company</option>
          </select>
          <button
            type="submit"
            className="sm:col-span-2 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#B8331A] px-3 text-sm font-semibold text-white hover:bg-[#9A2914] transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>

        <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
          {sortedHolidays.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No holidays configured.
            </p>
          ) : (
            sortedHolidays.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between gap-4 py-3 text-sm"
              >
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 min-w-0">
                  <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 w-24 shrink-0">
                    {h.date}
                  </span>
                  <span className="font-medium text-slate-900 dark:text-white truncate">
                    {h.name}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {h.category}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteHoliday(h.id)}
                  aria-label={`Remove ${h.name}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400 shrink-0 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Data Backup & Reset */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Portal Export & Policy Reset
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            All employee profiles, attendance entries, leave requests, and policies are stored securely in the cloud database. Download a JSON snapshot anytime for archiving.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="h-4 w-4" />
            Export JSON Snapshot
          </button>

          <button
            type="button"
            onClick={onRequestResetData}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-slate-950 px-4 text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Policy & Holidays
          </button>
        </div>
      </section>
    </div>
  );
};
