import {
  AttendancePolicy,
  AttendanceStatus,
  Employee,
  Holiday,
} from '../types/attendance';
import {
  AllowedEmail,
  ApprovalStatus,
  LeaveRequest,
  PortalAttendanceEntry,
  RequestStatus,
  RequestTargetStatus,
  RequestType,
  RosterMember,
  UserProfile,
} from '../types/portal';
import { DEFAULT_POLICY, INITIAL_EMPLOYEES } from '../data/organization';
import { buildDefaultHolidays } from '../utils/seedData';
import { addDaysISO } from '../utils/dateUtils';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  handleDbError,
  OperationType,
  supabase,
} from './supabase';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CODE_RE = /^[A-Za-z0-9\-_]+$/;

type Row = Record<string, unknown>;

function clampStr(val: string | undefined | null, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function sanitizeCode(code: string): string {
  const cleaned = code.trim().replace(/[^A-Za-z0-9\-_]/g, '').slice(0, 24);
  return cleaned || `KLW-${Math.floor(100 + Math.random() * 899)}`;
}

function safeTime(val: string | undefined | null, fallback = ''): string {
  const trimmed = String(val ?? '').trim();
  if (!trimmed) return fallback;
  return TIME_RE.test(trimmed) ? trimmed : fallback;
}

function safeDate(val: string | undefined | null, fallback: string): string {
  const trimmed = String(val ?? '').trim();
  return DATE_RE.test(trimmed) ? trimmed : fallback;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function monthRange(year: number, monthIndex: number): { start: string; end: string } {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return { start: `${prefix}-01`, end: `${prefix}-${String(lastDay).padStart(2, '0')}` };
}

// ---------- Row mappers (snake_case DB -> camelCase app) ----------
function rowToProfile(r: Row): UserProfile {
  return {
    uid: String(r.uid),
    email: String(r.email ?? ''),
    displayName: String(r.display_name ?? 'Employee'),
    photoURL: (r.photo_url as string | null) ?? undefined,
    employeeCode: String(r.employee_code ?? ''),
    roleTitle: String(r.role_title ?? ''),
    department: String(r.department ?? ''),
    employmentType: r.employment_type as UserProfile['employmentType'],
    shiftStart: String(r.shift_start ?? DEFAULT_POLICY.shiftStart),
    shiftEnd: String(r.shift_end ?? DEFAULT_POLICY.shiftEnd),
    defaultLocation: String(r.default_location ?? ''),
    phone: String(r.phone ?? ''),
    active: Boolean(r.active),
    joinedOn: String(r.joined_on ?? ''),
    approvalStatus: r.approval_status as ApprovalStatus,
    reviewNote: String(r.review_note ?? ''),
    reviewedBy: String(r.reviewed_by ?? ''),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function rowToAttendance(r: Row, idField: 'uid' | 'roster_id'): PortalAttendanceEntry {
  return {
    uid: String(r[idField]),
    date: String(r.date),
    status: r.status as AttendanceStatus,
    checkIn: String(r.check_in ?? ''),
    checkOut: String(r.check_out ?? ''),
    location: String(r.location ?? ''),
    note: String(r.note ?? ''),
    source: (r.source as 'self' | 'admin') ?? 'self',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function rowToLeave(r: Row): LeaveRequest {
  return {
    id: String(r.id),
    uid: String(r.uid),
    employeeName: String(r.employee_name ?? ''),
    employeeCode: String(r.employee_code ?? ''),
    type: r.type as RequestType,
    startDate: String(r.start_date),
    endDate: String(r.end_date),
    requestedStatus: r.requested_status as RequestTargetStatus,
    reason: String(r.reason ?? ''),
    status: r.status as RequestStatus,
    adminComment: String(r.admin_comment ?? ''),
    reviewedBy: String(r.reviewed_by ?? ''),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function rowToRoster(r: Row): RosterMember {
  return {
    id: String(r.id),
    employeeCode: String(r.employee_code ?? ''),
    name: String(r.name ?? ''),
    roleTitle: String(r.role_title ?? ''),
    department: String(r.department ?? ''),
    employmentType: r.employment_type as RosterMember['employmentType'],
    email: String(r.email ?? ''),
    defaultLocation: String(r.default_location ?? ''),
    shiftStart: String(r.shift_start ?? ''),
    shiftEnd: String(r.shift_end ?? ''),
    joinedOn: String(r.joined_on ?? ''),
    photoPath: (r.photo_path as string | null) ?? undefined,
    active: Boolean(r.active),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function rowToAllowed(r: Row): AllowedEmail {
  return {
    email: String(r.email),
    name: String(r.name ?? ''),
    employeeCode: String(r.employee_code ?? ''),
    active: Boolean(r.active),
    addedBy: String(r.added_by ?? ''),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function profileToEmployee(profile: UserProfile): Employee {
  return {
    id: profile.uid,
    employeeCode: profile.employeeCode,
    name: profile.displayName,
    roleTitle: profile.roleTitle,
    department: profile.department,
    employmentType: profile.employmentType,
    email: profile.email,
    phone: profile.phone,
    shiftStart: profile.shiftStart,
    shiftEnd: profile.shiftEnd,
    defaultLocation: profile.defaultLocation,
    joinedOn: profile.joinedOn,
    photoPath: profile.photoURL || undefined,
    active: profile.active,
  };
}

export function isBootstrappedAdminEmail(email: string | null | undefined, verified?: boolean): boolean {
  return Boolean(
    verified && email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

export async function checkIsAdminUser(
  _uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): Promise<boolean> {
  if (isBootstrappedAdminEmail(email, emailVerified)) return true;
  if (!emailVerified) return false;
  const { data, error } = await supabase.rpc('is_admin');
  if (error) return false;
  return Boolean(data);
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('uid', uid).maybeSingle();
  if (error) handleDbError(error, OperationType.GET, `profiles/${uid}`);
  return data ? rowToProfile(data) : null;
}

export function getEffectiveApprovalStatus(profile: UserProfile): ApprovalStatus {
  if (profile.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return 'approved';
  }
  return profile.approvalStatus ?? 'pending';
}

export async function createSelfUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  employeeCode: string;
  roleTitle: string;
  department: string;
  employmentType: UserProfile['employmentType'];
  defaultLocation: string;
  phone: string;
  shiftStart: string;
  shiftEnd: string;
  joinedOn: string;
  initialApprovalStatus?: ApprovalStatus;
}): Promise<UserProfile> {
  const cleanCode = sanitizeCode(params.employeeCode);
  if (!CODE_RE.test(cleanCode)) {
    throw new Error('Employee ID may only contain letters, numbers, dashes, or underscores.');
  }
  const approvalStatus: ApprovalStatus = params.initialApprovalStatus ?? 'approved';

  const payload: Row = {
    uid: params.uid,
    email: clampStr(params.email, 254).toLowerCase(),
    display_name: clampStr(params.displayName, 100) || 'Employee',
    employee_code: cleanCode,
    role_title: clampStr(params.roleTitle, 100) || 'Team Member',
    department: clampStr(params.department, 80) || 'Academic Coordination',
    employment_type: params.employmentType,
    shift_start: safeTime(params.shiftStart, DEFAULT_POLICY.shiftStart),
    shift_end: safeTime(params.shiftEnd, DEFAULT_POLICY.shiftEnd),
    default_location: clampStr(params.defaultLocation, 80) || 'Guntur HQ',
    phone: clampStr(params.phone, 24),
    active: true,
    joined_on: safeDate(params.joinedOn, todayISO()),
    approval_status: approvalStatus,
    review_note: '',
    reviewed_by: approvalStatus === 'approved' ? params.uid : '',
  };
  if (params.photoURL && /^https?:\/\//i.test(params.photoURL)) {
    payload.photo_url = clampStr(params.photoURL, 500);
  }

  const { data, error } = await supabase.from('profiles').insert(payload).select('*').single();
  if (error) handleDbError(error, OperationType.CREATE, `profiles/${params.uid}`);
  return rowToProfile(data);
}

export async function updateOwnProfile(
  uid: string,
  updates: { displayName: string; phone: string; defaultLocation: string }
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      display_name: clampStr(updates.displayName, 100) || 'Employee',
      phone: clampStr(updates.phone, 24),
      default_location: clampStr(updates.defaultLocation, 80) || 'Guntur HQ',
    })
    .eq('uid', uid);
  if (error) handleDbError(error, OperationType.UPDATE, `profiles/${uid}`);
}

export async function adminUpdateUserProfile(
  uid: string,
  updates: Partial<{
    displayName: string;
    employeeCode: string;
    roleTitle: string;
    department: string;
    employmentType: UserProfile['employmentType'];
    shiftStart: string;
    shiftEnd: string;
    defaultLocation: string;
    phone: string;
    active: boolean;
    joinedOn: string;
  }>
): Promise<void> {
  const clean: Row = {};
  if (updates.displayName !== undefined) clean.display_name = clampStr(updates.displayName, 100) || 'Employee';
  if (updates.employeeCode !== undefined) clean.employee_code = sanitizeCode(updates.employeeCode);
  if (updates.roleTitle !== undefined) clean.role_title = clampStr(updates.roleTitle, 100) || 'Team Member';
  if (updates.department !== undefined) clean.department = clampStr(updates.department, 80) || 'Academic Coordination';
  if (updates.employmentType !== undefined) clean.employment_type = updates.employmentType;
  if (updates.shiftStart !== undefined) clean.shift_start = safeTime(updates.shiftStart, DEFAULT_POLICY.shiftStart);
  if (updates.shiftEnd !== undefined) clean.shift_end = safeTime(updates.shiftEnd, DEFAULT_POLICY.shiftEnd);
  if (updates.defaultLocation !== undefined) clean.default_location = clampStr(updates.defaultLocation, 80) || 'Guntur HQ';
  if (updates.phone !== undefined) clean.phone = clampStr(updates.phone, 24);
  if (updates.active !== undefined) clean.active = Boolean(updates.active);
  if (updates.joinedOn !== undefined) clean.joined_on = safeDate(updates.joinedOn, todayISO());
  if (Object.keys(clean).length === 0) return;

  const { error } = await supabase.from('profiles').update(clean).eq('uid', uid);
  if (error) handleDbError(error, OperationType.UPDATE, `profiles/${uid}`);
}

export async function setUserApprovalStatus(params: {
  uid: string;
  approvalStatus: ApprovalStatus;
  adminUid: string;
  reviewNote?: string;
}): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      approval_status: params.approvalStatus,
      active: params.approvalStatus === 'approved',
      review_note: clampStr(params.reviewNote, 300),
      reviewed_by: clampStr(params.adminUid, 128),
    })
    .eq('uid', params.uid);
  if (error) handleDbError(error, OperationType.UPDATE, `profiles/${params.uid}`);
}

export async function fetchAllPortalUsers(): Promise<UserProfile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('employee_code')
    .limit(150);
  if (error) handleDbError(error, OperationType.LIST, 'profiles');
  return (data ?? []).map(rowToProfile);
}

export async function fetchUserAttendanceMonth(
  uid: string,
  year: number,
  monthIndex: number
): Promise<Record<string, PortalAttendanceEntry>> {
  const { start, end } = monthRange(year, monthIndex);
  const { data, error } = await supabase
    .from('attendance')
    .select('*')
    .eq('uid', uid)
    .gte('date', start)
    .lte('date', end)
    .limit(35);
  if (error) handleDbError(error, OperationType.LIST, `attendance/${uid}`);
  const result: Record<string, PortalAttendanceEntry> = {};
  for (const row of data ?? []) {
    const entry = rowToAttendance(row, 'uid');
    result[entry.date] = entry;
  }
  return result;
}

export async function fetchAttendanceEntry(
  uid: string,
  dateStr: string
): Promise<PortalAttendanceEntry | null> {
  const { data, error } = await supabase
    .from('attendance')
    .select('*')
    .eq('uid', uid)
    .eq('date', dateStr)
    .maybeSingle();
  if (error) handleDbError(error, OperationType.GET, `attendance/${uid}/${dateStr}`);
  return data ? rowToAttendance(data, 'uid') : null;
}

export async function saveAttendanceEntry(params: {
  uid: string;
  date: string;
  status: AttendanceStatus;
  checkIn: string;
  checkOut: string;
  location: string;
  note: string;
  source: 'self' | 'admin';
}): Promise<void> {
  const dateStr = safeDate(params.date, todayISO());
  const { error } = await supabase.from('attendance').upsert(
    {
      uid: params.uid,
      date: dateStr,
      status: params.status,
      check_in: safeTime(params.checkIn, ''),
      check_out: safeTime(params.checkOut, ''),
      location: clampStr(params.location, 80),
      note: clampStr(params.note, 300),
      source: params.source,
    },
    { onConflict: 'uid,date' }
  );
  if (error) handleDbError(error, OperationType.WRITE, `attendance/${params.uid}/${dateStr}`);
}

export async function deleteAttendanceEntry(uid: string, dateStr: string): Promise<void> {
  const { error } = await supabase.from('attendance').delete().eq('uid', uid).eq('date', dateStr);
  if (error) handleDbError(error, OperationType.DELETE, `attendance/${uid}/${dateStr}`);
}

export async function fetchAllTeamAttendanceForMonth(
  users: UserProfile[],
  year: number,
  monthIndex: number
): Promise<Record<string, Record<string, PortalAttendanceEntry>>> {
  const map: Record<string, Record<string, PortalAttendanceEntry>> = {};
  if (users.length === 0) return map;
  const { start, end } = monthRange(year, monthIndex);
  const { data, error } = await supabase
    .from('attendance')
    .select('*')
    .in('uid', users.map((u) => u.uid))
    .gte('date', start)
    .lte('date', end);
  if (error) handleDbError(error, OperationType.LIST, 'attendance');
  for (const row of data ?? []) {
    const entry = rowToAttendance(row, 'uid');
    if (!map[entry.date]) map[entry.date] = {};
    map[entry.date][entry.uid] = entry;
  }
  return map;
}

// ---------- Leave & Correction Requests ----------
export async function fetchOwnLeaveRequests(uid: string): Promise<LeaveRequest[]> {
  const { data, error } = await supabase
    .from('leave_requests')
    .select('*')
    .eq('uid', uid)
    .order('start_date', { ascending: false })
    .limit(100);
  if (error) handleDbError(error, OperationType.LIST, 'leave_requests');
  return (data ?? []).map(rowToLeave);
}

export async function fetchAllLeaveRequests(): Promise<LeaveRequest[]> {
  const { data, error } = await supabase
    .from('leave_requests')
    .select('*')
    .order('start_date', { ascending: false })
    .limit(150);
  if (error) handleDbError(error, OperationType.LIST, 'leave_requests');
  return (data ?? []).map(rowToLeave).sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (a.status !== 'pending' && b.status === 'pending') return 1;
    return b.startDate.localeCompare(a.startDate);
  });
}

export async function submitLeaveRequest(params: {
  uid: string;
  employeeName: string;
  employeeCode: string;
  type: RequestType;
  startDate: string;
  endDate: string;
  requestedStatus: RequestTargetStatus;
  reason: string;
}): Promise<string> {
  const start = safeDate(params.startDate, todayISO());
  const rawEnd = safeDate(params.endDate, start);
  const end = rawEnd < start ? start : rawEnd;
  const reason = clampStr(params.reason, 500);
  if (reason.length < 3) {
    throw new Error('Please provide a brief reason (at least 3 characters).');
  }

  const { data, error } = await supabase
    .from('leave_requests')
    .insert({
      uid: params.uid,
      employee_name: clampStr(params.employeeName, 100) || 'Employee',
      employee_code: clampStr(params.employeeCode, 24),
      type: params.type,
      start_date: start,
      end_date: end,
      requested_status: params.requestedStatus,
      reason,
    })
    .select('id')
    .single();
  if (error) handleDbError(error, OperationType.CREATE, 'leave_requests');
  return String(data.id);
}

export async function cancelOwnLeaveRequest(requestId: string): Promise<void> {
  const { error } = await supabase.from('leave_requests').delete().eq('id', requestId);
  if (error) handleDbError(error, OperationType.DELETE, `leave_requests/${requestId}`);
}

export async function reviewLeaveRequest(params: {
  request: LeaveRequest;
  decision: Extract<RequestStatus, 'approved' | 'rejected'>;
  adminUid: string;
  adminComment: string;
}): Promise<void> {
  const path = `leave_requests/${params.request.id}`;
  const { error } = await supabase
    .from('leave_requests')
    .update({
      status: params.decision,
      admin_comment: clampStr(params.adminComment, 300),
      reviewed_by: params.adminUid,
    })
    .eq('id', params.request.id);
  if (error) handleDbError(error, OperationType.UPDATE, path);

  if (params.decision !== 'approved') return;

  // Reflect approved Leave / WFH / OD / Correction in attendance (max 14 days per approval)
  const req = params.request;
  const requiresTime = req.requestedStatus !== 'SL';
  const rows: Row[] = [];
  let cursor = req.startDate;
  for (let i = 0; i < 14 && cursor <= req.endDate; i++) {
    rows.push({
      uid: req.uid,
      date: cursor,
      status: req.requestedStatus,
      check_in: requiresTime ? '09:30' : '',
      check_out: req.requestedStatus === 'HD' ? '14:00' : requiresTime ? '18:30' : '',
      location:
        req.requestedStatus === 'WFH'
          ? 'Remote / WFH'
          : req.requestedStatus === 'OD'
            ? 'Partner Campus'
            : 'Guntur HQ',
      note: `${req.type} approved: ${clampStr(req.reason, 220)}`,
      source: 'admin',
    });
    cursor = addDaysISO(cursor, 1);
  }
  if (rows.length === 0) return;
  const { error: attError } = await supabase
    .from('attendance')
    .upsert(rows, { onConflict: 'uid,date' });
  if (attError) handleDbError(attError, OperationType.WRITE, path);
}

// ---------- Policy & Holidays ----------
export async function fetchPolicy(): Promise<AttendancePolicy> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'policy')
    .maybeSingle();
  if (error || !data) return DEFAULT_POLICY;
  const value = (data.value ?? {}) as Partial<AttendancePolicy>;
  return {
    shiftStart: safeTime(value.shiftStart, DEFAULT_POLICY.shiftStart),
    shiftEnd: safeTime(value.shiftEnd, DEFAULT_POLICY.shiftEnd),
    lateGraceMinutes:
      typeof value.lateGraceMinutes === 'number' ? value.lateGraceMinutes : DEFAULT_POLICY.lateGraceMinutes,
    halfDayHours:
      typeof value.halfDayHours === 'number' ? value.halfDayHours : DEFAULT_POLICY.halfDayHours,
    standardDayHours:
      typeof value.standardDayHours === 'number' ? value.standardDayHours : DEFAULT_POLICY.standardDayHours,
    weeklyOffDays: Array.isArray(value.weeklyOffDays)
      ? value.weeklyOffDays
      : [...DEFAULT_POLICY.weeklyOffDays],
  };
}

export async function savePolicy(policy: AttendancePolicy): Promise<void> {
  const value = {
    shiftStart: safeTime(policy.shiftStart, DEFAULT_POLICY.shiftStart),
    shiftEnd: safeTime(policy.shiftEnd, DEFAULT_POLICY.shiftEnd),
    lateGraceMinutes: Math.max(0, Math.min(180, Math.round(policy.lateGraceMinutes))),
    halfDayHours: Math.max(1, Math.min(12, policy.halfDayHours)),
    standardDayHours: Math.max(1, Math.min(16, policy.standardDayHours)),
    weeklyOffDays: policy.weeklyOffDays
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      .slice(0, 7),
  };
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key: 'policy', value }, { onConflict: 'key' });
  if (error) handleDbError(error, OperationType.WRITE, 'app_settings/policy');
}

