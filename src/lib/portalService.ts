import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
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
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';

// Validation constants synchronized with firebase-blueprint.json & firestore.rules
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CODE_RE = /^[A-Za-z0-9\-_]+$/;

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
    verified &&
      email &&
      email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

export async function checkIsAdminUser(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): Promise<boolean> {
  if (isBootstrappedAdminEmail(email, emailVerified)) return true;
  if (!emailVerified) return false;
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    // Non-admins receive permission-denied on missing doc or are simply not admins
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('permission')
    ) {
      return false;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function getEffectiveApprovalStatus(profile: UserProfile): ApprovalStatus {
  if (
    profile.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  ) {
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
  const path = `users/${params.uid}`;
  const cleanCode = sanitizeCode(params.employeeCode);
  if (!CODE_RE.test(cleanCode)) {
    throw new Error('Employee ID may only contain letters, numbers, dashes, or underscores.');
  }

  const approvalStatus: ApprovalStatus = params.initialApprovalStatus ?? 'approved';

  const payload: Record<string, unknown> = {
    uid: params.uid,
    email: clampStr(params.email, 254),
    displayName: clampStr(params.displayName, 100) || 'Employee',
    employeeCode: cleanCode,
    roleTitle: clampStr(params.roleTitle, 100) || 'Team Member',
    department: clampStr(params.department, 80) || 'Academic Coordination',
    employmentType: params.employmentType,
    shiftStart: safeTime(params.shiftStart, DEFAULT_POLICY.shiftStart),
    shiftEnd: safeTime(params.shiftEnd, DEFAULT_POLICY.shiftEnd),
    defaultLocation: clampStr(params.defaultLocation, 80) || 'Guntur HQ',
    phone: clampStr(params.phone, 24),
    active: true,
    joinedOn: safeDate(params.joinedOn, new Date().toISOString().slice(0, 10)),
    approvalStatus,
    reviewNote: '',
    reviewedBy: approvalStatus === 'approved' ? params.uid : '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.photoURL && /^https?:\/\//i.test(params.photoURL)) {
    payload.photoURL = clampStr(params.photoURL, 500);
  }

  try {
    await setDoc(doc(db, 'users', params.uid), payload);
    const created = await getDoc(doc(db, 'users', params.uid));
    return created.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: {
    displayName: string;
    phone: string;
    defaultLocation: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampStr(updates.displayName, 100) || 'Employee',
      phone: clampStr(updates.phone, 24),
      defaultLocation: clampStr(updates.defaultLocation, 80) || 'Guntur HQ',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
  const path = `users/${uid}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) {
    clean.displayName = clampStr(updates.displayName, 100) || 'Employee';
  }
  if (updates.employeeCode !== undefined) {
    clean.employeeCode = sanitizeCode(updates.employeeCode);
  }
  if (updates.roleTitle !== undefined) {
    clean.roleTitle = clampStr(updates.roleTitle, 100) || 'Team Member';
  }
  if (updates.department !== undefined) {
    clean.department = clampStr(updates.department, 80) || 'Academic Coordination';
  }
  if (updates.employmentType !== undefined) {
    clean.employmentType = updates.employmentType;
  }
  if (updates.shiftStart !== undefined) {
    clean.shiftStart = safeTime(updates.shiftStart, DEFAULT_POLICY.shiftStart);
  }
  if (updates.shiftEnd !== undefined) {
    clean.shiftEnd = safeTime(updates.shiftEnd, DEFAULT_POLICY.shiftEnd);
  }
  if (updates.defaultLocation !== undefined) {
    clean.defaultLocation = clampStr(updates.defaultLocation, 80) || 'Guntur HQ';
  }
  if (updates.phone !== undefined) {
    clean.phone = clampStr(updates.phone, 24);
  }
  if (updates.active !== undefined) {
    clean.active = Boolean(updates.active);
  }
  if (updates.joinedOn !== undefined) {
    clean.joinedOn = safeDate(updates.joinedOn, new Date().toISOString().slice(0, 10));
  }

  try {
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setUserApprovalStatus(params: {
  uid: string;
  approvalStatus: ApprovalStatus;
  adminUid: string;
  reviewNote?: string;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    await updateDoc(doc(db, 'users', params.uid), {
      approvalStatus: params.approvalStatus,
      active: params.approvalStatus === 'approved',
      reviewNote: clampStr(params.reviewNote, 300),
      reviewedBy: clampStr(params.adminUid, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllPortalUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserAttendanceMonth(
  uid: string,
  year: number,
  monthIndex: number
): Promise<Record<string, PortalAttendanceEntry>> {
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const start = `${monthPrefix}-01`;
  const end = `${monthPrefix}-31`;
  const path = `users/${uid}/attendance`;
  try {
    const q = query(
      collection(db, 'users', uid, 'attendance'),
      where('date', '>=', start),
      where('date', '<=', end),
      limit(35)
    );
    const snap = await getDocs(q);
    const result: Record<string, PortalAttendanceEntry> = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data() as PortalAttendanceEntry;
      result[data.date] = data;
    });
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAttendanceEntry(
  uid: string,
  dateStr: string
): Promise<PortalAttendanceEntry | null> {
  const path = `users/${uid}/attendance/${dateStr}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'attendance', dateStr));
    return snap.exists() ? (snap.data() as PortalAttendanceEntry) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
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
  const dateStr = safeDate(params.date, new Date().toISOString().slice(0, 10));
  const path = `users/${params.uid}/attendance/${dateStr}`;
  const ref = doc(db, 'users', params.uid, 'attendance', dateStr);

  const common = {
    status: params.status,
    checkIn: safeTime(params.checkIn, ''),
    checkOut: safeTime(params.checkOut, ''),
    location: clampStr(params.location, 80),
    note: clampStr(params.note, 300),
    source: params.source,
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, {
        uid: params.uid,
        date: dateStr,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      path
    );
  }
}

export async function deleteAttendanceEntry(
  uid: string,
  dateStr: string
): Promise<void> {
  const path = `users/${uid}/attendance/${dateStr}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'attendance', dateStr));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllTeamAttendanceForMonth(
  users: UserProfile[],
  year: number,
  monthIndex: number
): Promise<Record<string, Record<string, PortalAttendanceEntry>>> {
  // Returns records[dateStr][uid] = entry
  const map: Record<string, Record<string, PortalAttendanceEntry>> = {};
  const results = await Promise.all(
    users.map(async (u) => ({
      uid: u.uid,
      entries: await fetchUserAttendanceMonth(u.uid, year, monthIndex),
    }))
  );
  for (const res of results) {
    for (const [dateStr, entry] of Object.entries(res.entries)) {
      if (!map[dateStr]) map[dateStr] = {};
      map[dateStr][res.uid] = entry;
    }
  }
  return map;
}

// ---------- Leave & Correction Requests ----------
export async function fetchOwnLeaveRequests(uid: string): Promise<LeaveRequest[]> {
  const path = 'leaveRequests';
  try {
    const q = query(
      collection(db, 'leaveRequests'),
      where('uid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRequest, 'id'>) }))
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllLeaveRequests(): Promise<LeaveRequest[]> {
  const path = 'leaveRequests';
  try {
    const q = query(collection(db, 'leaveRequests'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRequest, 'id'>) }))
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return b.startDate.localeCompare(a.startDate);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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
  const path = 'leaveRequests';
  const start = safeDate(params.startDate, new Date().toISOString().slice(0, 10));
  const rawEnd = safeDate(params.endDate, start);
  const end = rawEnd < start ? start : rawEnd;
  const reason = clampStr(params.reason, 500);
  if (reason.length < 3) {
    throw new Error('Please provide a brief reason (at least 3 characters).');
  }

  try {
    const ref = await addDoc(collection(db, 'leaveRequests'), {
      uid: params.uid,
      employeeName: clampStr(params.employeeName, 100) || 'Employee',
      employeeCode: clampStr(params.employeeCode, 24),
      type: params.type,
      startDate: start,
      endDate: end,
      requestedStatus: params.requestedStatus,
      reason,
      status: 'pending',
      adminComment: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelOwnLeaveRequest(requestId: string): Promise<void> {
  const path = `leaveRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'leaveRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reviewLeaveRequest(params: {
  request: LeaveRequest;
  decision: Extract<RequestStatus, 'approved' | 'rejected'>;
  adminUid: string;
  adminComment: string;
}): Promise<void> {
  const path = `leaveRequests/${params.request.id}`;
  const reqRef = doc(db, 'leaveRequests', params.request.id);
  const comment = clampStr(params.adminComment, 300);

  try {
    const batch = writeBatch(db);
    batch.update(reqRef, {
      status: params.decision,
      adminComment: comment,
      reviewedBy: params.adminUid,
      updatedAt: serverTimestamp(),
    });

    if (params.decision === 'approved') {
      // Automatically reflect approved Leave / WFH / OD / Correction in employee attendance (max 14 days per approval)
      let cursor = params.request.startDate;
      for (let i = 0; i < 14; i++) {
        if (cursor > params.request.endDate) break;
        const attRef = doc(db, 'users', params.request.uid, 'attendance', cursor);
        const existingSnap = await getDoc(attRef);
        const requiresTime =
          params.request.requestedStatus !== 'SL';
        const data = {
          status: params.request.requestedStatus,
          checkIn: requiresTime ? '09:30' : '',
          checkOut:
            params.request.requestedStatus === 'HD'
              ? '14:00'
              : requiresTime
                ? '18:30'
                : '',
          location:
            params.request.requestedStatus === 'WFH'
              ? 'Remote / WFH'
              : params.request.requestedStatus === 'OD'
                ? 'Partner Campus'
                : 'Guntur HQ',
          note: `${params.request.type} approved: ${clampStr(params.request.reason, 220)}`,
          source: 'admin' as const,
          updatedAt: serverTimestamp(),
        };
        if (existingSnap.exists()) {
          batch.update(attRef, data);
        } else {
          batch.set(attRef, {
            uid: params.request.uid,
            date: cursor,
            ...data,
            createdAt: serverTimestamp(),
          });
        }
        cursor = addDaysISO(cursor, 1);
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Policy & Holidays ----------
export async function fetchPolicy(): Promise<AttendancePolicy> {
  const path = 'settings/policy';
  try {
    const snap = await getDoc(doc(db, 'settings', 'policy'));
    if (!snap.exists()) return DEFAULT_POLICY;
    const data = snap.data() as Partial<AttendancePolicy>;
    return {
      shiftStart: safeTime(data.shiftStart, DEFAULT_POLICY.shiftStart),
      shiftEnd: safeTime(data.shiftEnd, DEFAULT_POLICY.shiftEnd),
      lateGraceMinutes:
        typeof data.lateGraceMinutes === 'number'
          ? data.lateGraceMinutes
          : DEFAULT_POLICY.lateGraceMinutes,
      halfDayHours:
        typeof data.halfDayHours === 'number'
          ? data.halfDayHours
          : DEFAULT_POLICY.halfDayHours,
      standardDayHours:
        typeof data.standardDayHours === 'number'
          ? data.standardDayHours
          : DEFAULT_POLICY.standardDayHours,
      weeklyOffDays: Array.isArray(data.weeklyOffDays)
        ? data.weeklyOffDays
        : [...DEFAULT_POLICY.weeklyOffDays],
    };
  } catch {
    return DEFAULT_POLICY;
  }
}

export async function savePolicy(policy: AttendancePolicy): Promise<void> {
  const path = 'settings/policy';
  try {
    await setDoc(doc(db, 'settings', 'policy'), {
      shiftStart: safeTime(policy.shiftStart, DEFAULT_POLICY.shiftStart),
      shiftEnd: safeTime(policy.shiftEnd, DEFAULT_POLICY.shiftEnd),
      lateGraceMinutes: Math.max(0, Math.min(180, Math.round(policy.lateGraceMinutes))),
      halfDayHours: Math.max(1, Math.min(12, policy.halfDayHours)),
      standardDayHours: Math.max(1, Math.min(16, policy.standardDayHours)),
      weeklyOffDays: policy.weeklyOffDays
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        .slice(0, 7),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchHolidays(): Promise<Holiday[]> {
  const path = 'settings/holidays';
  try {
    const snap = await getDoc(doc(db, 'settings', 'holidays'));
    if (!snap.exists()) {
      return buildDefaultHolidays(new Date().getFullYear());
    }
    const items = snap.data()?.items;
    return Array.isArray(items)
      ? (items as Holiday[])
      : buildDefaultHolidays(new Date().getFullYear());
  } catch {
    return buildDefaultHolidays(new Date().getFullYear());
  }
}

export async function saveHolidays(items: Holiday[]): Promise<void> {
  const path = 'settings/holidays';
  const cleanItems = items.slice(0, 50).map((h) => ({
    id: clampStr(h.id, 64),
    date: safeDate(h.date, new Date().toISOString().slice(0, 10)),
    name: clampStr(h.name, 100),
    category: h.category,
  }));
  try {
    await setDoc(doc(db, 'settings', 'holidays'), {
      items: cleanItems,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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
): {
  employees: Employee[];
  linkedRosterIds: Set<string>;
} {
  // Only verified/approved portal users join the active attendance register
  const approvedUsers = users.filter(
    (u) => getEffectiveApprovalStatus(u) === 'approved'
  );
  const userEmployees = approvedUsers.map(profileToEmployee);
  const matchedCodes = new Set(approvedUsers.map((u) => u.employeeCode.toLowerCase()));
  const matchedEmails = new Set(approvedUsers.map((u) => u.email.toLowerCase()));
  const linkedRosterIds = new Set<string>();

  const pendingRosterEmployees: Employee[] = [];
  for (const r of roster) {
    const isMatched =
      matchedCodes.has(r.employeeCode.toLowerCase()) ||
      (r.email && matchedEmails.has(r.email.toLowerCase()));
    if (isMatched) {
      linkedRosterIds.add(r.id);
    } else {
      pendingRosterEmployees.push(rosterToEmployee(r));
    }
  }

  const employees = [...userEmployees, ...pendingRosterEmployees].sort((a, b) =>
    a.employeeCode.localeCompare(b.employeeCode)
  );
  return { employees, linkedRosterIds };
}

export async function fetchRoster(): Promise<RosterMember[]> {
  const path = 'roster';
  try {
    const snap = await getDocs(query(collection(db, 'roster'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<RosterMember, 'id'>) }))
      .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedKLearnRoster(): Promise<void> {
  const path = 'roster';
  try {
    const batch = writeBatch(db);
    for (const emp of INITIAL_EMPLOYEES) {
      const ref = doc(db, 'roster', emp.employeeCode);
      const data: Record<string, unknown> = {
        employeeCode: emp.employeeCode,
        name: emp.name,
        roleTitle: emp.roleTitle,
        department: emp.department,
        employmentType: emp.employmentType,
        email: emp.email,
        defaultLocation: emp.defaultLocation,
        shiftStart: emp.shiftStart,
        shiftEnd: emp.shiftEnd,
        joinedOn: emp.joinedOn,
        active: emp.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (emp.photoPath) {
        data.photoPath = emp.photoPath;
      }
      batch.set(ref, data);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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
  const path = `roster/${cleanCode}`;
  const ref = doc(db, 'roster', cleanCode);
  const common: Record<string, unknown> = {
    employeeCode: cleanCode,
    name: clampStr(params.name, 100) || 'Team Member',
    roleTitle: clampStr(params.roleTitle, 100) || 'Team Member',
    department: clampStr(params.department, 80) || 'Academic Coordination',
    employmentType: params.employmentType,
    email: clampStr(params.email, 254),
    defaultLocation: clampStr(params.defaultLocation, 80) || 'Guntur HQ',
    shiftStart: safeTime(params.shiftStart, DEFAULT_POLICY.shiftStart),
    shiftEnd: safeTime(params.shiftEnd, DEFAULT_POLICY.shiftEnd),
    joinedOn: safeDate(params.joinedOn, new Date().toISOString().slice(0, 10)),
    active: Boolean(params.active),
    updatedAt: serverTimestamp(),
  };
  if (params.photoPath) {
    common.photoPath = clampStr(params.photoPath, 300);
  }
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, { ...common, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRosterMember(rosterId: string): Promise<void> {
  const path = `roster/${rosterId}`;
  try {
    await deleteDoc(doc(db, 'roster', rosterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchRosterAttendanceMonth(
  rosterId: string,
  year: number,
  monthIndex: number
): Promise<Record<string, PortalAttendanceEntry>> {
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const start = `${monthPrefix}-01`;
  const end = `${monthPrefix}-31`;
  const path = `roster/${rosterId}/attendance`;
  try {
    const q = query(
      collection(db, 'roster', rosterId, 'attendance'),
      where('date', '>=', start),
      where('date', '<=', end),
      limit(35)
    );
    const snap = await getDocs(q);
    const result: Record<string, PortalAttendanceEntry> = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data() as PortalAttendanceEntry;
      result[data.date] = data;
    });
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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
  const dateStr = safeDate(params.date, new Date().toISOString().slice(0, 10));
  const path = `roster/${params.rosterId}/attendance/${dateStr}`;
  const ref = doc(db, 'roster', params.rosterId, 'attendance', dateStr);

  const common = {
    status: params.status,
    checkIn: safeTime(params.checkIn, ''),
    checkOut: safeTime(params.checkOut, ''),
    location: clampStr(params.location, 80),
    note: clampStr(params.note, 300),
    source: 'admin' as const,
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, {
        uid: params.rosterId,
        date: dateStr,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRosterAttendanceEntry(
  rosterId: string,
  dateStr: string
): Promise<void> {
  const path = `roster/${rosterId}/attendance/${dateStr}`;
  try {
    await deleteDoc(doc(db, 'roster', rosterId, 'attendance', dateStr));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllUnifiedTeamAttendanceForMonth(
  users: UserProfile[],
  roster: RosterMember[],
  year: number,
  monthIndex: number
): Promise<Record<string, Record<string, PortalAttendanceEntry>>> {
  const map: Record<string, Record<string, PortalAttendanceEntry>> = {};
  const { linkedRosterIds } = buildUnifiedAdminEmployees(users, roster);
  const approvedUsers = users.filter(
    (u) => getEffectiveApprovalStatus(u) === 'approved'
  );

  const userPromises = approvedUsers.map(async (u) => ({
    key: u.uid,
    entries: await fetchUserAttendanceMonth(u.uid, year, monthIndex),
  }));

  const unlinkedRoster = roster.filter((r) => !linkedRosterIds.has(r.id));
  const rosterPromises = unlinkedRoster.map(async (r) => ({
    key: `${ROSTER_ID_PREFIX}${r.id}`,
    entries: await fetchRosterAttendanceMonth(r.id, year, monthIndex),
  }));

  const results = await Promise.all([...userPromises, ...rosterPromises]);
  for (const res of results) {
    for (const [dateStr, entry] of Object.entries(res.entries)) {
      if (!map[dateStr]) map[dateStr] = {};
      map[dateStr][res.key] = entry;
    }
  }
  return map;
}

export async function fetchAdminGrants(): Promise<string[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => d.id);
  } catch {
    return [];
  }
}

export async function setAdminGrant(
  targetUser: UserProfile,
  grantedByUid: string,
  grant: boolean
): Promise<void> {
  const path = `admins/${targetUser.uid}`;
  try {
    if (grant) {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: clampStr(targetUser.email, 254),
        grantedBy: grantedByUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'admins', targetUser.uid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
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
  if (!emailVerified || !clean) {
    return { allowed: false, entry: null };
  }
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
  const path = `allowedEmails/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'allowedEmails', clean));
    if (!snap.exists()) {
      return { allowed: false, entry: null };
    }
    const data = snap.data() as AllowedEmail;
    return { allowed: Boolean(data.active), entry: data };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('permission')
    ) {
      return { allowed: false, entry: null };
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAllowedEmails(): Promise<AllowedEmail[]> {
  const path = 'allowedEmails';
  try {
    const snap = await getDocs(query(collection(db, 'allowedEmails'), limit(200)));
    return snap.docs
      .map((d) => d.data() as AllowedEmail)
      .sort((a, b) => {
        if (a.employeeCode && b.employeeCode) {
          return a.employeeCode.localeCompare(b.employeeCode);
        }
        return a.email.localeCompare(b.email);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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
  const path = `allowedEmails/${clean}`;
  const ref = doc(db, 'allowedEmails', clean);
  const common = {
    email: clean,
    name: clampStr(params.name, 100),
    employeeCode: clampStr(params.employeeCode, 24),
    active: params.active ?? true,
    addedBy: clampStr(params.addedBy, 128) || 'admin',
    updatedAt: serverTimestamp(),
  };
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: common.name,
        employeeCode: common.employeeCode,
        active: common.active,
        addedBy: common.addedBy,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, { ...common, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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

  if (valid.length === 0) {
    return { added: 0, invalid };
  }

  const batch = writeBatch(db);
  for (const email of valid.slice(0, 100)) {
    const ref = doc(db, 'allowedEmails', email);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      batch.update(ref, {
        active: true,
        addedBy: clampStr(addedBy, 128) || 'admin',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        email,
        name: '',
        employeeCode: '',
        active: true,
        addedBy: clampStr(addedBy, 128) || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    return { added: Math.min(valid.length, 100), invalid };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'allowedEmails');
  }
}

export async function deleteAllowedEmail(email: string): Promise<void> {
  const clean = normalizeEmail(email);
  if (clean === normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL)) {
    throw new Error('The owner/admin email cannot be removed from the allowlist.');
  }
  const path = `allowedEmails/${clean}`;
  try {
    await deleteDoc(doc(db, 'allowedEmails', clean));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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

