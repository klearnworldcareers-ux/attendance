export type AttendanceStatus = 'P' | 'L' | 'HD' | 'WFH' | 'OD' | 'SL' | 'A';

export type DerivedDayStatus = AttendanceStatus | 'WO' | 'H' | '';

export type EmploymentType = 'Full-Time' | 'Intern' | 'Part-Time' | 'Contract';

export type NavView = 'daily' | 'monthly' | 'reports' | 'employees' | 'settings';

export type ThemeMode = 'light' | 'dark';

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  roleTitle: string;
  department: string;
  employmentType: EmploymentType;
  email: string;
  phone: string;
  shiftStart: string; // HH:mm
  shiftEnd: string; // HH:mm
  defaultLocation: string;
  joinedOn: string; // YYYY-MM-DD
  photoPath?: string;
  active: boolean;
}

export interface AttendanceRecord {
  status: AttendanceStatus;
  checkIn: string; // HH:mm or ''
  checkOut: string; // HH:mm or ''
  location: string;
  note: string;
  updatedAt: string; // ISO string
}

// Nested map: records[dateStr YYYY-MM-DD][employeeId] = AttendanceRecord
export type AttendanceMap = Record<string, Record<string, AttendanceRecord>>;

export interface Holiday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  category: 'National' | 'Regional' | 'Company';
}

export interface AttendancePolicy {
  shiftStart: string; // HH:mm
  shiftEnd: string; // HH:mm
  lateGraceMinutes: number;
  halfDayHours: number;
  standardDayHours: number;
  weeklyOffDays: number[]; // 0 = Sun, 1 = Mon, ... 6 = Sat
}

export interface AttendanceStore {
  version: number;
  employees: Employee[];
  records: AttendanceMap;
  holidays: Holiday[];
  policy: AttendancePolicy;
}

export interface EmployeeMonthSummary {
  employee: Employee;
  workingDays: number;
  elapsedWorkingDays: number;
  present: number;
  late: number;
  halfDay: number;
  wfh: number;
  onDuty: number;
  leave: number;
  absent: number;
  unmarked: number;
  holidays: number;
  weeklyOffs: number;
  totalMinutes: number;
  payableDays: number;
  attendanceRate: number; // 0..100 based on marked working days (or elapsed working days)
}