export async function fetchHolidays(): Promise<Holiday[]> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'holidays')
    .maybeSingle();
  const items = (data?.value as { items?: unknown } | undefined)?.items;
  if (error || !Array.isArray(items)) {
    return buildDefaultHolidays(new Date().getFullYear());
  }
  return items as Holiday[];
}

export async function saveHolidays(items: Holiday[]): Promise<void> {
  const cleanItems = items.slice(0, 50).map((h) => ({
    id: clampStr(h.id, 64),
    date: safeDate(h.date, todayISO()),
    name: clampStr(h.name, 100),
    category: h.category,
  }));
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key: 'holidays', value: { items: cleanItems } }, { onConflict: 'key' });
  if (error) handleDbError(error, OperationType.WRITE, 'app_settings/holidays');
}

// ---------- Admin Roster & Pre-Sign-In Attendance ----------
export const ROSTER_ID_PREFIX = 'roster:';

export function isRosterEmployeeId(employeeId: string): boolean {
  return employeeId.startsWith(ROSTER_ID_PREFIX);
}

export function extractRosterId(employeeId: string): string {
  return employeeId.slice(ROSTER_ID_PREFIX.length);
}

export function rosterToEmployee(member: RosterMember): Employee {
  return {
    id: `${ROSTER_ID_PREFIX}${member.id}`,
    employeeCode: member.employeeCode,
    name: member.name,
    roleTitle: member.roleTitle,
    department: member.department,
    employmentType: member.employmentType,
    email: member.email,
    phone: '',
    shiftStart: member.shiftStart,
    shiftEnd: member.shiftEnd,
    defaultLocation: member.defaultLocation,
    joinedOn: member.joinedOn,
    photoPath: member.photoPath || undefined,
    active: member.active,
  };
}

