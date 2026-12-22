import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Printer, Search } from 'lucide-react';
import {
  AttendanceMap,
  AttendancePolicy,
  AttendanceRecord,
  AttendanceStatus,
  Employee,
  Holiday,
} from '../types/attendance';
import { ORGANIZATION, STATUS_META, STATUS_ORDER } from '../data/organization';
import {
  computeEmployeeMonthSummary,
  formatTwoLetterWeekday,
  getHolidayMap,
  getMonthDates,
  getMonthLabel,
  getTodayISO,
  isWeeklyOff,
} from '../utils/dateUtils';
import { BrandLogo, EmployeeAvatar } from './EmployeeAvatar';

interface MonthlyRegisterViewProps {
  year: number;
  monthIndex: number;
  onChangeMonth: (year: number, monthIndex: number) => void;
  employees: Employee[];
  records: AttendanceMap;
  policy: AttendancePolicy;
  holidays: Holiday[];
  onQuickStamp: (
    dateStr: string,
    employee: Employee,
    status: AttendanceStatus | 'CLEAR'
  ) => void;
  onOpenEmployeeDetail: (employeeId: string, dateStr: string) => void;
  onJumpToDay: (dateStr: string) => void;
  onRequestClearMonth: (year: number, monthIndex: number) => void;
}

