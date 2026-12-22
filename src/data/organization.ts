import { AttendancePolicy, AttendanceStatus, Employee } from '../types/attendance';

export const ORGANIZATION = {
  shortName: 'K-Learn World',
  name: 'K-LEARN WORLD',
  legalName: 'K-Learnworld Private Limited',
  tagline: 'Spark of Growth',
  cin: 'U70200AP2026PTC126118',
  incorporatedOn: 'May 29, 2026',
  email: 'info@klearnworld.in',
  websiteUrl: 'https://k-learn-world-spark-of-growth.ai.studio/',
  officeHours: 'Monday – Saturday, 9:30 AM – 6:30 PM',
  addressLines: [
    'D.No. 3-92, Near Sivalayam, Nadimpalli',
    'Cherukupalli, Guntur, Andhra Pradesh 522259',
  ],
  logoPath: '/assets/brand/klearn-logo.webp',
};

export const WORK_LOCATIONS = [
  'Guntur HQ',
  'IDPS Cherukupalli',
  'VCPS Gudavalli',
  'Partner Campus',
  'Remote / WFH',
  'Client Visit',
];

export const DEFAULT_DEPARTMENTS = [
  'Executive Leadership',
  'Executive Management',
  'Finance & Operations',
  'Business Operations',
  'Technical Instruction',
  'Aptitude & Reasoning',
  'Communication & Soft Skills',
  'Outreach & Growth',
  'Digital Media',
  'Academic Coordination',
];

export interface StatusMeta {
  code: AttendanceStatus;
  label: string;
  shortLabel: string;
  payableWeight: number;
  countsAsPresent: boolean;
  requiresTime: boolean;
  description: string;
  cellClass: string;
  activeBtnClass: string;
  textClass: string;
}

export const STATUS_ORDER: AttendanceStatus[] = ['P', 'L', 'HD', 'WFH', 'OD', 'SL', 'A'];