export function buildUnifiedAdminEmployees(
  users: UserProfile[],
  roster: RosterMember[]
): { employees: Employee[]; linkedRosterIds: Set<string> } {
  const approvedUsers = users.filter((u) => getEffectiveApprovalStatus(u) === 'approved');
  const userEmployees = approvedUsers.map(profileToEmployee);
  const matchedCodes = new Set(approvedUsers.map((u) => u.employeeCode.toLowerCase()));
  const matchedEmails = new Set(approvedUsers.map((u) => u.email.toLowerCase()));
  const linkedRosterIds = new Set<string>();

  const pendingRosterEmployees: Employee[] = [];
  for (const r of roster) {
    const isMatched =
      matchedCodes.has(r.employeeCode.toLowerCase()) ||
      (r.email && matchedEmails.has(r.email.toLowerCase()));
    if (isMatched) linkedRosterIds.add(r.id);
    else pendingRosterEmployees.push(rosterToEmployee(r));
  }

  const employees = [...userEmployees, ...pendingRosterEmployees].sort((a, b) =>
    a.employeeCode.localeCompare(b.employeeCode)
  );
  return { employees, linkedRosterIds };
}

export async function fetchRoster(): Promise<RosterMember[]> {
  const { data, error } = await supabase
    .from('roster')
    .select('*')
    .order('employee_code')
    .limit(100);
  if (error) handleDbError(error, OperationType.LIST, 'roster');
  return (data ?? []).map(rowToRoster);
}

