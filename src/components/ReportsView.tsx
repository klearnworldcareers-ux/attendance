import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import {
  AttendanceMap,
  AttendancePolicy,
  Employee,
  Holiday,
} from '../types/attendance';
import { ORGANIZATION } from '../data/organization';
import {
  computeEmployeeMonthSummary,
  formatHoursDecimal,
  getHolidayMap,
  getMonthDates,
  getMonthLabel,
  getTodayISO,
  isWeeklyOff,
} from '../utils/dateUtils';
import { BrandLogo, EmployeeAvatar } from './EmployeeAvatar';

interface ReportsViewProps {
  year: number;
  monthIndex: number;
  onChangeMonth: (year: number, monthIndex: number) => void;
  employees: Employee[];
  records: AttendanceMap;
  policy: AttendancePolicy;
  holidays: Holiday[];
  onExportSummaryCSV: () => void;
  onExportDetailedCSV: () => void;
  onOpenEmployeeDetail: (employeeId: string, dateStr: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  year,
  monthIndex,
  onChangeMonth,
  employees,
  records,
  policy,
  holidays,
  onExportSummaryCSV,
  onExportDetailedCSV,
  onOpenEmployeeDetail,
}) => {
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [includeInactive, setIncludeInactive] = useState(false);

  const visibleEmployees = useMemo(() => {
    return employees.filter((e) => {
      if (!includeInactive && !e.active) return false;
      if (departmentFilter !== 'ALL' && e.department !== departmentFilter) {
        return false;
      }
      return true;
    });
  }, [employees, includeInactive, departmentFilter]);

  const departments = useMemo(() => {
    return Array.from(new Set(employees.map((e) => e.department))).sort();
  }, [employees]);

  const holidayMap = useMemo(() => getHolidayMap(holidays), [holidays]);
  const monthDates = useMemo(() => getMonthDates(year, monthIndex), [year, monthIndex]);
  const workingDays = useMemo(
    () =>
      monthDates.filter((d) => !isWeeklyOff(d, policy) && !holidayMap[d]).length,
    [monthDates, policy, holidayMap]
  );

  const summaries = useMemo(() => {
    return visibleEmployees.map((emp) =>
      computeEmployeeMonthSummary(emp, year, monthIndex, records, policy, holidayMap)
    );
  }, [visibleEmployees, year, monthIndex, records, policy, holidayMap]);

  const totals = useMemo(() => {
    return summaries.reduce(
      (acc, s) => {
        acc.present += s.present;
        acc.late += s.late;
        acc.wfh += s.wfh;
        acc.onDuty += s.onDuty;
        acc.halfDay += s.halfDay;
        acc.leave += s.leave;
        acc.absent += s.absent;
        acc.totalMinutes += s.totalMinutes;
        acc.payableDays += s.payableDays;
        acc.rateSum += s.attendanceRate;
        const marked =
          s.present + s.late + s.wfh + s.onDuty + s.halfDay + s.leave + s.absent;
        if (marked > 0) acc.countedEmployees += 1;
        return acc;
      },
      {
        present: 0,
        late: 0,
        wfh: 0,
        onDuty: 0,
        halfDay: 0,
        leave: 0,
        absent: 0,
        totalMinutes: 0,
        payableDays: 0,
        rateSum: 0,
        countedEmployees: 0,
      }
    );
  }, [summaries]);

  const avgRate =
    totals.countedEmployees > 0 ? totals.rateSum / totals.countedEmployees : 0;

  const departmentBreakdown = useMemo(() => {
    const groups: Record<
      string,
      { department: string; staff: number; payable: number; rateSum: number; hours: number }
    > = {};

    for (const s of summaries) {
      const key = s.employee.department;
      if (!groups[key]) {
        groups[key] = { department: key, staff: 0, payable: 0, rateSum: 0, hours: 0 };
      }
      groups[key].staff += 1;
      groups[key].payable += s.payableDays;
      groups[key].rateSum += s.attendanceRate;
      groups[key].hours += s.totalMinutes / 60;
    }

    return Object.values(groups)
      .map((g) => ({
        ...g,
        avgRate: g.staff > 0 ? g.rateSum / g.staff : 0,
      }))
      .sort((a, b) => b.avgRate - a.avgRate);
  }, [summaries]);

  const shiftMonth = (delta: number) => {
    const next = new Date(year, monthIndex + delta, 1);
    onChangeMonth(next.getFullYear(), next.getMonth());
  };

  const todayISO = getTodayISO();
  const detailDate = todayISO.startsWith(
    `${year}-${String(monthIndex + 1).padStart(2, '0')}`
  )
    ? todayISO
    : monthDates[0];

  return (
    <div className="space-y-6 max-w-[1440px]">
      {/* Print-only header */}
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
              Monthly Attendance & Payroll Summary
            </div>
            <div className="text-xs text-slate-600">
              {getMonthLabel(year, monthIndex)} · Generated {todayISO}
            </div>
          </div>
        </div>
      </div>

      {/* Heading & Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between no-print">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
            Attendance Summary · {getMonthLabel(year, monthIndex)}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Payable day totals, department averages, and exportable payroll records for{' '}
            {ORGANIZATION.shortName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="month"
            aria-label="Select report month"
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onExportDetailedCSV}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Daily Log CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            Print
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px bg-slate-200 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Working Days
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {workingDays}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {monthDates.length} calendar days
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Average Attendance
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {avgRate.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Across {totals.countedEmployees} recorded staff
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Payable Days
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {totals.payableDays.toFixed(1)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Includes {totals.leave} paid leave
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Hours Logged
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {formatHoursDecimal(totals.totalMinutes)}h
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {totals.onDuty} OD · {totals.wfh} WFH days
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Late & Absent
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {totals.late} / {totals.absent}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {totals.halfDay} half-day entries
          </div>
        </div>
      </div>

      {/* Employee Summary Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 p-4 no-print">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Employee-Wise Breakdown
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter report by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-700 dark:text-slate-200 focus:border-[#B8331A] focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
                className="rounded border-slate-300 text-[#B8331A] focus:ring-[#B8331A]"
              />
              Include inactive
            </label>
            <button
              type="button"
              onClick={onExportSummaryCSV}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#B8331A] px-3 text-xs font-semibold text-white hover:bg-[#9A2914] transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export Summary CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto sheet-scroll">
          <table className="w-full min-w-[920px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-4 pr-3 font-medium">Employee</th>
                <th className="py-3 px-2 font-medium">Type</th>
                <th className="py-3 px-2 text-right font-mono font-medium">P</th>
                <th className="py-3 px-2 text-right font-mono font-medium">L</th>
                <th className="py-3 px-2 text-right font-mono font-medium">WFH</th>
                <th className="py-3 px-2 text-right font-mono font-medium">OD</th>
                <th className="py-3 px-2 text-right font-mono font-medium">HD</th>
                <th className="py-3 px-2 text-right font-mono font-medium">SL</th>
                <th className="py-3 px-2 text-right font-mono font-medium">A</th>
                <th className="py-3 px-2.5 text-right font-medium">Hours</th>
                <th className="py-3 px-2.5 text-right font-medium">Payable</th>
                <th className="py-3 pl-2.5 pr-4 text-right font-medium">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {summaries.map((s) => (
                <tr
                  key={s.employee.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <td className="py-3 pl-4 pr-3">
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeDetail(s.employee.id, detailDate)}
                      className="flex items-center gap-3 text-left group focus:outline-none"
                    >
                      <span className="no-print">
                        <EmployeeAvatar
                          name={s.employee.name}
                          photoPath={s.employee.photoPath}
                          size="sm"
                        />
                      </span>
                      <div>
                        <div className="font-medium text-slate-900 dark:text-white group-hover:text-[#B8331A] dark:group-hover:text-[#E25B40]">
                          {s.employee.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{s.employee.employeeCode}</span> ·{' '}
                          {s.employee.department}
                        </div>
                      </div>
                    </button>
                  </td>
                  <td className="py-3 px-2 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {s.employee.employmentType}
                  </td>
                  <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                    {s.present}
                  </td>
                  <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-amber-700 dark:text-amber-400">
                    {s.late}
                  </td>
                  <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-sky-700 dark:text-sky-400">
                    {s.wfh}
                  </td>
                  <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-indigo-700 dark:text-indigo-400">
                    {s.onDuty}
                  </td>
                  <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-orange-700 dark:text-orange-400">
                    {s.halfDay}
                  </td>
                  <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-violet-700 dark:text-violet-400">
                    {s.leave}
                  </td>
                  <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-red-700 dark:text-red-400">
                    {s.absent}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                    {formatHoursDecimal(s.totalMinutes)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-950 dark:text-white">
                    {s.payableDays.toFixed(1)}
                  </td>
                  <td className="py-3 pl-2.5 pr-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {s.attendanceRate.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 font-semibold text-xs text-slate-900 dark:text-white">
                <td className="py-3 pl-4 pr-3" colSpan={2}>
                  Total ({summaries.length} staff)
                </td>
                <td className="py-3 px-2 text-right font-mono tabular-nums">{totals.present}</td>
                <td className="py-3 px-2 text-right font-mono tabular-nums">{totals.late}</td>
                <td className="py-3 px-2 text-right font-mono tabular-nums">{totals.wfh}</td>
                <td className="py-3 px-2 text-right font-mono tabular-nums">{totals.onDuty}</td>
                <td className="py-3 px-2 text-right font-mono tabular-nums">{totals.halfDay}</td>
                <td className="py-3 px-2 text-right font-mono tabular-nums">{totals.leave}</td>
                <td className="py-3 px-2 text-right font-mono tabular-nums">{totals.absent}</td>
                <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                  {formatHoursDecimal(totals.totalMinutes)}
                </td>
                <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                  {totals.payableDays.toFixed(1)}
                </td>
                <td className="py-3 pl-2.5 pr-4 text-right font-mono tabular-nums">
                  {avgRate.toFixed(1)}%
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Department Attendance Overview */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
          Department Attendance Rate
        </h2>
        <div className="space-y-3.5">
          {departmentBreakdown.map((dept) => (
            <div key={dept.department} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-4 text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {dept.department}{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    · {dept.staff} {dept.staff === 1 ? 'member' : 'members'} ·{' '}
                    {dept.hours.toFixed(1)}h
                  </span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {dept.avgRate.toFixed(1)}%
                </span>
              </div>
              <svg
                className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 block"
                role="img"
                aria-label={`${dept.department} attendance ${dept.avgRate.toFixed(1)}%`}
              >
                <rect
                  x="0"
                  y="0"
                  height="100%"
                  rx="4"
                  width={`${Math.max(2, Math.min(100, dept.avgRate)).toFixed(1)}%`}
                  className={
                    dept.avgRate >= 90
                      ? 'fill-[#15803D] dark:fill-emerald-500'
                      : dept.avgRate >= 75
                        ? 'fill-amber-600 dark:fill-amber-500'
                        : 'fill-[#B8331A] dark:fill-[#E25B40]'
                  }
                />
              </svg>
            </div>
          ))}
        </div>
      </div>

      {/* Print-only signature row */}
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
