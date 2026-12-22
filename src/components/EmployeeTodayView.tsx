import React, { useEffect, useMemo, useState } from 'react';
import { Clock, LogIn, LogOut, MapPin } from 'lucide-react';
import { AttendancePolicy, AttendanceStatus, Holiday } from '../types/attendance';
import { PortalAttendanceEntry, UserProfile } from '../types/portal';
import { STATUS_META, WORK_LOCATIONS } from '../data/organization';
import {
  calculateWorkedMinutes,
  formatDuration,
  formatLongDate,
  formatShortWeekday,
  getCurrentTimeHHMM,
  getHolidayMap,
  getLateCutoffHHMM,
  getTodayISO,
  getWeekDatesMondayFirst,
  isCheckInLate,
  isWeeklyOff,
} from '../utils/dateUtils';

interface EmployeeTodayViewProps {
  profile: UserProfile;
  policy: AttendancePolicy;
  holidays: Holiday[];
  monthEntries: Record<string, PortalAttendanceEntry>;
  pendingRequestCount: number;
  onSaveToday: (payload: {
    status: AttendanceStatus;
    checkIn: string;
    checkOut: string;
    location: string;
    note: string;
  }) => Promise<void>;
  onOpenRequests: () => void;
  onOpenAttendance: () => void;
}

const SELF_STATUS_OPTIONS: { code: AttendanceStatus; label: string; hint: string }[] = [
  { code: 'P', label: 'In Office', hint: 'On-site at HQ' },
  { code: 'WFH', label: 'Work From Home', hint: 'Remote day' },
  { code: 'OD', label: 'On Duty', hint: 'School / campus visit' },
  { code: 'HD', label: 'Half Day', hint: 'Partial shift' },
];