export async function seedKLearnRoster(): Promise<void> {
  const rows = INITIAL_EMPLOYEES.map((emp) => ({
    id: emp.employeeCode,
    employee_code: emp.employeeCode,
    name: emp.name,
    role_title: emp.roleTitle,
    department: emp.department,
    employment_type: emp.employmentType,
    email: emp.email,
    default_location: emp.defaultLocation,
    shift_start: emp.shiftStart,
    shift_end: emp.shiftEnd,
    joined_on: emp.joinedOn,
    active: emp.active,
    photo_path: emp.photoPath ?? null,
  }));
  const { error } = await supabase.from('roster').upsert(rows, { onConflict: 'id' });
  if (error) handleDbError(error, OperationType.WRITE, 'roster');
}

export async function saveRosterMember(params: {
  employeeCode: string;
  name: string;
  roleTitle: string;
  department: string;
  employmentType: RosterMember['employmentType'];
  email: string;
  defaultLocation: string;
  shiftStart: string;
  shiftEnd: string;
  joinedOn: string;
  photoPath?: string;
  active: boolean;
}): Promise<void> {
  const cleanCode = sanitizeCode(params.employeeCode);
  const row: Row = {
    id: cleanCode,
    employee_code: cleanCode,
    name: clampStr(params.name, 100) || 'Team Member',
    role_title: clampStr(params.roleTitle, 100) || 'Team Member',
    department: clampStr(params.department, 80) || 'Academic Coordination',
    employment_type: params.employmentType,
    email: clampStr(params.email, 254),
    default_location: clampStr(params.defaultLocation, 80) || 'Guntur HQ',
    shift_start: safeTime(params.shiftStart, DEFAULT_POLICY.shiftStart),
    shift_end: safeTime(params.shiftEnd, DEFAULT_POLICY.shiftEnd),
    joined_on: safeDate(params.joinedOn, todayISO()),
    active: Boolean(params.active),
  };
  if (params.photoPath) row.photo_path = clampStr(params.photoPath, 300);
  const { error } = await supabase.from('roster').upsert(row, { onConflict: 'id' });
  if (error) handleDbError(error, OperationType.WRITE, `roster/${cleanCode}`);
}

