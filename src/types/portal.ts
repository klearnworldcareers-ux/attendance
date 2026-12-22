import { AttendanceStatus, EmploymentType } from './attendance';

export type PortalMode = 'employee' | 'admin';

export type EmployeeView = 'my-today' | 'my-attendance' | 'my-requests' | 'my-profile';

export type AdminView = 'daily' | 'monthly' | 'approvals' | 'reports' | 'employees' | 'settings';

export type RequestType = 'Leave' | 'WFH' | 'On Duty' | 'Correction';

export type RequestTargetStatus = 'SL' | 'WFH' | 'OD' | 'P' | 'L' | 'HD';

export type RequestStatus = 'pending' | 'approved' | 'rejected';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  employeeCode: string;
  roleTitle: string;
  department: string;
  employmentType: EmploymentType;
  shiftStart: string; // HH:mm
  shiftEnd: string; // HH:mm
  defaultLocation: string;
  phone: string;
  active: boolean;
  joinedOn: string; // YYYY-MM-DD
  approvalStatus?: ApprovalStatus;
  reviewNote?: string;
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PortalAttendanceEntry {
  uid: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  checkIn: string; // HH:mm or ''
  checkOut: string; // HH:mm or ''
  location: string;
  note: string;
  source: 'self' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaveRequest {
  id: string;
  uid: string;
  employeeName: string;
  employeeCode: string;
  type: RequestType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  requestedStatus: RequestTargetStatus;
  reason: string;
  status: RequestStatus;
  adminComment: string;
  reviewedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RosterMember {
  id: string;
  employeeCode: string;
  name: string;
  roleTitle: string;
  department: string;
  employmentType: EmploymentType;
  email: string;
  defaultLocation: string;
  shiftStart: string;
  shiftEnd: string;
  joinedOn: string;
  photoPath?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AllowedEmail {
  email: string; // lowercased email matching doc ID
  name: string;
  employeeCode: string;
  active: boolean;
  addedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
