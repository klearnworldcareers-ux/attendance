import {
  AttendanceMap,
  AttendancePolicy,
  AttendanceRecord,
  AttendanceStatus,
  AttendanceStore,
  Employee,
  Holiday,
} from '../types/attendance';
import { DEFAULT_POLICY, INITIAL_EMPLOYEES } from '../data/organization';
import {
  getHolidayMap,
  getMonthDates,
  getTodayISO,
  isWeeklyOff,
  pad2,
} from './dateUtils';

export const STORAGE_KEY = 'klearn_world_attendance_v1';
export const THEME_STORAGE_KEY = 'klearn_attendance_theme';

export function buildDefaultHolidays(year: number): Holiday[] {
  return [
    { id: `hol-${year}-01-01`, date: `${year}-01-01`, name: 'New Year’s Day', category: 'Company' },
    { id: `hol-${year}-01-14`, date: `${year}-01-14`, name: 'Makar Sankranti', category: 'Regional' },
    { id: `hol-${year}-01-26`, date: `${year}-01-26`, name: 'Republic Day', category: 'National' },
    { id: `hol-${year}-03-19`, date: `${year}-03-19`, name: 'Ugadi', category: 'Regional' },
    { id: `hol-${year}-05-01`, date: `${year}-05-01`, name: 'May Day', category: 'Regional' },
    { id: `hol-${year}-08-15`, date: `${year}-08-15`, name: 'Independence Day', category: 'National' },
    { id: `hol-${year}-10-02`, date: `${year}-10-02`, name: 'Gandhi Jayanti', category: 'National' },
    { id: `hol-${year}-10-20`, date: `${year}-10-20`, name: 'Vijaya Dashami (Dussehra)', category: 'Regional' },
    { id: `hol-${year}-11-08`, date: `${year}-11-08`, name: 'Deepavali', category: 'Regional' },
    { id: `hol-${year}-12-25`, date: `${year}-12-25`, name: 'Christmas Day', category: 'National' },
  ];
}

