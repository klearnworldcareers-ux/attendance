import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { AttendancePolicy, Holiday } from '../types/attendance';
import { PortalAttendanceEntry, UserProfile } from '../types/portal';
import { ORGANIZATION, STATUS_META } from '../data/organization';
import {
  calculateWorkedMinutes,
  computeEmployeeMonthSummary,
  downloadFile,
  escapeCSV,
  formatDuration,
  formatHoursDecimal,
  formatShortWeekday,
  getHolidayMap,
  getMonthDates,
  getMonthKey,
  getMonthLabel,
  getTodayISO,
  isWeeklyOff,
} from '../utils/dateUtils';
import { profileToEmployee } from '../lib/portalService';
import { BrandLogo } from './EmployeeAvatar';

interface EmployeeAttendanceViewProps {
  profile: UserProfile;
  year: number;
  monthIndex: number;
  onChangeMonth: (year: number, monthIndex: number) => void;
  entries: Record<string, PortalAttendanceEntry>;
  policy: AttendancePolicy;
  holidays: Holiday[];
  onRequestCorrection: (dateStr: string) => void;
}

export const EmployeeAttendanceView: React.FC<EmployeeAttendanceViewProps> = ({
  profile,
  year,
  monthIndex,
  onChangeMonth,
  entries,
  policy,
  holidays,
  onRequestCorrection,
}) => {
  const holidayMap = useMemo(() => getHolidayMap(holidays), [holidays]);
  const monthDates = useMemo(() => getMonthDates(year, monthIndex), [year, monthIndex]);
  const todayISO = getTodayISO();

  const recordsMap = useMemo(() => {
    const nested: Record<
      string,
      Record<
        string,
        {
          status: PortalAttendanceEntry['status'];
          checkIn: string;
          checkOut: string;
          location: string;
          note: string;
          updatedAt: string;
        }
      >
    > = {};
    for (const [dateStr, entry] of Object.entries(entries)) {
      nested[dateStr] = {
        [profile.uid]: {
          status: entry.status,
          checkIn: entry.checkIn,
          checkOut: entry.checkOut,
          location: entry.location,
          note: entry.note,
          updatedAt: String(entry.updatedAt ?? ''),
        },
      };
    }
    return nested;
  }, [entries, profile.uid]);

  const summary = useMemo(() => {
    return computeEmployeeMonthSummary(
      profileToEmployee(profile),
      year,
      monthIndex,
      recordsMap,
      policy,
      holidayMap
    );
  }, [profile, year, monthIndex, recordsMap, policy, holidayMap]);

  const leadingBlanks = useMemo(() => {
    const first = new Date(year, monthIndex, 1).getDay();
    return first === 0 ? 6 : first - 1;
  }, [year, monthIndex]);

  const shiftMonth = (delta: number) => {
    const next = new Date(year, monthIndex + delta, 1);
    onChangeMonth(next.getFullYear(), next.getMonth());
  };

  const handleExportMyCSV = () => {
    const header = [
      'Date',
      'Day',
      'Status',
      'Check In',
      'Check Out',
      'Hours',
      'Location',
      'Remarks',
    ];
    const rows = monthDates.map((d) => {
      const rec = entries[d];
      const hol = holidayMap[d];
      const off = isWeeklyOff(d, policy);
      const statusText = rec
        ? `${rec.status} (${STATUS_META[rec.status].label})`
        : hol
          ? `Holiday (${hol.name})`
          : off
            ? 'Weekly Off'
            : d <= todayISO
              ? 'Unmarked'
              : '';
      return [
        d,
        formatShortWeekday(d),
        statusText,
        rec?.checkIn || '',
        rec?.checkOut || '',
        rec ? formatHoursDecimal(calculateWorkedMinutes(rec.checkIn, rec.checkOut)) : '',
        rec?.location || '',
        rec?.note || '',
      ];
    });
    const csv = [
      [ORGANIZATION.legalName, `${profile.displayName} (${profile.employeeCode})`, getMonthLabel(year, monthIndex)],
      header,
      ...rows,
    ]
      .map((line) => line.map(escapeCSV).join(','))
      .join('\n');

    downloadFile(
      csv,
      `${profile.employeeCode.toLowerCase()}-attendance-${getMonthKey(year, monthIndex)}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Print letterhead */}
      <div className="hidden print-only mb-4 pb-3 border-b border-slate-300">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div>
              <div className="font-display text-lg font-bold text-slate-900">
                {ORGANIZATION.legalName} ({ORGANIZATION.shortName})
              </div>
              <div className="text-xs text-slate-600">
                Personal Attendance Statement · {profile.displayName} ({profile.employeeCode})
              </div>
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div className="font-semibold text-slate-900">{getMonthLabel(year, monthIndex)}</div>
            <div>{profile.department} · {profile.roleTitle}</div>
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between no-print">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
            My Attendance · {getMonthLabel(year, monthIndex)}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {summary.workingDays} working days · {summary.holidays} holidays · {profile.employeeCode}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="month"
            aria-label="Select month"
            value={getMonthKey(year, monthIndex)}
            onChange={(e) => {
              if (!e.target.value) return;
              const [y, m] = e.target.value.split('-').map(Number);
              if (y && m) onChangeMonth(y, m - 1);
            }}
            className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleExportMyCSV}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Personal Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px bg-slate-200 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Present & Duty</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.present + summary.late + summary.wfh + summary.onDuty}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {summary.late} late · {summary.wfh} WFH · {summary.onDuty} OD
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Leave / Absent</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {summary.leave} / {summary.absent}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {summary.halfDay} half day
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Hours Logged</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {formatHoursDecimal(summary.totalMinutes)}h
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Shift {profile.shiftStart}–{profile.shiftEnd}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Payable Days</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {summary.payableDays.toFixed(1)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Of {summary.workingDays} working
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Attendance Rate</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {summary.attendanceRate.toFixed(0)}%
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Based on marked days
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 no-print">
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <div key={`b-${i}`} className="h-14" />
          ))}
          {monthDates.map((d) => {
            const rec = entries[d];
            const hol = holidayMap[d];
            const off = isWeeklyOff(d, policy);
            const isToday = d === todayISO;
            const dayNum = Number(d.slice(8, 10));

            let cls =
              'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300';
            let label = '·';
            if (rec) {
              cls = `${STATUS_META[rec.status].cellClass} border-transparent`;
              label = rec.status === 'WFH' ? 'W' : rec.status;
            } else if (hol) {
              cls = 'bg-slate-100 dark:bg-slate-800/70 text-slate-500 border-transparent';
              label = 'H';
            } else if (off) {
              cls = 'bg-slate-50 dark:bg-slate-900 text-slate-400 border-transparent';
              label = 'WO';
            }

            return (
              <div
                key={d}
                title={
                  rec
                    ? `${d} · ${STATUS_META[rec.status].label} (${rec.checkIn || '—'}–${rec.checkOut || '—'})`
                    : hol
                      ? `${d} · Holiday: ${hol.name}`
                      : d
                }
                className={`h-14 rounded-lg border p-1.5 flex flex-col items-center justify-center ${cls} ${
                  isToday ? 'ring-2 ring-[#B8331A] dark:ring-[#E25B40]' : ''
                }`}
              >
                <span className="font-mono text-xs tabular-nums">{dayNum}</span>
                <span className="font-mono text-[11px] font-bold">{label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Detailed Daily Log */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Daily Log
          </h2>
        </div>
        <div className="overflow-x-auto sheet-scroll">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-4 pr-3 font-medium">Date</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium">Check In</th>
                <th className="py-2.5 px-3 font-medium">Check Out</th>
                <th className="py-2.5 px-3 text-right font-medium">Hours</th>
                <th className="py-2.5 px-3 font-medium">Location & Note</th>
                <th className="py-2.5 pl-3 pr-4 text-right font-medium no-print">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {monthDates
                .filter((d) => d <= todayISO || Boolean(entries[d]) || Boolean(holidayMap[d]))
                .reverse()
                .map((d) => {
                  const rec = entries[d];
                  const hol = holidayMap[d];
                  const off = isWeeklyOff(d, policy);
                  const worked = rec ? calculateWorkedMinutes(rec.checkIn, rec.checkOut) : 0;

                  return (
                    <tr key={d} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 pl-4 pr-3 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {d}{' '}
                        <span className="font-sans text-slate-500 dark:text-slate-400">
                          {formatShortWeekday(d)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                        {rec ? (
                          <span className={`font-semibold ${STATUS_META[rec.status].textClass}`}>
                            {STATUS_META[rec.status].label}
                          </span>
                        ) : hol ? (
                          <span className="text-slate-500">Holiday · {hol.name}</span>
                        ) : off ? (
                          <span className="text-slate-400">Weekly Off</span>
                        ) : (
                          <span className="text-slate-400">Unmarked</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {rec?.checkIn || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {rec?.checkOut || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {rec ? formatDuration(worked) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 max-w-[260px] truncate">
                        {rec
                          ? [rec.location, rec.note].filter(Boolean).join(' · ') || '—'
                          : '—'}
                      </td>
                      <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap no-print">
                        {!hol && !off && d < todayISO && (
                          <button
                            type="button"
                            onClick={() => onRequestCorrection(d)}
                            className="text-xs font-medium text-[#B8331A] dark:text-[#E25B40] hover:underline"
                          >
                            Request Fix
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
