import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import {
  AttendanceMap,
  AttendancePolicy,
  AttendanceRecord,
  AttendanceStatus,
  Employee,
  Holiday,
} from '../types/attendance';
import { STATUS_META, STATUS_ORDER, WORK_LOCATIONS } from '../data/organization';
import {
  calculateWorkedMinutes,
  computeEmployeeMonthSummary,
  formatDuration,
  formatLongDate,
  getCurrentTimeHHMM,
  getHolidayMap,
  getMonthDates,
  getMonthLabel,
  getTodayISO,
  isWeeklyOff,
  parseDateISO,
} from '../utils/dateUtils';
import { EmployeeAvatar } from './EmployeeAvatar';

interface EmployeeDetailDrawerProps {
  employee: Employee | null;
  initialDate: string;
  records: AttendanceMap;
  policy: AttendancePolicy;
  holidays: Holiday[];
  onClose: () => void;
  onSaveRecord: (
    dateStr: string,
    employeeId: string,
    record: Omit<AttendanceRecord, 'updatedAt'>
  ) => void;
  onClearRecord: (dateStr: string, employeeId: string) => void;
}

export const EmployeeDetailDrawer: React.FC<EmployeeDetailDrawerProps> = ({
  employee,
  initialDate,
  records,
  policy,
  holidays,
  onClose,
  onSaveRecord,
  onClearRecord,
}) => {
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [viewYear, setViewYear] = useState(() => parseDateISO(initialDate).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parseDateISO(initialDate).getMonth());

  useEffect(() => {
    setSelectedDate(initialDate);
    const d = parseDateISO(initialDate);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }, [initialDate, employee?.id]);

  useEffect(() => {
    if (!employee) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [employee, onClose]);

  const holidayMap = useMemo(() => getHolidayMap(holidays), [holidays]);

  const activeRecord = employee ? records[selectedDate]?.[employee.id] : undefined;

  const [status, setStatus] = useState<AttendanceStatus>('P');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [location, setLocation] = useState('Guntur HQ');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!employee) return;
    if (activeRecord) {
      setStatus(activeRecord.status);
      setCheckIn(activeRecord.checkIn);
      setCheckOut(activeRecord.checkOut);
      setLocation(activeRecord.location || employee.defaultLocation);
      setNote(activeRecord.note);
    } else {
      setStatus('P');
      setCheckIn(employee.shiftStart || policy.shiftStart);
      setCheckOut(employee.shiftEnd || policy.shiftEnd);
      setLocation(employee.defaultLocation);
      setNote('');
    }
  }, [activeRecord, employee, selectedDate, policy.shiftStart, policy.shiftEnd]);

  const monthDates = useMemo(() => getMonthDates(viewYear, viewMonth), [viewYear, viewMonth]);
  const leadingBlanks = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
    return firstDay === 0 ? 6 : firstDay - 1; // Monday-first
  }, [viewYear, viewMonth]);

  const summary = useMemo(() => {
    if (!employee) return null;
    return computeEmployeeMonthSummary(
      employee,
      viewYear,
      viewMonth,
      records,
      policy,
      holidayMap
    );
  }, [employee, viewYear, viewMonth, records, policy, holidayMap]);

  if (!employee || !summary) return null;

  const todayISO = getTodayISO();
  const workedMins = STATUS_META[status].requiresTime
    ? calculateWorkedMinutes(checkIn, checkOut)
    : 0;
  const holiday = holidayMap[selectedDate];
  const weeklyOff = isWeeklyOff(selectedDate, policy);

  const handleStatusSelect = (next: AttendanceStatus) => {
    setStatus(next);
    if (!STATUS_META[next].requiresTime) {
      setCheckIn('');
      setCheckOut('');
    } else {
      if (!checkIn) setCheckIn(employee.shiftStart || policy.shiftStart);
      if (!checkOut) {
        setCheckOut(next === 'HD' ? '14:00' : employee.shiftEnd || policy.shiftEnd);
      }
      if (next === 'WFH') setLocation('Remote / WFH');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveRecord(selectedDate, employee.id, {
      status,
      checkIn: STATUS_META[status].requiresTime ? checkIn : '',
      checkOut: STATUS_META[status].requiresTime ? checkOut : '',
      location,
      note: note.trim(),
    });
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Attendance details for ${employee.name}`}
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <EmployeeAvatar name={employee.name} photoPath={employee.photoPath} size="lg" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                {employee.name}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                {employee.roleTitle}
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                {employee.employeeCode} · {employee.department}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Month Calendar */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {getMonthLabel(viewYear, viewMonth)}
              </h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Compact month totals strip */}
            <div className="mb-3 grid grid-cols-4 divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg text-center">
              <div className="py-2">
                <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {summary.present + summary.late + summary.wfh + summary.onDuty}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Present</div>
              </div>
              <div className="py-2">
                <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {summary.leave + summary.absent}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Leave / Abs</div>
              </div>
              <div className="py-2">
                <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {summary.payableDays.toFixed(1)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Payable</div>
              </div>
              <div className="py-2">
                <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {summary.attendanceRate.toFixed(0)}%
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Rate</div>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: leadingBlanks }).map((_, i) => (
                <div key={`blank-${i}`} className="h-11" />
              ))}
              {monthDates.map((dateStr) => {
                const dayNum = Number(dateStr.slice(8, 10));
                const rec = records[dateStr]?.[employee.id];
                const isSelected = dateStr === selectedDate;
                const isToday = dateStr === todayISO;
                const isOff = isWeeklyOff(dateStr, policy);
                const isHol = Boolean(holidayMap[dateStr]);

                let tone =
                  'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800';
                let code = '';
                if (rec) {
                  tone = `${STATUS_META[rec.status].cellClass} border-transparent`;
                  code = rec.status;
                } else if (isHol) {
                  tone =
                    'bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-transparent';
                  code = 'H';
                } else if (isOff) {
                  tone =
                    'bg-slate-50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-500 border-transparent';
                  code = 'WO';
                }

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedDate(dateStr)}
                    className={`h-11 rounded-md border flex flex-col items-center justify-center leading-tight transition-colors ${tone} ${
                      isSelected
                        ? 'ring-2 ring-[#B8331A] dark:ring-[#E25B40] ring-offset-1 dark:ring-offset-slate-900'
                        : isToday
                          ? 'ring-1 ring-slate-400 dark:ring-slate-500'
                          : 'hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <span className="font-mono text-[11px] tabular-nums font-medium">
                      {dayNum}
                    </span>
                    <span className="font-mono text-[10px] font-semibold opacity-90">
                      {code || '·'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Selected Date Editor */}
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {formatLongDate(selectedDate)}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {holiday
                    ? `Holiday · ${holiday.name}`
                    : weeklyOff
                      ? 'Scheduled weekly off'
                      : activeRecord
                        ? 'Saved entry'
                        : 'Not yet marked'}
                </p>
              </div>
              {activeRecord && (
                <button
                  type="button"
                  onClick={() => onClearRecord(selectedDate, employee.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Attendance Status
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {STATUS_ORDER.map((code) => {
                  const meta = STATUS_META[code];
                  const active = status === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleStatusSelect(code)}
                      className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? meta.activeBtnClass
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-mono font-semibold mr-1">{code}</span>
                      <span className="text-[11px]">{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {STATUS_META[status].requiresTime && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="drawer-checkin"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Check In
                    </label>
                    <button
                      type="button"
                      onClick={() => setCheckIn(getCurrentTimeHHMM())}
                      className="text-[11px] font-medium text-[#B8331A] dark:text-[#E25B40] hover:underline"
                    >
                      Now
                    </button>
                  </div>
                  <input
                    id="drawer-checkin"
                    type="time"
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none focus:ring-2 focus:ring-[#B8331A]/20"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="drawer-checkout"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Check Out
                    </label>
                    <button
                      type="button"
                      onClick={() => setCheckOut(getCurrentTimeHHMM())}
                      className="text-[11px] font-medium text-[#B8331A] dark:text-[#E25B40] hover:underline"
                    >
                      Now
                    </button>
                  </div>
                  <input
                    id="drawer-checkout"
                    type="time"
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none focus:ring-2 focus:ring-[#B8331A]/20"
                  />
                </div>
                <p className="col-span-2 text-xs text-slate-500 dark:text-slate-400">
                  Logged duration:{' '}
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {formatDuration(workedMins)}
                  </span>{' '}
                  · Shift {employee.shiftStart}–{employee.shiftEnd}
                </p>
              </div>
            )}

            <div>
              <label
                htmlFor="drawer-location"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Work Location
              </label>
              <select
                id="drawer-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none focus:ring-2 focus:ring-[#B8331A]/20"
              >
                {WORK_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="drawer-note"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Remarks
              </label>
              <textarea
                id="drawer-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. CRT training session at IDPS Cherukupalli, approved leave note..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#B8331A] focus:outline-none focus:ring-2 focus:ring-[#B8331A]/20"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Close
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#B8331A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9A2914] transition-colors"
              >
                Save Entry
              </button>
            </div>
          </form>
        </div>
      </aside>
    </div>
  );
};