export const STATUS_META: Record<AttendanceStatus, StatusMeta> = {
  P: {
    code: 'P',
    label: 'Present',
    shortLabel: 'Present',
    payableWeight: 1,
    countsAsPresent: true,
    requiresTime: true,
    description: 'On-site attendance within grace period',
    cellClass:
      'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    activeBtnClass:
      'bg-[#15803D] text-white border-[#15803D] dark:bg-emerald-600 dark:border-emerald-600',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
  L: {
    code: 'L',
    label: 'Late',
    shortLabel: 'Late',
    payableWeight: 1,
    countsAsPresent: true,
    requiresTime: true,
    description: 'Arrived after late grace cutoff',
    cellClass:
      'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    activeBtnClass:
      'bg-amber-600 text-white border-amber-600 dark:bg-amber-600 dark:border-amber-600',
    textClass: 'text-amber-700 dark:text-amber-400',
  },
  HD: {
    code: 'HD',
    label: 'Half Day',
    shortLabel: 'Half Day',
    payableWeight: 0.5,
    countsAsPresent: true,
    requiresTime: true,
    description: 'Worked partial shift (0.5 day payable)',
    cellClass:
      'bg-orange-50 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
    activeBtnClass:
      'bg-orange-600 text-white border-orange-600 dark:bg-orange-600 dark:border-orange-600',
    textClass: 'text-orange-700 dark:text-orange-400',
  },
  WFH: {
    code: 'WFH',
    label: 'Work From Home',
    shortLabel: 'WFH',
    payableWeight: 1,
    countsAsPresent: true,
    requiresTime: true,
    description: 'Approved remote working day',
    cellClass:
      'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
    activeBtnClass:
      'bg-sky-700 text-white border-sky-700 dark:bg-sky-600 dark:border-sky-600',
    textClass: 'text-sky-700 dark:text-sky-400',
  },
  OD: {
    code: 'OD',
    label: 'On Duty',
    shortLabel: 'On Duty',
    payableWeight: 1,
    countsAsPresent: true,
    requiresTime: true,
    description: 'Partner school, college session, or official visit',
    cellClass:
      'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
    activeBtnClass:
      'bg-indigo-700 text-white border-indigo-700 dark:bg-indigo-600 dark:border-indigo-600',
    textClass: 'text-indigo-700 dark:text-indigo-400',
  },
  SL: {
    code: 'SL',
    label: 'Leave',
    shortLabel: 'Leave',
    payableWeight: 1,
    countsAsPresent: false,
    requiresTime: false,
    description: 'Approved casual or sick leave',
    cellClass:
      'bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
    activeBtnClass:
      'bg-violet-700 text-white border-violet-700 dark:bg-violet-600 dark:border-violet-600',
    textClass: 'text-violet-700 dark:text-violet-400',
  },
  A: {
    code: 'A',
    label: 'Absent',
    shortLabel: 'Absent',
    payableWeight: 0,
    countsAsPresent: false,
    requiresTime: false,
    description: 'Unexcused absence (loss of pay)',
    cellClass:
      'bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-300',
    activeBtnClass:
      'bg-red-700 text-white border-red-700 dark:bg-red-600 dark:border-red-600',
    textClass: 'text-red-700 dark:text-red-400',
  },
};

export const DEFAULT_POLICY: AttendancePolicy = {
  shiftStart: '09:30',
  shiftEnd: '18:30',
  lateGraceMinutes: 15,
  halfDayHours: 4.5,
  standardDayHours: 9,
  weeklyOffDays: [0], // Sunday off (Monday–Saturday schedule)
};

export const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: 'emp-001',
    employeeCode: 'KLW-001',
    name: 'Gogineni Jithendra Chowdary',
    roleTitle: 'Founder, CEO & Director',
    department: 'Executive Leadership',
    employmentType: 'Full-Time',
    email: 'jithendrachowdarygogineni55@gmail.com',
    phone: '',
    shiftStart: '09:30',
    shiftEnd: '18:30',
    defaultLocation: 'Guntur HQ',
    joinedOn: '2026-05-29',
    photoPath: '/assets/team/jithendra.png',
    active: true,
  },
  {
    id: 'emp-002',
    employeeCode: 'KLW-002',
    name: 'Bollimuntha Amarendranadh',
    roleTitle: 'Co-Founder & Director',
    department: 'Executive Leadership',
    employmentType: 'Full-Time',
    email: 'amarendranadh@klearnworld.in',
    phone: '',
    shiftStart: '09:30',
    shiftEnd: '18:30',
    defaultLocation: 'Guntur HQ',
    joinedOn: '2026-05-29',
    photoPath: '/assets/team/amarendranadh.png',
    active: true,
  },
  {
    id: 'emp-003',
    employeeCode: 'KLW-003',
    name: 'Hemanth Gogineni',
    roleTitle: 'Chief Managing Officer',
    department: 'Executive Management',
    employmentType: 'Full-Time',
    email: 'hemanth@klearnworld.in',
    phone: '',
    shiftStart: '09:30',
    shiftEnd: '18:30',
    defaultLocation: 'Guntur HQ',
    joinedOn: '2026-06-01',
    active: true,
  },
  {
    id: 'emp-004',
    employeeCode: 'KLW-004',
    name: 'Neelima Gogineni',
    roleTitle: 'Chief Financial Officer',
    department: 'Finance & Operations',
    employmentType: 'Full-Time',
    email: 'neelima@klearnworld.in',
    phone: '',
    shiftStart: '09:30',
    shiftEnd: '18:30',
    defaultLocation: 'Guntur HQ',
    joinedOn: '2026-06-01',
    active: true,
  },
  {
    id: 'emp-005',
    employeeCode: 'KLW-005',
    name: 'Poojasri Ramagiri',
    roleTitle: 'Head of Business Operations',
    department: 'Business Operations',
    employmentType: 'Full-Time',
    email: 'poojasri@klearnworld.in',
    phone: '',
    shiftStart: '09:30',
    shiftEnd: '18:30',
    defaultLocation: 'Guntur HQ',
    joinedOn: '2026-06-10',
    photoPath: '/assets/team/poojasri.jpeg',
    active: true,
  },
  {
    id: 'emp-006',
    employeeCode: 'KLW-006',
    name: 'Mattupalli Yesu Rambabu',
    roleTitle: 'Technical Trainer',
    department: 'Technical Instruction',
    employmentType: 'Full-Time',
    email: 'rambabu@klearnworld.in',
    phone: '',
    shiftStart: '09:30',
    shiftEnd: '18:30',
    defaultLocation: 'Guntur HQ',
    joinedOn: '2026-06-15',
    active: true,
  },
  {
    id: 'emp-007',
    employeeCode: 'KLW-007',
    name: 'Subani Shaik',
    roleTitle: 'Marketing Intern',
    department: 'Outreach & Growth',
    employmentType: 'Intern',
    email: 'subani@klearnworld.in',
    phone: '',
    shiftStart: '09:30',
    shiftEnd: '18:30',
    defaultLocation: 'Guntur HQ',
    joinedOn: '2026-07-01',
    active: true,
  },
  {
    id: 'emp-008',
    employeeCode: 'KLW-008',
    name: 'Tata Veeranjaneyalu',
    roleTitle: 'Social Media Intern',
    department: 'Digital Media',
    employmentType: 'Intern',
    email: 'veeranjaneyalu@klearnworld.in',
    phone: '',
    shiftStart: '09:30',
    shiftEnd: '18:30',
    defaultLocation: 'Guntur HQ',
    joinedOn: '2026-07-01',
    active: true,
  },
];