export async function deleteRosterMember(rosterId: string): Promise<void> {
  const { error } = await supabase.from('roster').delete().eq('id', rosterId);
  if (error) handleDbError(error, OperationType.DELETE, `roster/${rosterId}`);
}

export async function fetchRosterAttendanceMonth(
  rosterId: string,
  year: number,
  monthIndex: number
): Promise<Record<string, PortalAttendanceEntry>> {
  const { start, end } = monthRange(year, monthIndex);
  const { data, error } = await supabase
    .from('roster_attendance')
    .select('*')
    .eq('roster_id', rosterId)
    .gte('date', start)
    .lte('date', end)
    .limit(35);
  if (error) handleDbError(error, OperationType.LIST, `roster_attendance/${rosterId}`);
  const result: Record<string, PortalAttendanceEntry> = {};
  for (const row of data ?? []) {
    const entry = rowToAttendance(row, 'roster_id');
    result[entry.date] = entry;
  }
  return result;
}

export async function saveRosterAttendanceEntry(params: {
  rosterId: string;
  date: string;
  status: AttendanceStatus;
  checkIn: string;
  checkOut: string;
  location: string;
  note: string;
}): Promise<void> {
  const dateStr = safeDate(params.date, todayISO());
  const { error } = await supabase.from('roster_attendance').upsert(
    {
      roster_id: params.rosterId,
      date: dateStr,
      status: params.status,
      check_in: safeTime(params.checkIn, ''),
      check_out: safeTime(params.checkOut, ''),
      location: clampStr(params.location, 80),
      note: clampStr(params.note, 300),
      source: 'admin',
    },
    { onConflict: 'roster_id,date' }
  );
  if (error) handleDbError(error, OperationType.WRITE, `roster_attendance/${params.rosterId}/${dateStr}`);
}

