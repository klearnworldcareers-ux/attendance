import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  AttendanceMap,
  AttendancePolicy,
  AttendanceRecord,
  AttendanceStatus,
  Employee,
  Holiday,
} from '../types/attendance';
import {
  ORGANIZATION,
  STATUS_META,
  STATUS_ORDER,
  WORK_LOCATIONS,
} from '../data/organization';
import {
  addDaysISO,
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
import { EmployeeAvatar } from './EmployeeAvatar';

interface DailyAttendanceViewProps {
  selectedDate: string;
  onChangeDate: (dateStr: string) => void;
  employees: Employee[];
  records: AttendanceMap;
  policy: AttendancePolicy;
  holidays: Holiday[];
  onUpsertRecord: (
    dateStr: string,
    employeeId: string,
    record: Omit<AttendanceRecord, 'updatedAt'>
  ) => void;
  onClearRecord: (dateStr: string, employeeId: string) => void;
  onRequestClearDay: (dateStr: string) => void;
  onOpenEmployeeDetail: (employeeId: string, dateStr: string) => void;
  onNavigateEmployees: () => void;
}

export const DailyAttendanceView: React.FC<DailyAttendanceViewProps> = ({
  selectedDate,
  onChangeDate,
  employees,
  records,
  policy,
  holidays,
  onUpsertRecord,
  onClearRecord,
  onRequestClearDay,
  onOpenEmployeeDetail,
  onNavigateEmployees,
}) => {
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.active),
    [employees]
  );

  const departments = useMemo(() => {
    const set = new Set(activeEmployees.map((e) => e.department));
    return Array.from(set).sort();
  }, [activeEmployees]);

  const holidayMap = useMemo(() => getHolidayMap(holidays), [holidays]);
  const todayISO = getTodayISO();
  const weekDates = useMemo(
    () => getWeekDatesMondayFirst(selectedDate),
    [selectedDate]
  );
  const dayRecords = records[selectedDate] ?? {};
  const holiday = holidayMap[selectedDate];
  const weeklyOff = isWeeklyOff(selectedDate, policy);
  const cutoff = getLateCutoffHHMM(policy.shiftStart, policy.lateGraceMinutes);

  const stats = useMemo(() => {
    let present = 0;
    let late = 0;
    let wfh = 0;
    let onDuty = 0;
    let halfDay = 0;
    let leave = 0;
    let absent = 0;
    let unmarked = 0;

    for (const emp of activeEmployees) {
      const rec = dayRecords[emp.id];
      if (!rec) {
        unmarked++;
      } else if (rec.status === 'P') present++;
      else if (rec.status === 'L') late++;
      else if (rec.status === 'WFH') wfh++;
      else if (rec.status === 'OD') onDuty++;
      else if (rec.status === 'HD') halfDay++;
      else if (rec.status === 'SL') leave++;
      else if (rec.status === 'A') absent++;
    }

    const totalWorking = present + late + wfh + onDuty;
    const markedCount = activeEmployees.length - unmarked;
    return {
      present,
      late,
      wfh,
      onDuty,
      halfDay,
      leave,
      absent,
      unmarked,
      totalWorking,
      markedCount,
    };
  }, [activeEmployees, dayRecords]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeEmployees.filter((emp) => {
      if (departmentFilter !== 'ALL' && emp.department !== departmentFilter) {
        return false;
      }
      if (typeFilter !== 'ALL' && emp.employmentType !== typeFilter) {
        return false;
      }
      const rec = dayRecords[emp.id];
      if (statusFilter === 'UNMARKED' && rec) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'UNMARKED') {
        if (!rec || rec.status !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.roleTitle.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q)
      );
    });
  }, [activeEmployees, departmentFilter, typeFilter, statusFilter, search, dayRecords]);

  const hasFilters =
    search.trim() !== '' ||
    departmentFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const handleToggleStatus = (emp: Employee, nextStatus: AttendanceStatus) => {
    const existing = dayRecords[emp.id];
    if (existing && existing.status === nextStatus) {
      onClearRecord(selectedDate, emp.id);
      return;
    }

    const meta = STATUS_META[nextStatus];
    let checkIn = existing?.checkIn || '';
    let checkOut = existing?.checkOut || '';
    let location = existing?.location || emp.defaultLocation;

    if (!meta.requiresTime) {
      checkIn = '';
      checkOut = '';
    } else {
      if (!checkIn) {
        checkIn =
          nextStatus === 'L'
            ? getCurrentTimeHHMM()
            : emp.shiftStart || policy.shiftStart;
      }
      if (!checkOut) {
        checkOut = nextStatus === 'HD' ? '14:00' : emp.shiftEnd || policy.shiftEnd;
      }
      if (nextStatus === 'WFH') {
        location = 'Remote / WFH';
      } else if (nextStatus === 'P' && location === 'Remote / WFH') {
        location = emp.defaultLocation;
      }
    }

    onUpsertRecord(selectedDate, emp.id, {
      status: nextStatus,
      checkIn,
      checkOut,
      location,
      note: existing?.note || '',
    });
  };

  const handleTimeChange = (
    emp: Employee,
    field: 'checkIn' | 'checkOut',
    value: string
  ) => {
    const existing = dayRecords[emp.id];
    let nextStatus: AttendanceStatus = existing?.status || 'P';
    const nextCheckIn = field === 'checkIn' ? value : existing?.checkIn || '';
    const nextCheckOut = field === 'checkOut' ? value : existing?.checkOut || '';

    if (field === 'checkIn' && value) {
      const late = isCheckInLate(
        value,
        emp.shiftStart || policy.shiftStart,
        policy.lateGraceMinutes
      );
      if (!existing || existing.status === 'P' || existing.status === 'L') {
        nextStatus = late ? 'L' : 'P';
      }
    }

    onUpsertRecord(selectedDate, emp.id, {
      status: nextStatus,
      checkIn: nextCheckIn,
      checkOut: nextCheckOut,
      location: existing?.location || emp.defaultLocation,
      note: existing?.note || '',
    });
  };

  const handlePunchNow = (emp: Employee) => {
    const now = getCurrentTimeHHMM();
    const existing = dayRecords[emp.id];
    if (!existing || !existing.checkIn) {
      handleTimeChange(emp, 'checkIn', now);
    } else {
      handleTimeChange(emp, 'checkOut', now);
    }
  };

  const handleLocationChange = (emp: Employee, value: string) => {
    const existing = dayRecords[emp.id];
    let nextStatus: AttendanceStatus = existing?.status || 'P';
    if (!existing && value === 'Remote / WFH') nextStatus = 'WFH';
    if (!existing && (value === 'IDPS Cherukupalli' || value === 'VCPS Gudavalli' || value === 'Partner Campus' || value === 'Client Visit')) {
      nextStatus = 'OD';
    }
    onUpsertRecord(selectedDate, emp.id, {
      status: nextStatus,
      checkIn:
        existing?.checkIn ??
        (STATUS_META[nextStatus].requiresTime ? emp.shiftStart || policy.shiftStart : ''),
      checkOut:
        existing?.checkOut ??
        (STATUS_META[nextStatus].requiresTime ? emp.shiftEnd || policy.shiftEnd : ''),
      location: value,
      note: existing?.note || '',
    });
  };

  const handleNoteChange = (emp: Employee, value: string) => {
    const existing = dayRecords[emp.id];
    onUpsertRecord(selectedDate, emp.id, {
      status: existing?.status || 'P',
      checkIn: existing?.checkIn ?? (emp.shiftStart || policy.shiftStart),
      checkOut: existing?.checkOut ?? (emp.shiftEnd || policy.shiftEnd),
      location: existing?.location || emp.defaultLocation,
      note: value,
    });
  };

  const findPreviousWorkingDay = () => {
    let cursor = addDaysISO(selectedDate, -1);
    for (let i = 0; i < 10; i++) {
      if (!isWeeklyOff(cursor, policy) && !holidayMap[cursor]) {
        onChangeDate(cursor);
        return;
      }
      cursor = addDaysISO(cursor, -1);
    }
    onChangeDate(cursor);
  };

  return (
    <div className="space-y-6 max-w-[1440px]">
      {/* Page Title & Date Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
            {formatLongDate(selectedDate)}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {ORGANIZATION.officeHours} · Grace cutoff{' '}
            <span className="font-mono text-slate-700 dark:text-slate-300">{cutoff}</span> ·{' '}
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {stats.markedCount}/{activeEmployees.length}
            </span>{' '}
            recorded
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => onChangeDate(addDaysISO(selectedDate, -1))}
            aria-label="Previous day"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="date"
            aria-label="Select attendance date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) onChangeDate(e.target.value);
            }}
            className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none focus:ring-2 focus:ring-[#B8331A]/20"
          />
          <button
            type="button"
            onClick={() => onChangeDate(addDaysISO(selectedDate, 1))}
            aria-label="Next day"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {selectedDate !== todayISO && (
            <button
              type="button"
              onClick={() => onChangeDate(todayISO)}
              className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Today
            </button>
          )}
        </div>
      </div>

      {/* 7-Day Week Quick Ribbon */}
      <div className="grid grid-cols-7 gap-2 no-print" role="group" aria-label="Days of selected week">
        {weekDates.map((d) => {
          const isSelected = d === selectedDate;
          const isToday = d === todayISO;
          const isOff = isWeeklyOff(d, policy);
          const hol = holidayMap[d];
          const dayNum = Number(d.slice(8, 10));
          const count = activeEmployees.filter((e) => Boolean(records[d]?.[e.id])).length;

          return (
            <button
              key={d}
              type="button"
              onClick={() => onChangeDate(d)}
              className={`rounded-lg border px-2 py-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B8331A] ${
                isSelected
                  ? 'border-[#B8331A] dark:border-[#E25B40] bg-white dark:bg-slate-900'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`text-xs font-medium ${
                    isSelected
                      ? 'text-[#B8331A] dark:text-[#E25B40]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {formatShortWeekday(d)}
                </span>
                {isToday && (
                  <span className="hidden sm:inline text-[10px] font-semibold text-[#B8331A] dark:text-[#E25B40]">
                    Today
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                  {dayNum}
                </span>
                <span className="hidden md:inline font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500 truncate">
                  {hol
                    ? 'Hol'
                    : isOff && count === 0
                      ? 'Off'
                      : `${count}/${activeEmployees.length}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Holiday or Weekly Off Notice */}
      {(holiday || weeklyOff) && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
          <div>
            <span className="font-semibold text-slate-900 dark:text-white">
              {holiday ? `Holiday: ${holiday.name}.` : 'Scheduled weekly off.'}
            </span>{' '}
            Standard attendance is not required on this date; you may still log special duty or training sessions below.
          </div>
          <button
            type="button"
            onClick={findPreviousWorkingDay}
            className="text-sm font-semibold text-[#B8331A] dark:text-[#E25B40] hover:underline whitespace-nowrap shrink-0 text-left sm:text-right"
          >
            Previous working day
          </button>
        </div>
      )}

      {/* Flat Single-Row KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px bg-slate-200 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Present & Duty
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {stats.totalWorking}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {stats.present + stats.late} office · {stats.onDuty} OD · {stats.wfh} WFH
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Late Arrivals
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
            {stats.late}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            After {cutoff}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Half Day
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-orange-700 dark:text-orange-400">
            {stats.halfDay}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            0.5 day payable
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Leave & Absent
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-red-700 dark:text-red-400">
            {stats.leave + stats.absent}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {stats.leave} leave · {stats.absent} absent
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Unmarked
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {stats.unmarked}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {stats.unmarked === 0 ? 'All staff recorded' : 'Pending entry'}
          </div>
        </div>
      </div>

      {/* Filters & Sheet Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 dark:border-slate-800 p-4 no-print">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, ID, role..."
                aria-label="Search employees"
                className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-950 focus:border-[#B8331A] focus:outline-none focus:ring-2 focus:ring-[#B8331A]/20"
              />
            </div>

            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-700 dark:text-slate-200 focus:border-[#B8331A] focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by employment type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-700 dark:text-slate-200 focus:border-[#B8331A] focus:outline-none"
            >
              <option value="ALL">All Staff Types</option>
              <option value="Full-Time">Full-Time</option>
              <option value="Intern">Intern</option>
              <option value="Part-Time">Part-Time</option>
              <option value="Contract">Contract</option>
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-700 dark:text-slate-200 focus:border-[#B8331A] focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              {STATUS_ORDER.map((code) => (
                <option key={code} value={code}>
                  {code} — {STATUS_META[code].label}
                </option>
              ))}
              <option value="UNMARKED">Unmarked</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDepartmentFilter('ALL');
                  setTypeFilter('ALL');
                  setStatusFilter('ALL');
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>

          {stats.markedCount > 0 && (
            <button
              type="button"
              onClick={() => onRequestClearDay(selectedDate)}
              className="text-xs font-medium text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0 self-start lg:self-center"
            >
              Clear day entries
            </button>
          )}
        </div>

        {/* Table */}
        {activeEmployees.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              No active employees found
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Add staff members in the Employees directory to begin recording daily attendance.
            </p>
            <button
              type="button"
              onClick={onNavigateEmployees}
              className="mt-4 rounded-lg bg-[#B8331A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9A2914] transition-colors"
            >
              Open Employees Directory
            </button>
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              No matching employees
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Try adjusting your search query or status filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto sheet-scroll">
            <table className="w-full min-w-[1060px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-4 pr-3 font-medium w-[270px]">Employee</th>
                  <th className="py-3 px-2 font-medium w-[268px]">Status</th>
                  <th className="py-3 px-2 font-medium w-[114px]">Check In</th>
                  <th className="py-3 px-2 font-medium w-[114px]">Check Out</th>
                  <th className="py-3 px-2 font-medium text-right w-[82px]">Hours</th>
                  <th className="py-3 px-2 font-medium w-[160px]">Location</th>
                  <th className="py-3 pl-2 pr-4 font-medium">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {filteredEmployees.map((emp) => {
                  const rec = dayRecords[emp.id];
                  const requiresTime = rec ? STATUS_META[rec.status].requiresTime : true;
                  const worked = rec
                    ? calculateWorkedMinutes(rec.checkIn, rec.checkOut)
                    : 0;

                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      {/* Employee */}
                      <td className="py-3 pl-4 pr-3 align-middle">
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeDetail(emp.id, selectedDate)}
                          className="flex items-center gap-3 text-left group min-w-0 w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B8331A] rounded-lg"
                        >
                          <EmployeeAvatar
                            name={emp.name}
                            photoPath={emp.photoPath}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-white group-hover:text-[#B8331A] dark:group-hover:text-[#E25B40] transition-colors truncate">
                              {emp.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              <span className="font-mono">{emp.employeeCode}</span> ·{' '}
                              {emp.roleTitle}
                            </div>
                          </div>
                        </button>
                      </td>

                      {/* Inline status toggles */}
                      <td className="py-3 px-2 align-middle">
                        <div
                          className="inline-flex items-center gap-1"
                          role="group"
                          aria-label={`Attendance status for ${emp.name}`}
                        >
                          {STATUS_ORDER.map((code) => {
                            const meta = STATUS_META[code];
                            const isActive = rec?.status === code;
                            return (
                              <button
                                key={code}
                                type="button"
                                title={`${meta.label} — ${meta.description}`}
                                aria-label={`${meta.label} for ${emp.name}`}
                                aria-pressed={isActive}
                                onClick={() => handleToggleStatus(emp, code)}
                                className={`h-8 min-w-[32px] px-1.5 rounded-md border font-mono text-[11px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B8331A] ${
                                  isActive
                                    ? meta.activeBtnClass
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-950 dark:hover:text-white'
                                }`}
                              >
                                {code}
                              </button>
                            );
                          })}
                        </div>
                      </td>

                      {/* Check In */}
                      <td className="py-3 px-2 align-middle">
                        <input
                          type="time"
                          disabled={!requiresTime}
                          aria-label={`Check in time for ${emp.name}`}
                          value={rec?.checkIn || ''}
                          onChange={(e) =>
                            handleTimeChange(emp, 'checkIn', e.target.value)
                          }
                          className="h-8 w-[104px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono text-xs text-slate-900 dark:text-white disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:bg-slate-900 dark:disabled:text-slate-600 focus:border-[#B8331A] focus:outline-none"
                        />
                      </td>

                      {/* Check Out */}
                      <td className="py-3 px-2 align-middle">
                        <input
                          type="time"
                          disabled={!requiresTime}
                          aria-label={`Check out time for ${emp.name}`}
                          value={rec?.checkOut || ''}
                          onChange={(e) =>
                            handleTimeChange(emp, 'checkOut', e.target.value)
                          }
                          className="h-8 w-[104px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono text-xs text-slate-900 dark:text-white disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:bg-slate-900 dark:disabled:text-slate-600 focus:border-[#B8331A] focus:outline-none"
                        />
                      </td>

                      {/* Hours */}
                      <td className="py-3 px-2 align-middle text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {requiresTime ? formatDuration(worked) : '—'}
                      </td>

                      {/* Location */}
                      <td className="py-3 px-2 align-middle">
                        <select
                          disabled={!requiresTime}
                          aria-label={`Work location for ${emp.name}`}
                          value={rec?.location || emp.defaultLocation}
                          onChange={(e) => handleLocationChange(emp, e.target.value)}
                          className="h-8 w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-700 dark:text-slate-200 disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:bg-slate-900 dark:disabled:text-slate-600 focus:border-[#B8331A] focus:outline-none"
                        >
                          {WORK_LOCATIONS.map((loc) => (
                            <option key={loc} value={loc}>
                              {loc}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Remarks + quick punch */}
                      <td className="py-3 pl-2 pr-4 align-middle">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            aria-label={`Remarks for ${emp.name}`}
                            value={rec?.note || ''}
                            onChange={(e) => handleNoteChange(emp, e.target.value)}
                            placeholder="Add note..."
                            className="h-8 min-w-[130px] flex-1 rounded-md border border-transparent bg-transparent px-2 text-xs text-slate-700 dark:text-slate-200 placeholder:text-slate-400 hover:border-slate-200 dark:hover:border-slate-700 focus:border-[#B8331A] focus:bg-white dark:focus:bg-slate-950 focus:outline-none"
                          />
                          {selectedDate === todayISO && requiresTime && (
                            <button
                              type="button"
                              onClick={() => handlePunchNow(emp)}
                              title={
                                !rec?.checkIn
                                  ? 'Record current time as Check In'
                                  : 'Record current time as Check Out'
                              }
                              aria-label={
                                !rec?.checkIn
                                  ? `Punch in ${emp.name}`
                                  : `Punch out ${emp.name}`
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#B8331A] dark:hover:text-[#E25B40] hover:border-slate-300 dark:hover:border-slate-600 shrink-0 transition-colors"
                            >
                              <Clock className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenEmployeeDetail(emp.id, selectedDate)}
                            title="Open monthly calendar and entry details"
                            aria-label={`View monthly record for ${emp.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white shrink-0 transition-colors"
                          >
                            <FileText className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quiet inline legend */}
      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        <span className="font-medium text-slate-700 dark:text-slate-300">Codes:</span>{' '}
        {STATUS_ORDER.map((code, idx) => (
          <React.Fragment key={code}>
            {idx > 0 && ' · '}
            <span className={`font-mono font-semibold ${STATUS_META[code].textClass}`}>
              {code}
            </span>{' '}
            {STATUS_META[code].label}
          </React.Fragment>
        ))}
        . Click an active code again to clear the entry.
      </p>
    </div>
  );
};
