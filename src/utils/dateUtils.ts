import {
  AttendanceMap,
  AttendancePolicy,
  Employee,
  EmployeeMonthSummary,
  Holiday,
} from '../types/attendance';
import { STATUS_META } from '../data/organization';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateISO(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateISO(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function addDaysISO(dateStr: string, delta: number): string {
  const d = parseDateISO(dateStr);
  d.setDate(d.getDate() + delta);
  return formatDateISO(d);
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function getMonthKey(year: number, monthIndex: number): string {
  return `${year}-${pad2(monthIndex + 1)}`;
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function getMonthDates(year: number, monthIndex: number): string[] {
  const count = getDaysInMonth(year, monthIndex);
  const dates: string[] = [];
  for (let day = 1; day <= count; day++) {
    dates.push(`${year}-${pad2(monthIndex + 1)}-${pad2(day)}`);
  }
  return dates;
}

export function getMonthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatLongDate(dateStr: string): string {
  return parseDateISO(dateStr).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatShortWeekday(dateStr: string): string {
  return parseDateISO(dateStr).toLocaleDateString('en-IN', {
    weekday: 'short',
  });
}

export function formatTwoLetterWeekday(dateStr: string): string {
  const names = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  return names[parseDateISO(dateStr).getDay()];
}

export function getWeekDatesMondayFirst(dateStr: string): string[] {
  const d = parseDateISO(dateStr);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + i);
    return formatDateISO(cur);
  });
}

export function timeToMinutes(timeStr: string): number | null {
  if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return null;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

export function calculateWorkedMinutes(checkIn: string, checkOut: string): number {
  const start = timeToMinutes(checkIn);
  const end = timeToMinutes(checkOut);
  if (start === null || end === null || end <= start) return 0;
  return end - start;
}

export function formatDuration(totalMinutes: number): string {
  if (totalMinutes <= 0) return '—';
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (m === 0) return `${h}h 00m`;
  return `${h}h ${pad2(m)}m`;
}

export function formatHoursDecimal(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0.0';
  return (totalMinutes / 60).toFixed(1);
}

export function getLateCutoffHHMM(shiftStart: string, graceMinutes: number): string {
  const start = timeToMinutes(shiftStart) ?? 570; // 09:30
  return minutesToHHMM(start + graceMinutes);
}

export function isCheckInLate(
  checkIn: string,
  shiftStart: string,
  graceMinutes: number
): boolean {
  const actual = timeToMinutes(checkIn);
  const start = timeToMinutes(shiftStart);
  if (actual === null || start === null) return false;
  return actual > start + graceMinutes;
}

export function getHolidayMap(holidays: Holiday[]): Record<string, Holiday> {
  const map: Record<string, Holiday> = {};
  for (const h of holidays) {
    map[h.date] = h;
  }
  return map;
}

export function isWeeklyOff(dateStr: string, policy: AttendancePolicy): boolean {
  return policy.weeklyOffDays.includes(parseDateISO(dateStr).getDay());
}

export function getDefaultActiveDate(
  policy: AttendancePolicy,
  holidays: Holiday[]
): string {
  const today = getTodayISO();
  const holidayMap = getHolidayMap(holidays);
  let cursor = today;
  // Prefer today if working day; otherwise step back up to 3 days to latest working day
  for (let i = 0; i < 4; i++) {
    if (!isWeeklyOff(cursor, policy) && !holidayMap[cursor]) {
      return cursor;
    }
    cursor = addDaysISO(cursor, -1);
  }
  return today;
}

export function computeEmployeeMonthSummary(
  employee: Employee,
  year: number,
  monthIndex: number,
  records: AttendanceMap,
  policy: AttendancePolicy,
  holidayMap: Record<string, Holiday>
): EmployeeMonthSummary {
  const dates = getMonthDates(year, monthIndex);
  const today = getTodayISO();

  let workingDays = 0;
  let elapsedWorkingDays = 0;
  let present = 0;
  let late = 0;
  let halfDay = 0;
  let wfh = 0;
  let onDuty = 0;
  let leave = 0;
  let absent = 0;
  let unmarked = 0;
  let holidays = 0;
  let weeklyOffs = 0;
  let totalMinutes = 0;
  let payableDays = 0;

  for (const dateStr of dates) {
    const rec = records[dateStr]?.[employee.id];
    const holiday = holidayMap[dateStr];
    const off = isWeeklyOff(dateStr, policy);

    if (rec) {
      const meta = STATUS_META[rec.status];
      payableDays += meta.payableWeight;
      totalMinutes += calculateWorkedMinutes(rec.checkIn, rec.checkOut);
      if (rec.status === 'P') present++;
      else if (rec.status === 'L') late++;
      else if (rec.status === 'HD') halfDay++;
      else if (rec.status === 'WFH') wfh++;
      else if (rec.status === 'OD') onDuty++;
      else if (rec.status === 'SL') leave++;
      else if (rec.status === 'A') absent++;

      if (!off && !holiday) {
        workingDays++;
        if (dateStr <= today) elapsedWorkingDays++;
      } else if (holiday) {
        holidays++;
      } else if (off) {
        weeklyOffs++;
      }
    } else if (holiday) {
      holidays++;
    } else if (off) {
      weeklyOffs++;
    } else {
      workingDays++;
      if (dateStr <= today) {
        elapsedWorkingDays++;
        unmarked++;
      }
    }
  }

  const effectiveAttended = present + late + wfh + onDuty + halfDay * 0.5;
  const markedWorkingDays = present + late + wfh + onDuty + halfDay + leave + absent;
  const denominator = markedWorkingDays > 0 ? markedWorkingDays : elapsedWorkingDays;
  const attendanceRate =
    denominator > 0 ? Math.min(100, (effectiveAttended / denominator) * 100) : 0;

  return {
    employee,
    workingDays,
    elapsedWorkingDays,
    present,
    late,
    halfDay,
    wfh,
    onDuty,
    leave,
    absent,
    unmarked,
    holidays,
    weeklyOffs,
    totalMinutes,
    payableDays,
    attendanceRate,
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function escapeCSV(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