export async function deleteRosterAttendanceEntry(rosterId: string, dateStr: string): Promise<void> {
  const { error } = await supabase
    .from('roster_attendance')
    .delete()
    .eq('roster_id', rosterId)
    .eq('date', dateStr);
  if (error) handleDbError(error, OperationType.DELETE, `roster_attendance/${rosterId}/${dateStr}`);
}

export async function fetchAllUnifiedTeamAttendanceForMonth(
  users: UserProfile[],
  roster: RosterMember[],
  year: number,
  monthIndex: number
): Promise<Record<string, Record<string, PortalAttendanceEntry>>> {
  const { linkedRosterIds } = buildUnifiedAdminEmployees(users, roster);
  const approvedUsers = users.filter((u) => getEffectiveApprovalStatus(u) === 'approved');
  const map = await fetchAllTeamAttendanceForMonth(approvedUsers, year, monthIndex);

  const unlinkedIds = roster.filter((r) => !linkedRosterIds.has(r.id)).map((r) => r.id);
  if (unlinkedIds.length === 0) return map;

  const { start, end } = monthRange(year, monthIndex);
  const { data, error } = await supabase
    .from('roster_attendance')
    .select('*')
    .in('roster_id', unlinkedIds)
    .gte('date', start)
    .lte('date', end);
  if (error) handleDbError(error, OperationType.LIST, 'roster_attendance');
  for (const row of data ?? []) {
    const entry = rowToAttendance(row, 'roster_id');
    if (!map[entry.date]) map[entry.date] = {};
    map[entry.date][`${ROSTER_ID_PREFIX}${entry.uid}`] = entry;
  }
  return map;
}

