import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCheck, Download, X } from 'lucide-react';
import {
  AttendanceMap,
  AttendancePolicy,
  AttendanceRecord,
  AttendanceStatus,
  Employee,
  Holiday,
  ThemeMode,
} from './types/attendance';
import {
  AdminView,
  AllowedEmail,
  EmployeeView,
  LeaveRequest,
  PortalAttendanceEntry,
  PortalMode,
  RequestTargetStatus,
  RequestType,
  RosterMember,
  UserProfile,
} from './types/portal';
import { DEFAULT_POLICY, ORGANIZATION, STATUS_META } from './data/organization';
import {
  calculateWorkedMinutes,
  computeEmployeeMonthSummary,
  downloadFile,
  escapeCSV,
  formatHoursDecimal,
  getDefaultActiveDate,
  getHolidayMap,
  getMonthDates,
  getMonthKey,
  getMonthLabel,
  getTodayISO,
  isWeeklyOff,
  parseDateISO,
} from './utils/dateUtils';
import { buildDefaultHolidays, THEME_STORAGE_KEY } from './utils/seedData';
import {
  AuthUser,
  getAuthRedirectUrl,
  isGoogleProviderEnabled,
  supabase,
  toAuthUser,
} from './lib/supabase';
import {
  adminUpdateUserProfile,
  buildUnifiedAdminEmployees,
  bulkSaveAllowedEmails,
  cancelOwnLeaveRequest,
  checkIsAdminUser,
  checkIsEmailAllowed,
  createSelfUserProfile,
  deleteAllowedEmail,
  deleteAttendanceEntry,
  deleteRosterAttendanceEntry,
  deleteRosterMember,
  extractRosterId,
  fetchAdminGrants,
  fetchAllLeaveRequests,
  fetchAllPortalUsers,
  fetchAllUnifiedTeamAttendanceForMonth,
  fetchAllowedEmails,
  fetchHolidays,
  fetchOwnLeaveRequests,
  fetchPolicy,
  fetchRoster,
  fetchUserAttendanceMonth,
  fetchUserProfile,
  getEffectiveApprovalStatus,
  isBootstrappedAdminEmail,
  isRosterEmployeeId,
  normalizeEmail,
  reviewLeaveRequest,
  saveAllowedEmail,
  saveAttendanceEntry,
  saveHolidays,
  savePolicy,
  saveRosterAttendanceEntry,
  saveRosterMember,
  seedKLearnRoster,
  setAdminGrant,
  setUserApprovalStatus,
  submitLeaveRequest,
  syncRosterEmailToAllowlist,
  updateOwnProfile,
} from './lib/portalService';
import { SignInScreen } from './components/SignInScreen';
import { OnboardingView } from './components/OnboardingView';
import { AccessRestrictedScreen } from './components/AccessRestrictedScreen';
import { PortalLayout } from './components/PortalLayout';
import { EmployeeTodayView } from './components/EmployeeTodayView';
import { EmployeeAttendanceView } from './components/EmployeeAttendanceView';
import { EmployeeRequestsView } from './components/EmployeeRequestsView';
import { EmployeeProfileView } from './components/EmployeeProfileView';
import { DailyAttendanceView } from './components/DailyAttendanceView';
import { MonthlyRegisterView } from './components/MonthlyRegisterView';
import { AdminApprovalsView } from './components/AdminApprovalsView';
import { ReportsView } from './components/ReportsView';
import { AdminUsersView } from './components/AdminUsersView';
import { SettingsView } from './components/SettingsView';
import { EmployeeDetailDrawer } from './components/EmployeeDetailDrawer';
import { ConfirmModal } from './components/ConfirmModal';
import { BrandLogo } from './components/EmployeeAvatar';

interface ConfirmState {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'brand';
  onConfirm: () => void;
}

const EMPLOYEE_LABELS: Record<EmployeeView, string> = {
  'my-today': 'My Today',
  'my-attendance': 'My Attendance',
  'my-requests': 'My Requests',
  'my-profile': 'My Profile',
};

const ADMIN_LABELS: Record<AdminView, string> = {
  daily: 'Team Today',
  monthly: 'Monthly Register',
  approvals: 'Approvals',
  reports: 'Reports',
  employees: 'Team & Accounts',
  settings: 'Holidays & Policy',
};

function toAttendanceMap(
  source: Record<string, Record<string, PortalAttendanceEntry>>
): AttendanceMap {
  const out: AttendanceMap = {};
  for (const [dateStr, dayMap] of Object.entries(source)) {
    out[dateStr] = {};
    for (const [uid, entry] of Object.entries(dayMap)) {
      out[dateStr][uid] = {
        status: entry.status,
        checkIn: entry.checkIn,
        checkOut: entry.checkOut,
        location: entry.location,
        note: entry.note,
        updatedAt: String(entry.updatedAt ?? ''),
      };
    }
  }
  return out;
}