export const MonthlyRegisterView: React.FC<MonthlyRegisterViewProps> = ({
  year,
  monthIndex,
  onChangeMonth,
  employees,
  records,
  policy,
  holidays,
  onQuickStamp,
  onOpenEmployeeDetail,
  onJumpToDay,
  onRequestClearMonth,
}) => {
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [editMode, setEditMode] = useState<'inspect' | 'paint'>('inspect');
  const [paintStamp, setPaintStamp] = useState<AttendanceStatus | 'CLEAR'>('P');

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.active),
    [employees]
  );

  const departments = useMemo(() => {
    const set = new Set(activeEmployees.map((e) => e.department));
    return Array.from(set).sort();
  }, [activeEmployees]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeEmployees.filter((emp) => {
      if (departmentFilter !== 'ALL' && emp.department !== departmentFilter) {
        return false;
      }
      if (!q) return true;
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.roleTitle.toLowerCase().includes(q)
      );
    });
  }, [activeEmployees, departmentFilter, search]);

  const monthDates = useMemo(() => getMonthDates(year, monthIndex), [year, monthIndex]);
  const holidayMap = useMemo(() => getHolidayMap(holidays), [holidays]);
  const todayISO = getTodayISO();
  const now = new Date();
  const isCurrentMonth =
    year === now.getFullYear() && monthIndex === now.getMonth();

  const summaries = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeEmployeeMonthSummary>> = {};
    for (const emp of filteredEmployees) {
      map[emp.id] = computeEmployeeMonthSummary(
        emp,
        year,
        monthIndex,
        records,
        policy,
        holidayMap
      );
    }
    return map;
  }, [filteredEmployees, year, monthIndex, records, policy, holidayMap]);

  const dailyPresentTotals = useMemo(() => {
    return monthDates.map((d) => {
      let count = 0;
      for (const emp of filteredEmployees) {
        const rec: AttendanceRecord | undefined = records[d]?.[emp.id];
        if (rec && STATUS_META[rec.status].countsAsPresent) {
          count += rec.status === 'HD' ? 0.5 : 1;
        }
      }
      return count;
    });
  }, [monthDates, filteredEmployees, records]);

  const workingDayCount = useMemo(
    () =>
      monthDates.filter((d) => !isWeeklyOff(d, policy) && !holidayMap[d]).length,
    [monthDates, policy, holidayMap]
  );

  const monthHolidayCount = useMemo(
    () => monthDates.filter((d) => Boolean(holidayMap[d])).length,
    [monthDates, holidayMap]
  );

  const shiftMonth = (delta: number) => {
    const next = new Date(year, monthIndex + delta, 1);
    onChangeMonth(next.getFullYear(), next.getMonth());
  };

  const handleCellClick = (emp: Employee, dateStr: string) => {
    if (editMode === 'paint') {
      onQuickStamp(dateStr, emp, paintStamp);
    } else {
      onOpenEmployeeDetail(emp.id, dateStr);
    }
  };

  return (
    <div className="space-y-5">
      {/* Print-only official letterhead */}
      <div className="hidden print-only mb-4 pb-3 border-b border-slate-300">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div>
              <div className="font-display text-lg font-bold text-slate-900">
                {ORGANIZATION.legalName} ({ORGANIZATION.shortName})
              </div>
              <div className="text-xs text-slate-600">
                {ORGANIZATION.addressLines.join(', ')} · CIN: {ORGANIZATION.cin}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-display text-sm font-bold text-slate-900">
              Monthly Attendance Register
            </div>
            <div className="text-xs text-slate-600">
              {getMonthLabel(year, monthIndex)} · {workingDayCount} Working Days
            </div>
          </div>
        </div>
      </div>

      {/* Header & Month Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between no-print">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
            {getMonthLabel(year, monthIndex)}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {workingDayCount}
            </span>{' '}
            working days ·{' '}
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {monthHolidayCount}
            </span>{' '}
            {monthHolidayCount === 1 ? 'holiday' : 'holidays'} ·{' '}
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {filteredEmployees.length}
            </span>{' '}
            employees
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="month"
            aria-label="Select month"
            value={`${year}-${String(monthIndex + 1).padStart(2, '0')}`}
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => onChangeMonth(now.getFullYear(), now.getMonth())}
              className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              This Month
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            Print Sheet
          </button>
        </div>
      </div>

      {/* Controls & Matrix Container */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between border-b border-slate-200 dark:border-slate-800 p-4 no-print">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee..."
                aria-label="Search employee in register"
                className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-950 focus:border-[#B8331A] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter register by department"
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
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Click mode segmented control */}
            <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setEditMode('inspect')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  editMode === 'inspect'
                    ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Click to Edit
              </button>
              <button
                type="button"
                onClick={() => setEditMode('paint')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  editMode === 'paint'
                    ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Quick Mark
              </button>
            </div>

            {editMode === 'paint' && (
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Quick mark stamp">
                {STATUS_ORDER.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setPaintStamp(code)}
                    className={`h-8 min-w-[30px] px-1.5 rounded-md border font-mono text-[11px] font-semibold transition-colors ${
                      paintStamp === code
                        ? STATUS_META[code].activeBtnClass
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {code}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPaintStamp('CLEAR')}
                  className={`h-8 px-2 rounded-md border text-[11px] font-medium transition-colors ${
                    paintStamp === 'CLEAR'
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  Erase
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => onRequestClearMonth(year, monthIndex)}
              className="text-xs font-medium text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 transition-colors whitespace-nowrap"
            >
              Clear month
            </button>
          </div>
        </div>

        {/* Spreadsheet Matrix */}
        <div className="overflow-x-auto sheet-scroll">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80">
                <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 py-2.5 pl-4 pr-3 text-left font-medium text-slate-600 dark:text-slate-300 min-w-[224px]">
                  Employee
                </th>
                {monthDates.map((d) => {
                  const dayNum = Number(d.slice(8, 10));
                  const off = isWeeklyOff(d, policy);
                  const hol = holidayMap[d];
                  const isToday = d === todayISO;

                  return (
                    <th
                      key={d}
                      className={`p-1 text-center font-medium min-w-[34px] border-r border-slate-100 dark:border-slate-800/70 ${
                        hol || off
                          ? 'bg-slate-100/90 dark:bg-slate-900 text-slate-400 dark:text-slate-500'
                          : isToday
                            ? 'bg-red-50/70 dark:bg-[#B8331A]/20 text-[#B8331A] dark:text-[#E25B40]'
                            : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onJumpToDay(d)}
                        title={
                          hol
                            ? `${d} — Holiday: ${hol.name} (click to open daily view)`
                            : `${d} (click to open daily view)`
                        }
                        className="w-full flex flex-col items-center leading-tight hover:text-[#B8331A] dark:hover:text-[#E25B40]"
                      >
                        <span className="font-mono text-[11px] font-semibold tabular-nums">
                          {dayNum}
                        </span>
                        <span className="text-[10px] font-normal opacity-80">
                          {formatTwoLetterWeekday(d)}
                        </span>
                      </button>
                    </th>
                  );
                })}
                <th className="py-2 px-2 text-center font-mono font-semibold text-emerald-700 dark:text-emerald-400 border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 min-w-[36px]" title="Present">
                  P
                </th>
                <th className="py-2 px-2 text-center font-mono font-semibold text-amber-700 dark:text-amber-400 bg-slate-50 dark:bg-slate-950 min-w-[34px]" title="Late">
                  L
                </th>
                <th className="py-2 px-2 text-center font-mono font-semibold text-indigo-700 dark:text-indigo-400 bg-slate-50 dark:bg-slate-950 min-w-[42px]" title="On Duty + Work From Home">
                  OD/W
                </th>
                <th className="py-2 px-2 text-center font-mono font-semibold text-orange-700 dark:text-orange-400 bg-slate-50 dark:bg-slate-950 min-w-[36px]" title="Half Day">
                  HD
                </th>
                <th className="py-2 px-2 text-center font-mono font-semibold text-violet-700 dark:text-violet-400 bg-slate-50 dark:bg-slate-950 min-w-[34px]" title="Leave">
                  SL
                </th>
                <th className="py-2 px-2 text-center font-mono font-semibold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-950 min-w-[34px]" title="Absent">
                  A
                </th>
                <th className="py-2 px-2.5 text-right font-medium text-slate-600 dark:text-slate-300 border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 min-w-[58px]">
                  Payable
                </th>
                <th className="py-2 pl-2 pr-4 text-right font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 min-w-[54px]">
                  Rate
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td
                    colSpan={monthDates.length + 9}
                    className="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No employees match the selected filters.
                  </td>
                </tr>
              ) : filteredEmployees.map((emp) => {
                const sum = summaries[emp.id];
                const defaultDetailDate =
                  todayISO.startsWith(`${year}-${String(monthIndex + 1).padStart(2, '0')}`)
                    ? todayISO
                    : monthDates[0];

                return (
                  <tr
                    key={emp.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 py-2 pl-4 pr-3">
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeDetail(emp.id, defaultDetailDate)}
                        className="flex items-center gap-2.5 text-left group w-full min-w-0 focus:outline-none"
                      >
                        <span className="no-print">
                          <EmployeeAvatar
                            name={emp.name}
                            photoPath={emp.photoPath}
                            size="sm"
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-white group-hover:text-[#B8331A] dark:group-hover:text-[#E25B40] truncate">
                            {emp.name}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {emp.employeeCode} · {emp.employmentType === 'Intern' ? 'Intern' : emp.department}
                          </div>
                        </div>
                      </button>
                    </td>

                    {monthDates.map((d) => {
                      const rec = records[d]?.[emp.id];
                      const off = isWeeklyOff(d, policy);
                      const hol = holidayMap[d];

                      let label = '';
                      let cellStyle =
                        'text-slate-300 dark:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800';
                      let tooltip = `${emp.name} · ${d}`;

                      if (rec) {
                        label = rec.status === 'WFH' ? 'W' : rec.status;
                        cellStyle = `${STATUS_META[rec.status].cellClass} font-semibold hover:brightness-95 dark:hover:brightness-110`;
                        const timePart =
                          rec.checkIn || rec.checkOut
                            ? ` (${rec.checkIn || '—'}–${rec.checkOut || '—'})`
                            : '';
                        tooltip = `${emp.name} · ${d} · ${STATUS_META[rec.status].label}${timePart}${
                          rec.note ? ` — ${rec.note}` : ''
                        }`;
                      } else if (hol) {
                        label = 'H';
                        cellStyle =
                          'bg-slate-100/80 dark:bg-slate-900 text-slate-400 dark:text-slate-500';
                        tooltip = `${emp.name} · ${d} · Holiday: ${hol.name}`;
                      } else if (off) {
                        label = 'WO';
                        cellStyle =
                          'bg-slate-50/90 dark:bg-slate-900/50 text-slate-400 dark:text-slate-600 text-[9px]';
                        tooltip = `${emp.name} · ${d} · Weekly Off`;
                      }

                      return (
                        <td
                          key={d}
                          className="p-0.5 border-r border-slate-100 dark:border-slate-800/70 text-center"
                        >
                          <button
                            type="button"
                            title={tooltip}
                            aria-label={tooltip}
                            onClick={() => handleCellClick(emp, d)}
                            className={`relative w-full h-8 rounded-[4px] font-mono text-[10px] leading-none inline-flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B8331A] ${cellStyle}`}
                          >
                            {label || '·'}
                            {rec?.note && (
                              <span
                                aria-hidden="true"
                                className="absolute top-0.5 right-0.5 h-1 w-1 rounded-full bg-current opacity-70"
                              />
                            )}
                          </button>
                        </td>
                      );
                    })}

                    <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-800 dark:text-slate-200 border-l border-slate-200 dark:border-slate-800">
                      {sum.present}
                    </td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {sum.late}
                    </td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {sum.onDuty + sum.wfh}
                    </td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {sum.halfDay}
                    </td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {sum.leave}
                    </td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {sum.absent}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono font-semibold tabular-nums text-slate-950 dark:text-white border-l border-slate-200 dark:border-slate-800">
                      {sum.payableDays.toFixed(1)}
                    </td>
                    <td className="py-2 pl-2 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {sum.attendanceRate.toFixed(0)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <td className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 py-2.5 pl-4 pr-3 font-sans text-xs">
                  Daily headcount
                </td>
                {dailyPresentTotals.map((total, idx) => (
                  <td
                    key={monthDates[idx]}
                    className="py-2.5 px-0.5 text-center tabular-nums border-r border-slate-100 dark:border-slate-800/70"
                  >
                    {total > 0 ? (Number.isInteger(total) ? total : total.toFixed(1)) : '—'}
                  </td>
                ))}
                <td colSpan={8} className="py-2.5 px-3 text-right font-sans text-xs text-slate-500 dark:text-slate-400">
                  {editMode === 'paint'
                    ? `Quick Mark active: ${paintStamp === 'CLEAR' ? 'Erase' : STATUS_META[paintStamp].label}`
                    : 'Click any cell to edit times & remarks'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Legend */}
      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        <span className="font-medium text-slate-700 dark:text-slate-300">Legend:</span>{' '}
        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">P</span> Present ·{' '}
        <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">L</span> Late ·{' '}
        <span className="font-mono font-semibold text-orange-700 dark:text-orange-400">HD</span> Half Day ·{' '}
        <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">W</span> Work From Home ·{' '}
        <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-400">OD</span> On Duty ·{' '}
        <span className="font-mono font-semibold text-violet-700 dark:text-violet-400">SL</span> Leave ·{' '}
        <span className="font-mono font-semibold text-red-700 dark:text-red-400">A</span> Absent ·{' '}
        <span className="font-mono font-semibold text-slate-500">WO</span> Weekly Off ·{' '}
        <span className="font-mono font-semibold text-slate-500">H</span> Holiday.
      </p>

      {/* Print-only signature block */}
      <div className="hidden print-only mt-10 pt-4 text-xs text-slate-700">
        <div className="flex items-end justify-between gap-12">
          <div className="w-56 border-t border-slate-400 pt-1.5">
            Prepared By (Operations / HR)
          </div>
          <div className="w-56 border-t border-slate-400 pt-1.5">
            Verified By (Chief Financial Officer)
          </div>
          <div className="w-56 border-t border-slate-400 pt-1.5">
            Approved By (Director / CEO)
          </div>
        </div>
      </div>
    </div>
  );
};