// Simple deterministic hash so seeded sample data stays consistent across resets
function hashNumber(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function makeTime(baseHour: number, baseMin: number, offsetMin: number): string {
  const total = baseHour * 60 + baseMin + offsetMin;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

function buildSeededRecord(
  emp: Employee,
  dateStr: string,
  dayNumber: number,
  isLatestDay: boolean
): AttendanceRecord {
  const h = hashNumber(`${emp.id}-${dateStr}`);
  const roll = h % 100;

  let status: AttendanceStatus = 'P';
  let location = emp.defaultLocation;
  let note = '';

  // Role-authentic sample patterns for K-Learn World team
  if (emp.id === 'emp-001') {
    // Founder & CEO
    if (dayNumber === 11 || dayNumber === 18) {
      status = 'OD';
      location = 'Client Visit';
      note = 'Institutional partnership review';
    } else if (dayNumber === 4) {
      status = 'OD';
      location = 'IDPS Cherukupalli';
      note = 'School cohort review';
    }
  } else if (emp.id === 'emp-002') {
    // Co-Founder & Director
    if (dayNumber === 9) {
      status = 'OD';
      location = 'VCPS Gudavalli';
      note = 'Academic coordination visit';
    } else if (dayNumber === 16) {
      status = 'WFH';
      location = 'Remote / WFH';
      note = 'Governance & planning review';
    }
  } else if (emp.id === 'emp-003') {
    // Chief Managing Officer
    if (dayNumber === 8) {
      status = 'L';
      note = 'Traffic delay on morning commute';
    } else if (dayNumber === 14) {
      status = 'OD';
      location = 'Partner Campus';
      note = 'Batch scheduling check-in';
    }
  } else if (emp.id === 'emp-004') {
    // Chief Financial Officer
    if (dayNumber === 5 || dayNumber === 17) {
      status = 'WFH';
      location = 'Remote / WFH';
      note = 'Monthly finance & compliance';
    } else if (dayNumber === 12) {
      status = 'SL';
      location = '—';
      note = 'Approved personal leave';
    }
  } else if (emp.id === 'emp-005') {
    // Head of Business Operations
    if (dayNumber === 10 || dayNumber === 19) {
      status = 'OD';
      location = 'IDPS Cherukupalli';
      note = 'Batch delivery supervision';
    } else if (dayNumber === 3) {
      status = 'L';
      note = 'Vendor follow-up before arrival';
    }
  } else if (emp.id === 'emp-006') {
    // Technical Trainer
    if (dayNumber === 2 || dayNumber === 7 || dayNumber === 15) {
      status = 'OD';
      location = 'Partner Campus';
      note = 'CRT & programming fundamentals workshop';
    } else if (dayNumber === 11) {
      status = 'HD';
      note = 'Morning session completed; medical appointment';
    } else if (dayNumber === 19) {
      status = 'OD';
      location = 'VCPS Gudavalli';
      note = 'Aptitude & reasoning lab session';
    }
  } else if (emp.id === 'emp-007') {
    // Marketing Intern
    if (dayNumber === 4 || dayNumber === 14) {
      status = 'OD';
      location = 'Partner Campus';
      note = 'Student outreach campaign';
    } else if (dayNumber === 16) {
      status = 'SL';
      location = '—';
      note = 'College exam leave (approved)';
    } else if (dayNumber === 19) {
      status = 'L';
      note = 'Arrived 22 mins after shift start';
    }
  } else if (emp.id === 'emp-008') {
    // Social Media Intern
    if (dayNumber === 10) {
      status = 'WFH';
      location = 'Remote / WFH';
      note = 'YouTube video editing & thumbnails';
    } else if (dayNumber === 12) {
      status = 'A';
      location = '—';
      note = 'Prior notice not submitted';
    } else if (dayNumber === 18) {
      status = 'HD';
      note = 'Event coverage wrap-up, half day';
    } else if (dayNumber === 19) {
      status = 'WFH';
      location = 'Remote / WFH';
      note = 'Weekly content calendar & reel edits';
    }
  }

  // Fallback subtle realism for later dates in the month if user opens past day 20
  if (dayNumber > 20 && roll >= 93) {
    status = 'L';
  }

  const nowIso = new Date().toISOString();

  if (status === 'A' || status === 'SL') {
    return {
      status,
      checkIn: '',
      checkOut: '',
      location: 'Guntur HQ',
      note,
      updatedAt: nowIso,
    };
  }

  if (status === 'HD') {
    return {
      status,
      checkIn: makeTime(9, 25, h % 12),
      checkOut: makeTime(13, 55, (h >> 3) % 20),
      location,
      note,
      updatedAt: nowIso,
    };
  }

  if (status === 'L') {
    return {
      status,
      checkIn: makeTime(9, 50, h % 25),
      checkOut: makeTime(18, 30, (h >> 2) % 20),
      location,
      note,
      updatedAt: nowIso,
    };
  }

  const checkIn = makeTime(9, 18, h % 22);
  // Keep realistic checkout; if isLatestDay and today is active weekday, still show complete shift
  const checkOut = isLatestDay ? makeTime(18, 25, (h >> 2) % 22) : makeTime(18, 22, (h >> 3) % 28);

  return {
    status,
    checkIn,
    checkOut,
    location,
    note,
    updatedAt: nowIso,
  };
}

export function buildSeededStore(): AttendanceStore {
  const today = new Date();
  const year = today.getFullYear();
  const monthIndex = today.getMonth();
  const todayISO = getTodayISO();

  const policy: AttendancePolicy = { ...DEFAULT_POLICY, weeklyOffDays: [...DEFAULT_POLICY.weeklyOffDays] };
  const holidays = buildDefaultHolidays(year);
  const holidayMap = getHolidayMap(holidays);
  const employees = INITIAL_EMPLOYEES.map((e) => ({ ...e }));

  const records: AttendanceMap = {};
  const dates = getMonthDates(year, monthIndex);
  const workingPastDates = dates.filter(
    (d) => d <= todayISO && !isWeeklyOff(d, policy) && !holidayMap[d]
  );

  workingPastDates.forEach((dateStr, idx) => {
    const dayNumber = Number(dateStr.slice(8, 10));
    const isLatestDay = idx === workingPastDates.length - 1;
    records[dateStr] = {};
    for (const emp of employees) {
      records[dateStr][emp.id] = buildSeededRecord(emp, dateStr, dayNumber, isLatestDay);
    }
  });

  return {
    version: 1,
    employees,
    records,
    holidays,
    policy,
  };
}

export function loadAttendanceStore(): AttendanceStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildSeededStore();
    const parsed = JSON.parse(raw) as Partial<AttendanceStore>;
    if (
      !parsed ||
      !Array.isArray(parsed.employees) ||
      !parsed.records ||
      !Array.isArray(parsed.holidays) ||
      !parsed.policy
    ) {
      return buildSeededStore();
    }
    return {
      version: 1,
      employees: parsed.employees,
      records: parsed.records,
      holidays: parsed.holidays,
      policy: {
        ...DEFAULT_POLICY,
        ...parsed.policy,
        weeklyOffDays: Array.isArray(parsed.policy.weeklyOffDays)
          ? parsed.policy.weeklyOffDays
          : [0],
      },
    };
  } catch {
    return buildSeededStore();
  }
}

export function saveAttendanceStore(store: AttendanceStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors silently
  }
}