export function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const lastAuthUidRef = useRef<string | null | undefined>(undefined);
  const [authError, setAuthError] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (!params.get('error') && !hash.get('error')) return null;
    window.history.replaceState(null, '', '/');
    return 'Google sign-in was cancelled or could not be completed. Please try again.';
  });
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [emailAllowed, setEmailAllowed] = useState(false);
  const [allowedEntry, setAllowedEntry] = useState<AllowedEmail | null>(null);

  const [mode, setMode] = useState<PortalMode>('employee');
  const [employeeView, setEmployeeView] = useState<EmployeeView>('my-today');
  const [adminView, setAdminView] = useState<AdminView>('daily');

  const [policy, setPolicy] = useState<AttendancePolicy>(DEFAULT_POLICY);
  const [holidays, setHolidays] = useState<Holiday[]>(() =>
    buildDefaultHolidays(new Date().getFullYear())
  );

  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());
  const [viewMonth, setViewMonth] = useState<{ year: number; monthIndex: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });

  // Personal portal state
  const [ownMonthEntries, setOwnMonthEntries] = useState<Record<string, PortalAttendanceEntry>>({});
  const [ownRequests, setOwnRequests] = useState<LeaveRequest[]>([]);
  const [prefillCorrectionDate, setPrefillCorrectionDate] = useState<string | null>(null);

  // Admin console state
  const [portalUsers, setPortalUsers] = useState<UserProfile[]>([]);
  const [teamMonthEntries, setTeamMonthEntries] = useState<
    Record<string, Record<string, PortalAttendanceEntry>>
  >({});
  const [allRequests, setAllRequests] = useState<LeaveRequest[]>([]);
  const [roster, setRoster] = useState<RosterMember[]>([]);
  const [allowedEmails, setAllowedEmails] = useState<AllowedEmail[]>([]);
  const [adminUids, setAdminUids] = useState<string[]>([]);

  const [drawerState, setDrawerState] = useState<{
    employeeId: string;
    dateStr: string;
  } | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const rosterAutoSeededRef = useRef(false);
  const allowlistSeededRef = useRef(false);

  const [confirmState, setConfirmState] = useState<ConfirmState>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    tone: 'brand',
    onConfirm: () => {},
  });

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const handleUser = async (user: AuthUser | null) => {
      setAuthError(null);
      setAuthUser(user);
      if (!user) {
        setProfile(null);
        setIsAdmin(false);
        setEmailAllowed(false);
        setAllowedEntry(null);
        setMode('employee');
        setOwnMonthEntries({});
        setOwnRequests([]);
        setPortalUsers([]);
        setTeamMonthEntries({});
        setAllRequests([]);
        setRoster([]);
        setAllowedEmails([]);
        setAdminUids([]);
        rosterAutoSeededRef.current = false;
        allowlistSeededRef.current = false;
        setAuthReady(true);
        return;
      }

      setProfileLoading(true);
      try {
        const [loadedPolicy, loadedHolidays, adminFlag, allowCheck] = await Promise.all([
          fetchPolicy(),
          fetchHolidays(),
          checkIsAdminUser(user.uid, user.email, user.emailVerified),
          checkIsEmailAllowed(user.email, user.emailVerified),
        ]);

        const permitted = adminFlag || allowCheck.allowed;
        setPolicy(loadedPolicy);
        setHolidays(loadedHolidays);
        setIsAdmin(adminFlag);
        setEmailAllowed(permitted);
        setAllowedEntry(allowCheck.entry);
        setSelectedDate(getDefaultActiveDate(loadedPolicy, loadedHolidays));

        if (!permitted) {
          setProfile(null);
          setMode('employee');
          return;
        }

        const userProfile = await fetchUserProfile(user.uid);
        let resolvedProfile = userProfile;
        if (adminFlag && userProfile && userProfile.approvalStatus !== 'approved') {
          try {
            await setUserApprovalStatus({
              uid: user.uid,
              approvalStatus: 'approved',
              adminUid: user.uid,
              reviewNote: '',
            });
            resolvedProfile = {
              ...userProfile,
              approvalStatus: 'approved',
              active: true,
              reviewNote: '',
              reviewedBy: user.uid,
            };
          } catch {
            // Non-blocking backfill
          }
        }
        setProfile(resolvedProfile);
        setMode(adminFlag ? 'admin' : 'employee');
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to load your profile. Please try signing in again.'
        );
      } finally {
        setProfileLoading(false);
        setAuthReady(true);
      }
    };

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      const user = toAuthUser(session?.user);
      const uid = user?.uid ?? null;
      // Token refreshes re-fire this listener; only reload when the signed-in account changes.
      if (uid === lastAuthUidRef.current && event !== 'USER_UPDATED') return;
      lastAuthUidRef.current = uid;
      if (user && window.location.pathname.startsWith('/auth/callback')) {
        window.history.replaceState(null, '', '/');
      }
      // Defer Supabase queries out of the auth callback to avoid client lock deadlocks.
      window.setTimeout(() => void handleUser(user), 0);
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  // Load personal data for active month (only once email is allowlisted or admin)
  const refreshOwnData = useCallback(async () => {
    if (!profile) return;
    if (!isAdmin && (!emailAllowed || getEffectiveApprovalStatus(profile) !== 'approved')) return;
    const [entries, reqs] = await Promise.all([
      fetchUserAttendanceMonth(profile.uid, viewMonth.year, viewMonth.monthIndex),
      fetchOwnLeaveRequests(profile.uid),
    ]);
    setOwnMonthEntries(entries);
    setOwnRequests(reqs);
  }, [profile, isAdmin, emailAllowed, viewMonth.year, viewMonth.monthIndex]);

  useEffect(() => {
    if (!profile) return;
    if (!isAdmin && (!emailAllowed || getEffectiveApprovalStatus(profile) !== 'approved')) return;
    void refreshOwnData();
  }, [profile, isAdmin, emailAllowed, refreshOwnData]);

  // Load admin console data when admin
  const refreshAdminData = useCallback(async () => {
    if (!profile || !isAdmin) return;
    const isOwner = isBootstrappedAdminEmail(authUser?.email, authUser?.emailVerified);
    let [users, reqs, rosterList, grants, allowedList] = await Promise.all([
      fetchAllPortalUsers(),
      fetchAllLeaveRequests(),
      fetchRoster(),
      fetchAdminGrants(),
      fetchAllowedEmails(),
    ]);

    if (isOwner && rosterList.length === 0 && !rosterAutoSeededRef.current) {
      rosterAutoSeededRef.current = true;
      await seedKLearnRoster();
      rosterList = await fetchRoster();
      showToast('Added all 8 K-Learn World team members to the roster.');
    }

    if (isOwner && allowedList.length === 0 && !allowlistSeededRef.current && authUser?.email) {
      allowlistSeededRef.current = true;
      await saveAllowedEmail({
        email: authUser.email,
        name: profile.displayName,
        employeeCode: profile.employeeCode,
        active: true,
        addedBy: profile.uid,
      });
      allowedList = await fetchAllowedEmails();
    }

    setPortalUsers(users);
    setAllRequests(reqs);
    setRoster(rosterList);
    setAllowedEmails(allowedList);
    setAdminUids(grants);
    if (users.length > 0 || rosterList.length > 0) {
      const teamMap = await fetchAllUnifiedTeamAttendanceForMonth(
        users,
        rosterList,
        viewMonth.year,
        viewMonth.monthIndex
      );
      setTeamMonthEntries(teamMap);
    } else {
      setTeamMonthEntries({});
    }
  }, [profile, isAdmin, authUser?.email, authUser?.emailVerified, viewMonth.year, viewMonth.monthIndex, showToast]);

  useEffect(() => {
    if (!profile || !isAdmin) return;
    void refreshAdminData();
  }, [profile, isAdmin, refreshAdminData]);

  const handleSignIn = async (
    action: 'sign-in' | 'sign-up',
    email: string,
    password: string
  ): Promise<string | null> => {
    setAuthError(null);
    if (action === 'sign-up') {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      if (error) {
        if (error.status === 429) {
          setAuthError('Too many attempts. Please wait a few minutes and try again.');
        } else if (error.code === 'weak_password' || /password/i.test(error.message)) {
          setAuthError('Password is too weak. Use at least 8 characters.');
        } else {
          setAuthError('Unable to create the account. Please check the email and try again.');
        }
        return null;
      }
      if (!data.session) {
        return 'Check your inbox to confirm your email, then sign in.';
      }
      return null;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      if (error.code === 'email_not_confirmed') {
        setAuthError('Please confirm your email address before signing in.');
      } else if (error.status === 429) {
        setAuthError('Too many attempts. Please wait a few minutes and try again.');
      } else if (error.status === 400) {
        setAuthError('Invalid email or password.');
      } else {
        setAuthError('Sign-in failed unexpectedly. Please try again.');
      }
    }
    return null;
  };

  const handleGoogleSignIn = async (): Promise<void> => {
    setAuthError(null);
    if (!(await isGoogleProviderEnabled())) {
      setAuthError('Google sign-in is not enabled for this portal yet. Please contact the administrator.');
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getAuthRedirectUrl(),
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      setAuthError(
        /provider is not enabled|unsupported provider/i.test(error.message)
          ? 'Google sign-in is not enabled for this portal yet. Please contact the administrator.'
          : 'Unable to start Google sign-in. Please try again.'
      );
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  const handleOnboardingComplete = async (data: {
    displayName: string;
    employeeCode: string;
    roleTitle: string;
    department: string;
    employmentType: UserProfile['employmentType'];
    defaultLocation: string;
    phone: string;
    joinedOn: string;
  }) => {
    if (!authUser || !authUser.email) return;
    const isOwner = isBootstrappedAdminEmail(authUser.email, authUser.emailVerified);
    const created = await createSelfUserProfile({
      uid: authUser.uid,
      email: authUser.email,
      photoURL: authUser.photoURL || undefined,
      shiftStart: policy.shiftStart,
      shiftEnd: policy.shiftEnd,
      initialApprovalStatus: 'approved',
      ...data,
    });
    setProfile(created);
    if (isOwner) {
      setIsAdmin(true);
      setMode('admin');
      try {
        const existingRoster = await fetchRoster();
        if (existingRoster.length === 0 && !rosterAutoSeededRef.current) {
          rosterAutoSeededRef.current = true;
          await seedKLearnRoster();
        }
      } catch {
        // Admin console refresh will retry if needed
      }
      showToast('Admin portal ready. Add employee emails in Team & Accounts.');
    } else {
      showToast('Welcome to the K-Learn World Attendance Portal.');
    }
  };

  const handleCheckEmailAgain = async () => {
    if (!authUser) return;
    const allowCheck = await checkIsEmailAllowed(authUser.email, authUser.emailVerified);
    setEmailAllowed(allowCheck.allowed);
    setAllowedEntry(allowCheck.entry);
    if (allowCheck.allowed) {
      const fresh = await fetchUserProfile(authUser.uid);
      setProfile(fresh);
      showToast('Your email is authorized. Welcome!');
    } else {
      showToast('This email is still not on the allowed list.');
    }
  };

  // ---------- Employee Self-Service Handlers ----------
  const handleSaveToday = async (payload: {
    status: AttendanceStatus;
    checkIn: string;
    checkOut: string;
    location: string;
    note: string;
  }) => {
    if (!profile) return;
    const todayISO = getTodayISO();
    await saveAttendanceEntry({
      uid: profile.uid,
      date: todayISO,
      status: payload.status,
      checkIn: payload.checkIn,
      checkOut: payload.checkOut,
      location: payload.location,
      note: payload.note,
      source: 'self',
    });
    await refreshOwnData();
    if (isAdmin) await refreshAdminData();
    showToast(`Saved today’s attendance (${STATUS_META[payload.status].label}).`);
  };

  const handleSubmitRequest = async (payload: {
    type: RequestType;
    startDate: string;
    endDate: string;
    requestedStatus: RequestTargetStatus;
    reason: string;
  }) => {
    if (!profile) return;
    await submitLeaveRequest({
      uid: profile.uid,
      employeeName: profile.displayName,
      employeeCode: profile.employeeCode,
      ...payload,
    });
    await refreshOwnData();
    if (isAdmin) await refreshAdminData();
    showToast(`${payload.type} request submitted.`);
  };

  const handleCancelRequest = async (requestId: string) => {
    await cancelOwnLeaveRequest(requestId);
    await refreshOwnData();
    if (isAdmin) await refreshAdminData();
    showToast('Request cancelled.');
  };

  const handleUpdateOwnProfile = async (updates: {
    displayName: string;
    phone: string;
    defaultLocation: string;
  }) => {
    if (!profile) return;
    await updateOwnProfile(profile.uid, updates);
    const updated = await fetchUserProfile(profile.uid);
    if (updated) setProfile(updated);
    if (isAdmin) await refreshAdminData();
    showToast('Profile updated.');
  };

  // ---------- Admin Handlers ----------
  const { employees: adminEmployees, linkedRosterIds } = useMemo(
    () => buildUnifiedAdminEmployees(portalUsers, roster),
    [portalUsers, roster]
  );

  const teamRecordsMap = useMemo(
    () => toAttendanceMap(teamMonthEntries),
    [teamMonthEntries]
  );

  const holidayMap = useMemo(() => getHolidayMap(holidays), [holidays]);

  const upsertAdminAttendance = async (
    dateStr: string,
    employeeId: string,
    record: Omit<AttendanceRecord, 'updatedAt'>
  ) => {
    if (isRosterEmployeeId(employeeId)) {
      await saveRosterAttendanceEntry({
        rosterId: extractRosterId(employeeId),
        date: dateStr,
        status: record.status,
        checkIn: record.checkIn,
        checkOut: record.checkOut,
        location: record.location,
        note: record.note,
      });
    } else {
      await saveAttendanceEntry({
        uid: employeeId,
        date: dateStr,
        status: record.status,
        checkIn: record.checkIn,
        checkOut: record.checkOut,
        location: record.location,
        note: record.note,
        source: 'admin',
      });
    }
  };

  const deleteAdminAttendance = async (dateStr: string, employeeId: string) => {
    if (isRosterEmployeeId(employeeId)) {
      await deleteRosterAttendanceEntry(extractRosterId(employeeId), dateStr);
    } else {
      await deleteAttendanceEntry(employeeId, dateStr);
    }
  };

  const handleAdminUpsertRecord = async (
    dateStr: string,
    employeeId: string,
    record: Omit<AttendanceRecord, 'updatedAt'>
  ) => {
    await upsertAdminAttendance(dateStr, employeeId, record);
    await refreshAdminData();
    if (profile && employeeId === profile.uid) {
      await refreshOwnData();
    }
  };

  const handleAdminClearRecord = async (dateStr: string, employeeId: string) => {
    await deleteAdminAttendance(dateStr, employeeId);
    await refreshAdminData();
    if (profile && employeeId === profile.uid) {
      await refreshOwnData();
    }
  };

  const handleAdminQuickStamp = (
    dateStr: string,
    employee: Employee,
    status: AttendanceStatus | 'CLEAR'
  ) => {
    if (status === 'CLEAR') {
      void handleAdminClearRecord(dateStr, employee.id);
      return;
    }
    const existing = teamRecordsMap[dateStr]?.[employee.id];
    const meta = STATUS_META[status];
    void handleAdminUpsertRecord(dateStr, employee.id, {
      status,
      checkIn: meta.requiresTime
        ? existing?.checkIn || employee.shiftStart || policy.shiftStart
        : '',
      checkOut: meta.requiresTime
        ? existing?.checkOut ||
          (status === 'HD' ? '14:00' : employee.shiftEnd || policy.shiftEnd)
        : '',
      location:
        status === 'WFH'
          ? 'Remote / WFH'
          : existing?.location || employee.defaultLocation,
      note: existing?.note || '',
    });
  };

  const handleMarkAllPresent = async () => {
    const active = adminEmployees.filter((e) => e.active);
    const existingDay = teamRecordsMap[selectedDate] ?? {};
    const unmarked = active.filter((e) => !existingDay[e.id]);
    const targets = unmarked.length > 0 ? unmarked : active;
    if (targets.length === 0) return;

    await Promise.all(
      targets.map((emp) =>
        upsertAdminAttendance(selectedDate, emp.id, {
          status: 'P',
          checkIn: emp.shiftStart || policy.shiftStart,
          checkOut: emp.shiftEnd || policy.shiftEnd,
          location: emp.defaultLocation,
          note: '',
        })
      )
    );
    await refreshAdminData();
    await refreshOwnData();
    showToast(`Marked ${targets.length} ${targets.length === 1 ? 'employee' : 'employees'} present.`);
  };

  const handleRequestClearDay = (dateStr: string) => {
    const dayMap = teamRecordsMap[dateStr];
    if (!dayMap) return;
    const ids = Object.keys(dayMap);
    if (ids.length === 0) return;

    setConfirmState({
      open: true,
      title: `Clear attendance for ${dateStr}?`,
      description: `This removes ${ids.length} recorded attendance entries for this date.`,
      confirmLabel: 'Clear Day',
      tone: 'danger',
      onConfirm: () => {
        setConfirmState((c) => ({ ...c, open: false }));
        void (async () => {
          await Promise.all(ids.map((id) => deleteAdminAttendance(dateStr, id)));
          await refreshAdminData();
          await refreshOwnData();
          showToast(`Cleared entries for ${dateStr}.`);
        })();
      },
    });
  };

  const handleRequestClearMonth = (year: number, monthIndex: number) => {
    const label = getMonthLabel(year, monthIndex);
    const prefix = getMonthKey(year, monthIndex);
    setConfirmState({
      open: true,
      title: `Clear all entries in ${label}?`,
      description: `Every recorded attendance entry in ${label} across the team will be deleted.`,
      confirmLabel: 'Clear Month',
      tone: 'danger',
      onConfirm: () => {
        setConfirmState((c) => ({ ...c, open: false }));
        void (async () => {
          const ops: Promise<void>[] = [];
          for (const [dateStr, dayMap] of Object.entries(teamRecordsMap)) {
            if (!dateStr.startsWith(`${prefix}-`)) continue;
            for (const id of Object.keys(dayMap)) {
              ops.push(deleteAdminAttendance(dateStr, id));
            }
          }
          await Promise.all(ops);
          await refreshAdminData();
          await refreshOwnData();
          showToast(`Cleared attendance entries for ${label}.`);
        })();
      },
    });
  };

  const handleReviewRequest = async (
    request: LeaveRequest,
    decision: 'approved' | 'rejected',
    comment: string
  ) => {
    if (!profile) return;
    await reviewLeaveRequest({
      request,
      decision,
      adminUid: profile.uid,
      adminComment: comment,
    });
    await refreshAdminData();
    if (request.uid === profile.uid) {
      await refreshOwnData();
    }
    showToast(
      decision === 'approved'
        ? `Approved ${request.employeeName}’s ${request.type} request and updated attendance.`
        : `Rejected ${request.employeeName}’s ${request.type} request.`
    );
  };

  const handleUpdateUser = async (
    uid: string,
    updates: Parameters<typeof adminUpdateUserProfile>[1]
  ) => {
    await adminUpdateUserProfile(uid, updates);
    await refreshAdminData();
    if (profile && uid === profile.uid) {
      const fresh = await fetchUserProfile(uid);
      if (fresh) setProfile(fresh);
    }
    showToast('Employee profile updated.');
  };

  const handleToggleAdminGrant = async (user: UserProfile, grant: boolean) => {
    if (!profile) return;
    await setAdminGrant(user, profile.uid, grant);
    await refreshAdminData();
    showToast(grant ? `Granted admin access to ${user.displayName}.` : `Removed admin access from ${user.displayName}.`);
  };

  const handleLoadRosterSeed = async () => {
    await seedKLearnRoster();
    await refreshAdminData();
    showToast('Loaded K-Learn World 8-member roster.');
  };

  const handleSaveRosterMember = async (
    member: Parameters<typeof saveRosterMember>[0],
    previousEmail?: string
  ) => {
    await saveRosterMember(member);
    if (profile && member.email.trim()) {
      await syncRosterEmailToAllowlist({
        oldEmail: previousEmail,
        newEmail: member.email,
        name: member.name,
        employeeCode: member.employeeCode,
        addedBy: profile.uid,
        active: member.active,
      });
    }
    await refreshAdminData();
    showToast(`Saved ${member.name} and synced authorized email.`);
  };

  const handleRequestDeleteRosterMember = (member: RosterMember) => {
    setConfirmState({
      open: true,
      title: `Remove ${member.name} from roster?`,
      description: `This removes ${member.employeeCode} from the pre-added team roster. Any signed-in portal account will remain intact.`,
      confirmLabel: 'Remove',
      tone: 'danger',
      onConfirm: () => {
        setConfirmState((c) => ({ ...c, open: false }));
        void (async () => {
          await deleteRosterMember(member.id);
          await refreshAdminData();
          showToast(`Removed ${member.name} from roster.`);
        })();
      },
    });
  };

  const handleSaveAllowedEmail = async (entry: {
    email: string;
    name?: string;
    employeeCode?: string;
    active?: boolean;
  }) => {
    if (!profile) return;
    await saveAllowedEmail({
      ...entry,
      addedBy: profile.uid,
    });
    // Also deactivate/reactivate matching user profile if already signed in
    const matchingUser = portalUsers.find(
      (u) => normalizeEmail(u.email) === normalizeEmail(entry.email)
    );
    if (matchingUser && entry.active !== undefined && !isBootstrappedAdminEmail(matchingUser.email, true)) {
      await setUserApprovalStatus({
        uid: matchingUser.uid,
        approvalStatus: entry.active ? 'approved' : 'rejected',
        adminUid: profile.uid,
        reviewNote: entry.active ? '' : 'Email paused on allowed list.',
      });
    }
    await refreshAdminData();
    showToast(
      entry.active === false
        ? `Paused access for ${entry.email}.`
        : `Allowed ${entry.email}.`
    );
  };

  const handleBulkAddAllowedEmails = async (rawText: string) => {
    if (!profile) return { added: 0, invalid: [] };
    const result = await bulkSaveAllowedEmails(rawText, profile.uid);
    await refreshAdminData();
    if (result.added > 0) {
      showToast(
        `Added ${result.added} ${result.added === 1 ? 'email' : 'emails'} to the allowed list.`
      );
    }
    return result;
  };

  const handleRequestDeleteAllowedEmail = (email: string) => {
    setConfirmState({
      open: true,
      title: `Remove ${email}?`,
      description: 'This Google email will immediately lose permission to sign in and mark attendance.',
      confirmLabel: 'Remove Email',
      tone: 'danger',
      onConfirm: () => {
        setConfirmState((c) => ({ ...c, open: false }));
        void (async () => {
          await deleteAllowedEmail(email);
          const matchingUser = portalUsers.find(
            (u) => normalizeEmail(u.email) === normalizeEmail(email)
          );
          if (matchingUser && profile && !isBootstrappedAdminEmail(matchingUser.email, true)) {
            await setUserApprovalStatus({
              uid: matchingUser.uid,
              approvalStatus: 'rejected',
              adminUid: profile.uid,
              reviewNote: 'Email removed from allowed list.',
            });
          }
          await refreshAdminData();
          showToast(`Removed ${email} from allowed list.`);
        })();
      },
    });
  };

  const handleUpdatePolicy = (next: AttendancePolicy) => {
    setPolicy(next);
    void savePolicy(next).then(() => showToast('Attendance policy saved.'));
  };

  const handleAddHoliday = (hol: Omit<Holiday, 'id'>) => {
    const updated = [
      ...holidays.filter((h) => h.date !== hol.date),
      { ...hol, id: `hol-${Date.now()}` },
    ];
    setHolidays(updated);
    void saveHolidays(updated).then(() => showToast(`Added holiday: ${hol.name}.`));
  };

  const handleDeleteHoliday = (holidayId: string) => {
    const updated = holidays.filter((h) => h.id !== holidayId);
    setHolidays(updated);
    void saveHolidays(updated);
  };

  const handleExportMonthlySummaryCSV = () => {
    const { year, monthIndex } = viewMonth;
    const dates = getMonthDates(year, monthIndex);
    const active = adminEmployees.filter((e) => e.active);
    const header = [
      'Employee ID', 'Name', 'Role', 'Department', 'Type',
      ...dates.map((d) => d.slice(8, 10)),
      'Present (P)', 'Late (L)', 'WFH', 'On Duty (OD)', 'Half Day (HD)',
      'Leave (SL)', 'Absent (A)', 'Hours Logged', 'Payable Days', 'Attendance %',
    ];
    const rows = active.map((emp) => {
      const sum = computeEmployeeMonthSummary(
        emp, year, monthIndex, teamRecordsMap, policy, holidayMap
      );
      const cells = dates.map((d) => {
        const rec = teamRecordsMap[d]?.[emp.id];
        if (rec) return rec.status;
        if (holidayMap[d]) return 'H';
        if (isWeeklyOff(d, policy)) return 'WO';
        return '';
      });
      return [
        emp.employeeCode, emp.name, emp.roleTitle, emp.department, emp.employmentType,
        ...cells, sum.present, sum.late, sum.wfh, sum.onDuty, sum.halfDay,
        sum.leave, sum.absent, formatHoursDecimal(sum.totalMinutes),
        sum.payableDays.toFixed(1), `${sum.attendanceRate.toFixed(1)}%`,
      ];
    });
    const csv = [[ORGANIZATION.legalName, 'Monthly Attendance Register', getMonthLabel(year, monthIndex)], header, ...rows]
      .map((l) => l.map(escapeCSV).join(','))
      .join('\n');
    downloadFile(csv, `klearn-world-attendance-${getMonthKey(year, monthIndex)}.csv`, 'text/csv;charset=utf-8;');
    showToast('Exported monthly register CSV.');
  };

  const handleExportDailyCSV = () => {
    const active = adminEmployees.filter((e) => e.active);
    const dayMap = teamRecordsMap[selectedDate] ?? {};
    const header = ['Date', 'Employee ID', 'Name', 'Department', 'Role', 'Status', 'Check In', 'Check Out', 'Hours', 'Location', 'Remarks'];
    const rows = active.map((emp) => {
      const rec = dayMap[emp.id];
      return [
        selectedDate, emp.employeeCode, emp.name, emp.department, emp.roleTitle,
        rec ? `${rec.status} (${STATUS_META[rec.status].label})` : 'Unmarked',
        rec?.checkIn || '', rec?.checkOut || '',
        rec ? formatHoursDecimal(calculateWorkedMinutes(rec.checkIn, rec.checkOut)) : '',
        rec?.location || '', rec?.note || '',
      ];
    });
    const csv = [header, ...rows].map((l) => l.map(escapeCSV).join(',')).join('\n');
    downloadFile(csv, `klearn-world-daily-${selectedDate}.csv`, 'text/csv;charset=utf-8;');
    showToast('Exported daily attendance CSV.');
  };

  const handleExportDetailedCSV = () => {
    const dates = getMonthDates(viewMonth.year, viewMonth.monthIndex);
    const header = ['Date', 'Employee ID', 'Name', 'Department', 'Code', 'Status', 'Check In', 'Check Out', 'Hours', 'Location', 'Remarks'];
    const rows: (string | number)[][] = [];
    for (const d of dates) {
      const dayMap = teamRecordsMap[d];
      if (!dayMap) continue;
      for (const emp of adminEmployees) {
        const rec = dayMap[emp.id];
        if (!rec) continue;
        rows.push([
          d, emp.employeeCode, emp.name, emp.department, rec.status, STATUS_META[rec.status].label,
          rec.checkIn, rec.checkOut, formatHoursDecimal(calculateWorkedMinutes(rec.checkIn, rec.checkOut)),
          rec.location, rec.note,
        ]);
      }
    }
    const csv = [header, ...rows].map((l) => l.map(escapeCSV).join(',')).join('\n');
    downloadFile(csv, `klearn-world-daily-log-${getMonthKey(viewMonth.year, viewMonth.monthIndex)}.csv`, 'text/csv;charset=utf-8;');
    showToast('Exported detailed log CSV.');
  };

  const handleExportBackupJSON = () => {
    const payload = { policy, holidays, users: portalUsers, roster, records: teamRecordsMap, requests: allRequests };
    downloadFile(JSON.stringify(payload, null, 2), `klearn-world-portal-backup-${getTodayISO()}.json`, 'application/json');
    showToast('Exported portal JSON backup.');
  };

  // ---------- Gate screens ----------
  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 gap-4">
        <BrandLogo size="md" />
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Loading {ORGANIZATION.shortName} portal...
        </p>
      </div>
    );
  }

  if (!authUser) {
    return (
      <SignInScreen
          onSignIn={handleSignIn}
          onGoogleSignIn={handleGoogleSignIn}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        errorMessage={authError}
      />
    );
  }

  if (!isAdmin && !emailAllowed) {
    return (
      <AccessRestrictedScreen
        email={authUser.email || 'Unknown account'}
        onCheckAgain={handleCheckEmailAgain}
        onSignOut={handleSignOut}
      />
    );
  }

  if (!profile) {
    return (
      <OnboardingView
        authUser={authUser}
        policy={policy}
        allowedEntry={allowedEntry}
        onComplete={handleOnboardingComplete}
        onSignOut={handleSignOut}
      />
    );
  }

  const pendingOwnCount = ownRequests.filter((r) => r.status === 'pending').length;
  const pendingApprovalCount = allRequests.filter((r) => r.status === 'pending').length;
  const pendingUserCount = 0;
  const isBootstrappedOwner = isBootstrappedAdminEmail(
    authUser.email,
    authUser.emailVerified
  );

  const activeAdminCount = adminEmployees.filter((e) => e.active).length;
  const unmarkedTodayCount = adminEmployees.filter(
    (e) => e.active && !teamRecordsMap[selectedDate]?.[e.id]
  ).length;

  const headerActions =
    mode === 'admin' && adminView === 'daily' ? (
      <>
        <button
          type="button"
          onClick={handleExportDailyCSV}
          className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
        <button
          type="button"
          disabled={activeAdminCount === 0}
          onClick={() => void handleMarkAllPresent()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#B8331A] px-3.5 text-xs font-semibold text-white hover:bg-[#9A2914] disabled:opacity-50 whitespace-nowrap"
        >
          <CheckCheck className="h-3.5 w-3.5" />
          {unmarkedTodayCount > 0 && unmarkedTodayCount < activeAdminCount
            ? `Mark ${unmarkedTodayCount} Present`
            : 'Mark All Present'}
        </button>
      </>
    ) : mode === 'admin' && (adminView === 'monthly' || adminView === 'reports') ? (
      <button
        type="button"
        onClick={handleExportMonthlySummaryCSV}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#B8331A] px-3.5 text-xs font-semibold text-white hover:bg-[#9A2914] whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5" />
        Export CSV
      </button>
    ) : null;

  const drawerEmployee = drawerState
    ? adminEmployees.find((e) => e.id === drawerState.employeeId) ?? null
    : null;

  return (
    <>
      <PortalLayout
        profile={profile}
        isAdmin={isAdmin}
        mode={mode}
        onChangeMode={(next) => {
          if (next === 'admin' && !isAdmin) return;
          setMode(next);
        }}
        employeeView={employeeView}
        onSelectEmployeeView={setEmployeeView}
        adminView={adminView}
        onSelectAdminView={setAdminView}
        pendingApprovalCount={pendingApprovalCount}
        pendingUserCount={pendingUserCount}
        breadcrumb={
          mode === 'employee'
            ? EMPLOYEE_LABELS[employeeView]
            : ADMIN_LABELS[adminView]
        }
        headerActions={headerActions}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onSignOut={handleSignOut}
      >
        {mode === 'employee' && employeeView === 'my-today' && (
          <EmployeeTodayView
            profile={profile}
            policy={policy}
            holidays={holidays}
            monthEntries={ownMonthEntries}
            pendingRequestCount={pendingOwnCount}
            onSaveToday={handleSaveToday}
            onOpenRequests={() => setEmployeeView('my-requests')}
            onOpenAttendance={() => setEmployeeView('my-attendance')}
          />
        )}

        {mode === 'employee' && employeeView === 'my-attendance' && (
          <EmployeeAttendanceView
            profile={profile}
            year={viewMonth.year}
            monthIndex={viewMonth.monthIndex}
            onChangeMonth={(year, monthIndex) => setViewMonth({ year, monthIndex })}
            entries={ownMonthEntries}
            policy={policy}
            holidays={holidays}
            onRequestCorrection={(dateStr) => {
              setPrefillCorrectionDate(dateStr);
              setEmployeeView('my-requests');
            }}
          />
        )}

        {mode === 'employee' && employeeView === 'my-requests' && (
          <EmployeeRequestsView
            profile={profile}
            requests={ownRequests}
            prefillDate={prefillCorrectionDate}
            onClearPrefillDate={() => setPrefillCorrectionDate(null)}
            onSubmitRequest={handleSubmitRequest}
            onCancelRequest={handleCancelRequest}
          />
        )}

        {mode === 'employee' && employeeView === 'my-profile' && (
          <EmployeeProfileView
            profile={profile}
            isAdmin={isAdmin}
            onSaveProfile={handleUpdateOwnProfile}
            onSignOut={handleSignOut}
          />
        )}

        {mode === 'admin' && isAdmin && adminView === 'daily' && (
          <DailyAttendanceView
            selectedDate={selectedDate}
            onChangeDate={(d) => {
              setSelectedDate(d);
              const parsed = parseDateISO(d);
              setViewMonth({ year: parsed.getFullYear(), monthIndex: parsed.getMonth() });
            }}
            employees={adminEmployees}
            records={teamRecordsMap}
            policy={policy}
            holidays={holidays}
            onUpsertRecord={(dateStr, empId, rec) => {
              void handleAdminUpsertRecord(dateStr, empId, rec);
            }}
            onClearRecord={(dateStr, empId) => {
              void handleAdminClearRecord(dateStr, empId);
            }}
            onRequestClearDay={handleRequestClearDay}
            onOpenEmployeeDetail={(employeeId, dateStr) =>
              setDrawerState({ employeeId, dateStr })
            }
            onNavigateEmployees={() => setAdminView('employees')}
          />
        )}

        {mode === 'admin' && isAdmin && adminView === 'monthly' && (
          <MonthlyRegisterView
            year={viewMonth.year}
            monthIndex={viewMonth.monthIndex}
            onChangeMonth={(year, monthIndex) => setViewMonth({ year, monthIndex })}
            employees={adminEmployees}
            records={teamRecordsMap}
            policy={policy}
            holidays={holidays}
            onQuickStamp={handleAdminQuickStamp}
            onOpenEmployeeDetail={(employeeId, dateStr) =>
              setDrawerState({ employeeId, dateStr })
            }
            onJumpToDay={(dateStr) => {
              setSelectedDate(dateStr);
              setAdminView('daily');
            }}
            onRequestClearMonth={handleRequestClearMonth}
          />
        )}

        {mode === 'admin' && isAdmin && adminView === 'approvals' && (
          <AdminApprovalsView
            requests={allRequests}
            onReview={handleReviewRequest}
          />
        )}

        {mode === 'admin' && isAdmin && adminView === 'reports' && (
          <ReportsView
            year={viewMonth.year}
            monthIndex={viewMonth.monthIndex}
            onChangeMonth={(year, monthIndex) => setViewMonth({ year, monthIndex })}
            employees={adminEmployees}
            records={teamRecordsMap}
            policy={policy}
            holidays={holidays}
            onExportSummaryCSV={handleExportMonthlySummaryCSV}
            onExportDetailedCSV={handleExportDetailedCSV}
            onOpenEmployeeDetail={(employeeId, dateStr) =>
              setDrawerState({ employeeId, dateStr })
            }
          />
        )}

        {mode === 'admin' && isAdmin && adminView === 'employees' && (
          <AdminUsersView
            users={portalUsers}
            roster={roster}
            allowedEmails={allowedEmails}
            linkedRosterIds={linkedRosterIds}
            adminUids={adminUids}
            isBootstrappedAdmin={isBootstrappedOwner}
            currentUid={profile.uid}
            onUpdateUser={handleUpdateUser}
            onToggleAdminGrant={handleToggleAdminGrant}
            onLoadRosterSeed={handleLoadRosterSeed}
            onSaveRosterMember={handleSaveRosterMember}
            onDeleteRosterMember={handleRequestDeleteRosterMember}
            onSaveAllowedEmail={handleSaveAllowedEmail}
            onBulkAddAllowedEmails={handleBulkAddAllowedEmails}
            onDeleteAllowedEmail={handleRequestDeleteAllowedEmail}
          />
        )}

        {mode === 'admin' && isAdmin && adminView === 'settings' && (
          <SettingsView
            policy={policy}
            holidays={holidays}
            onUpdatePolicy={handleUpdatePolicy}
            onAddHoliday={handleAddHoliday}
            onDeleteHoliday={handleDeleteHoliday}
            onExportBackup={handleExportBackupJSON}
            onRequestResetData={() => {
              const defaults = buildDefaultHolidays(new Date().getFullYear());
              setPolicy(DEFAULT_POLICY);
              setHolidays(defaults);
              void Promise.all([savePolicy(DEFAULT_POLICY), saveHolidays(defaults)]).then(() =>
                showToast('Reset policy and holidays to K-Learn World defaults.')
              );
            }}
          />
        )}
      </PortalLayout>

      {isAdmin && (
        <EmployeeDetailDrawer
          employee={drawerEmployee}
          initialDate={drawerState?.dateStr ?? selectedDate}
          records={teamRecordsMap}
          policy={policy}
          holidays={holidays}
          onClose={() => setDrawerState(null)}
          onSaveRecord={(dateStr, empId, rec) => {
            void handleAdminUpsertRecord(dateStr, empId, rec).then(() =>
              showToast(`Saved entry for ${dateStr}.`)
            );
          }}
          onClearRecord={(dateStr, empId) => {
            void handleAdminClearRecord(dateStr, empId).then(() =>
              showToast(`Cleared entry for ${dateStr}.`)
            );
          }}
        />
      )}

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        tone={confirmState.tone}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((c) => ({ ...c, open: false }))}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-white px-4 py-2.5 text-sm font-medium text-white dark:text-slate-900 shadow-lg no-print"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss message"
            className="text-slate-400 hover:text-white dark:text-slate-500 dark:hover:text-slate-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}

export default App;