export async function fetchAdminGrants(): Promise<string[]> {
  const { data, error } = await supabase.from('admins').select('uid').limit(50);
  if (error) return [];
  return (data ?? []).map((r) => String(r.uid));
}

export async function setAdminGrant(
  targetUser: UserProfile,
  grantedByUid: string,
  grant: boolean
): Promise<void> {
  const path = `admins/${targetUser.uid}`;
  if (grant) {
    const { error } = await supabase.from('admins').upsert(
      {
        uid: targetUser.uid,
        email: clampStr(targetUser.email, 254),
        granted_by: grantedByUid,
      },
      { onConflict: 'uid', ignoreDuplicates: true }
    );
    if (error) handleDbError(error, OperationType.WRITE, path);
  } else {
    const { error } = await supabase.from('admins').delete().eq('uid', targetUser.uid);
    if (error) handleDbError(error, OperationType.DELETE, path);
  }
}

// ---------- Strict Email Allowlist ----------
const EMAIL_ID_RE = /^[^/\s@]+@[^/\s@]+\.[^/\s@]+$/;

export function normalizeEmail(email: string | null | undefined): string {
  return String(email ?? '').trim().toLowerCase().slice(0, 254);
}

export function isValidEmailAddress(email: string): boolean {
  const clean = normalizeEmail(email);
  return clean.length >= 3 && clean.length <= 254 && EMAIL_ID_RE.test(clean);
}

export async function checkIsEmailAllowed(
  email: string | null | undefined,
  emailVerified: boolean
): Promise<{ allowed: boolean; entry: AllowedEmail | null }> {
  const clean = normalizeEmail(email);
  if (!emailVerified || !clean) return { allowed: false, entry: null };
  if (isBootstrappedAdminEmail(clean, emailVerified)) {
    return {
      allowed: true,
      entry: {
        email: clean,
        name: 'Gogineni Jithendra Chowdary',
        employeeCode: 'KLW-001',
        active: true,
        addedBy: 'system',
      },
    };
  }
  const { data, error } = await supabase
    .from('allowed_emails')
    .select('*')
    .eq('email', clean)
    .maybeSingle();
  if (error || !data) return { allowed: false, entry: null };
  const entry = rowToAllowed(data);
  return { allowed: entry.active, entry };
}