export const EmployeeTodayView: React.FC<EmployeeTodayViewProps> = ({
  profile,
  policy,
  holidays,
  monthEntries,
  pendingRequestCount,
  onSaveToday,
  onOpenRequests,
  onOpenAttendance,
}) => {
  const todayISO = getTodayISO();
  const todayEntry = monthEntries[todayISO];
  const holidayMap = useMemo(() => getHolidayMap(holidays), [holidays]);
  const todayHoliday = holidayMap[todayISO];
  const todayOff = isWeeklyOff(todayISO, policy);
  const weekDates = useMemo(() => getWeekDatesMondayFirst(todayISO), [todayISO]);
  const lateCutoff = getLateCutoffHHMM(
    profile.shiftStart || policy.shiftStart,
    policy.lateGraceMinutes
  );

  const [nowClock, setNowClock] = useState(() => new Date());
  const [selectedMode, setSelectedMode] = useState<AttendanceStatus>('P');
  const [location, setLocation] = useState(profile.defaultLocation || 'Guntur HQ');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (todayEntry) {
      setSelectedMode(todayEntry.status === 'L' ? 'P' : todayEntry.status);
      setLocation(todayEntry.location || profile.defaultLocation || 'Guntur HQ');
      setNote(todayEntry.note || '');
    } else {
      setSelectedMode('P');
      setLocation(profile.defaultLocation || 'Guntur HQ');
      setNote('');
    }
  }, [todayEntry, profile.defaultLocation]);

  const isLockedByAdmin = todayEntry?.source === 'admin';
  const hasCheckedIn = Boolean(todayEntry?.checkIn);
  const hasCheckedOut = Boolean(todayEntry?.checkOut);
  const workedMinutes = todayEntry
    ? calculateWorkedMinutes(todayEntry.checkIn, todayEntry.checkOut)
    : 0;

  const liveElapsedMinutes = useMemo(() => {
    if (!todayEntry?.checkIn || todayEntry.checkOut) return 0;
    const nowStr = `${String(nowClock.getHours()).padStart(2, '0')}:${String(
      nowClock.getMinutes()
    ).padStart(2, '0')}`;
    return calculateWorkedMinutes(todayEntry.checkIn, nowStr);
  }, [todayEntry?.checkIn, todayEntry?.checkOut, nowClock]);

  const monthStats = useMemo(() => {
    let attended = 0;
    let late = 0;
    let leave = 0;
    let minutes = 0;
    for (const entry of Object.values(monthEntries)) {
      minutes += calculateWorkedMinutes(entry.checkIn, entry.checkOut);
      if (STATUS_META[entry.status].countsAsPresent) {
        attended += entry.status === 'HD' ? 0.5 : 1;
      }
      if (entry.status === 'L') late++;
      if (entry.status === 'SL') leave++;
    }
    return { attended, late, leave, minutes };
  }, [monthEntries]);

  const handleCheckIn = async () => {
    if (isLockedByAdmin) return;
    const nowHHMM = getCurrentTimeHHMM();
    let finalStatus: AttendanceStatus = selectedMode;
    if (selectedMode === 'P') {
      finalStatus = isCheckInLate(
        nowHHMM,
        profile.shiftStart || policy.shiftStart,
        policy.lateGraceMinutes
      )
        ? 'L'
        : 'P';
    }
    setSaving(true);
    try {
      await onSaveToday({
        status: finalStatus,
        checkIn: nowHHMM,
        checkOut: todayEntry?.checkOut || '',
        location: finalStatus === 'WFH' ? 'Remote / WFH' : location,
        note: note.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCheckOut = async () => {
    if (isLockedByAdmin || !todayEntry) return;
    const nowHHMM = getCurrentTimeHHMM();
    setSaving(true);
    try {
      await onSaveToday({
        status: todayEntry.status,
        checkIn: todayEntry.checkIn,
        checkOut: nowHHMM,
        location: todayEntry.location || location,
        note: note.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedByAdmin || !todayEntry) return;
    let nextStatus = todayEntry.status;
    if (selectedMode === 'P' && todayEntry.checkIn) {
      nextStatus = isCheckInLate(
        todayEntry.checkIn,
        profile.shiftStart || policy.shiftStart,
        policy.lateGraceMinutes
      )
        ? 'L'
        : 'P';
    } else if (selectedMode !== 'P') {
      nextStatus = selectedMode;
    }

    setSaving(true);
    try {
      await onSaveToday({
        status: nextStatus,
        checkIn: todayEntry.checkIn,
        checkOut: todayEntry.checkOut,
        location: nextStatus === 'WFH' ? 'Remote / WFH' : location,
        note: note.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const formattedClock = nowClock.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
            Welcome, {profile.displayName.split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {formatLongDate(todayISO)} · Shift{' '}
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {profile.shiftStart}–{profile.shiftEnd}
            </span>{' '}
            · Late after{' '}
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {lateCutoff}
            </span>
          </p>
        </div>

        <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
          {formattedClock}
        </div>
      </div>

      {/* Main Today Action Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Today’s status
            </div>
            <div className="font-display text-2xl font-bold text-slate-950 dark:text-white">
              {todayEntry ? (
                <span className={STATUS_META[todayEntry.status].textClass}>
                  {STATUS_META[todayEntry.status].label}
                </span>
              ) : todayHoliday ? (
                <span>Holiday · {todayHoliday.name}</span>
              ) : todayOff ? (
                <span>Scheduled Weekly Off</span>
              ) : (
                <span>Not checked in yet</span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {hasCheckedIn && (
                <>
                  In <span className="font-mono text-slate-800 dark:text-slate-200">{todayEntry?.checkIn}</span>
                </>
              )}
              {hasCheckedOut && (
                <>
                  {' '}· Out <span className="font-mono text-slate-800 dark:text-slate-200">{todayEntry?.checkOut}</span>
                </>
              )}
              {hasCheckedIn && (
                <>
                  {' '}· Duration{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {formatDuration(hasCheckedOut ? workedMinutes : liveElapsedMinutes)}
                  </span>
                </>
              )}
              {isLockedByAdmin && ' · Recorded by administrator'}
            </p>
          </div>

          {/* Primary check-in / check-out button */}
          <div className="shrink-0">
            {!hasCheckedIn && !isLockedByAdmin && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCheckIn()}
                className="inline-flex h-12 items-center gap-2.5 rounded-lg bg-[#B8331A] hover:bg-[#9A2914] disabled:opacity-60 px-6 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                <LogIn className="h-4 w-4" />
                {saving ? 'Checking in...' : 'Check In Now'}
              </button>
            )}
            {hasCheckedIn && !hasCheckedOut && !isLockedByAdmin && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCheckOut()}
                className="inline-flex h-12 items-center gap-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 disabled:opacity-60 px-6 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                <LogOut className="h-4 w-4" />
                {saving ? 'Checking out...' : 'Check Out Now'}
              </button>
            )}
            {hasCheckedOut && (
              <div className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                <Clock className="h-4 w-4" />
                Shift completed for today
              </div>
            )}
          </div>
        </div>

        {/* Work mode + location + note */}
        {!isLockedByAdmin && (
          <form
            onSubmit={(e) => void handleUpdateDetails(e)}
            className="space-y-4 pt-5 border-t border-slate-200 dark:border-slate-800"
          >
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Work Mode
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SELF_STATUS_OPTIONS.map((opt) => {
                  const active = selectedMode === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setSelectedMode(opt.code);
                        if (opt.code === 'WFH') setLocation('Remote / WFH');
                        else if (location === 'Remote / WFH') {
                          setLocation(profile.defaultLocation || 'Guntur HQ');
                        }
                      }}
                      className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-[#B8331A] bg-red-50/60 dark:bg-[#B8331A]/15 text-slate-950 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="today-location"
                  className="flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  Location
                </label>
                <select
                  id="today-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                >
                  {WORK_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="today-note"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Daily Note (optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="today-note"
                    type="text"
                    maxLength={300}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Aptitude workshop at IDPS Cherukupalli"
                    className="flex-1 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#B8331A] focus:outline-none"
                  />
                  {todayEntry && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Save Note
                    </button>
                  )}
                </div>
              </div>
            </div>
          </form>
        )}

        {isLockedByAdmin && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span>
              This day’s entry was finalized by an administrator. Need a change? Submit a correction request.
            </span>
            <button
              type="button"
              onClick={onOpenRequests}
              className="font-semibold text-[#B8331A] dark:text-[#E25B40] hover:underline whitespace-nowrap"
            >
              Request Correction
            </button>
          </div>
        )}
      </section>

      {/* Personal Month Snapshot */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Days Attended (Month)
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {monthStats.attended}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {monthStats.late} late · {monthStats.leave} leave
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Hours Logged
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {(monthStats.minutes / 60).toFixed(1)}h
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Current month total
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenRequests}
          className="p-4 bg-white dark:bg-slate-900 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Pending Requests
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {pendingRequestCount}
          </div>
          <div className="mt-0.5 text-xs font-medium text-[#B8331A] dark:text-[#E25B40]">
            Apply leave or correction
          </div>
        </button>
        <button
          type="button"
          onClick={onOpenAttendance}
          className="p-4 bg-white dark:bg-slate-900 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Employee Code
          </div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {profile.employeeCode}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {profile.department}
          </div>
        </button>
      </div>

      {/* This Week Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Your Week
          </h2>
          <button
            type="button"
            onClick={onOpenAttendance}
            className="text-xs font-semibold text-[#B8331A] dark:text-[#E25B40] hover:underline"
          >
            View full monthly sheet
          </button>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {weekDates.map((d) => {
            const entry = monthEntries[d];
            const isToday = d === todayISO;
            const hol = holidayMap[d];
            const off = isWeeklyOff(d, policy);
            const dayNum = Number(d.slice(8, 10));

            let tone = 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400';
            let code = '—';
            if (entry) {
              tone = `${STATUS_META[entry.status].cellClass} border-transparent`;
              code = entry.status === 'WFH' ? 'W' : entry.status;
            } else if (hol) {
              code = 'H';
            } else if (off) {
              code = 'WO';
            }

            return (
              <div
                key={d}
                className={`rounded-lg border p-2.5 text-center ${tone} ${
                  isToday ? 'ring-2 ring-[#B8331A] dark:ring-[#E25B40]' : ''
                }`}
              >
                <div className="text-[11px] font-medium opacity-80">
                  {formatShortWeekday(d)}
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {dayNum}
                </div>
                <div className="mt-1 font-mono text-xs font-bold">{code}</div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