export async function fetchAllowedEmails(): Promise<AllowedEmail[]> {
  const { data, error } = await supabase.from('allowed_emails').select('*').limit(200);
  if (error) handleDbError(error, OperationType.LIST, 'allowed_emails');
  return (data ?? []).map(rowToAllowed).sort((a, b) => {
    if (a.employeeCode && b.employeeCode) return a.employeeCode.localeCompare(b.employeeCode);
    return a.email.localeCompare(b.email);
  });
}

export async function saveAllowedEmail(params: {
  email: string;
  name?: string;
  employeeCode?: string;
  active?: boolean;
  addedBy: string;
}): Promise<void> {
  const clean = normalizeEmail(params.email);
  if (!isValidEmailAddress(clean)) {
    throw new Error(`Invalid email address: ${params.email}`);
  }
  const { error } = await supabase.from('allowed_emails').upsert(
    {
      email: clean,
      name: clampStr(params.name, 100),
      employee_code: clampStr(params.employeeCode, 24),
      active: params.active ?? true,
      added_by: clampStr(params.addedBy, 128) || 'admin',
    },
    { onConflict: 'email' }
  );
  if (error) handleDbError(error, OperationType.WRITE, `allowed_emails/${clean}`);
}

export async function bulkSaveAllowedEmails(
  rawText: string,
  addedBy: string
): Promise<{ added: number; invalid: string[] }> {
  const tokens = rawText
    .split(/[\s,;]+/)
    .map((t) => normalizeEmail(t))
    .filter(Boolean);
  const unique = Array.from(new Set(tokens));
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const token of unique) {
    if (isValidEmailAddress(token)) valid.push(token);
    else invalid.push(token);
  }
  if (valid.length === 0) return { added: 0, invalid };

  const batch = valid.slice(0, 100);
  const by = clampStr(addedBy, 128) || 'admin';

  // Re-activate existing entries without overwriting their name / employee code.
  const { data: existing, error: readError } = await supabase
    .from('allowed_emails')
    .select('email')
    .in('email', batch);
  if (readError) handleDbError(readError, OperationType.LIST, 'allowed_emails');
  const existingSet = new Set((existing ?? []).map((r) => String(r.email)));

  const toUpdate = batch.filter((e) => existingSet.has(e));
  const toInsert = batch.filter((e) => !existingSet.has(e));

  if (toUpdate.length > 0) {
    const { error } = await supabase
      .from('allowed_emails')
      .update({ active: true, added_by: by })
      .in('email', toUpdate);
    if (error) handleDbError(error, OperationType.UPDATE, 'allowed_emails');
  }
  if (toInsert.length > 0) {
    const { error } = await supabase
      .from('allowed_emails')
      .insert(toInsert.map((email) => ({ email, name: '', employee_code: '', active: true, added_by: by })));
    if (error) handleDbError(error, OperationType.CREATE, 'allowed_emails');
  }
  return { added: batch.length, invalid };
}

export async function deleteAllowedEmail(email: string): Promise<void> {
  const clean = normalizeEmail(email);
  if (clean === normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL)) {
    throw new Error('The owner/admin email cannot be removed from the allowlist.');
  }
  const { error } = await supabase.from('allowed_emails').delete().eq('email', clean);
  if (error) handleDbError(error, OperationType.DELETE, `allowed_emails/${clean}`);
}

export async function syncRosterEmailToAllowlist(params: {
  oldEmail?: string;
  newEmail: string;
  name: string;
  employeeCode: string;
  addedBy: string;
  active: boolean;
}): Promise<void> {
  const prev = normalizeEmail(params.oldEmail);
  const next = normalizeEmail(params.newEmail);

  if (next && isValidEmailAddress(next)) {
    await saveAllowedEmail({
      email: next,
      name: params.name,
      employeeCode: params.employeeCode,
      active: params.active,
      addedBy: params.addedBy,
    });
  }

  if (
    prev &&
    prev !== next &&
    isValidEmailAddress(prev) &&
    prev !== normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL)
  ) {
    try {
      await deleteAllowedEmail(prev);
    } catch {
      // Ignore if previous email was not in allowlist
    }
  }
}
