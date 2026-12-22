import React, { useMemo, useState } from 'react';
import {
  Check,
  MailPlus,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import { DEFAULT_DEPARTMENTS, WORK_LOCATIONS } from '../data/organization';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import { normalizeEmail } from '../lib/portalService';
import { EmploymentType } from '../types/attendance';
import { AllowedEmail, RosterMember, UserProfile } from '../types/portal';
import { getTodayISO } from '../utils/dateUtils';
import { EmployeeAvatar } from './EmployeeAvatar';

interface RosterFormState {
  isEditing: boolean;
  previousEmail: string;
  employeeCode: string;
  name: string;
  roleTitle: string;
  department: string;
  employmentType: EmploymentType;
  email: string;
  shiftStart: string;
  shiftEnd: string;
  defaultLocation: string;
  joinedOn: string;
  photoPath: string;
  active: boolean;
}

interface AdminUsersViewProps {
  users: UserProfile[];
  roster: RosterMember[];
  allowedEmails: AllowedEmail[];
  linkedRosterIds: Set<string>;
  adminUids: string[];
  isBootstrappedAdmin: boolean;
  currentUid: string;
  onUpdateUser: (
    uid: string,
    updates: Partial<{
      displayName: string;
      employeeCode: string;
      roleTitle: string;
      department: string;
      employmentType: EmploymentType;
      shiftStart: string;
      shiftEnd: string;
      defaultLocation: string;
      phone: string;
      active: boolean;
      joinedOn: string;
    }>
  ) => Promise<void>;
  onToggleAdminGrant: (user: UserProfile, grant: boolean) => Promise<void>;
  onLoadRosterSeed: () => Promise<void>;
  onSaveRosterMember: (
    member: {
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
    },
    previousEmail?: string
  ) => Promise<void>;
  onDeleteRosterMember: (member: RosterMember) => void;
  onSaveAllowedEmail: (entry: {
    email: string;
    name?: string;
    employeeCode?: string;
    active?: boolean;
  }) => Promise<void>;
  onBulkAddAllowedEmails: (rawText: string) => Promise<{
    added: number;
    invalid: string[];
  }>;
  onDeleteAllowedEmail: (email: string) => void;
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  users,
  roster,
  allowedEmails,
  linkedRosterIds,
  adminUids,
  isBootstrappedAdmin,
  currentUid,
  onUpdateUser,
  onToggleAdminGrant,
  onLoadRosterSeed,
  onSaveRosterMember,
  onDeleteRosterMember,
  onSaveAllowedEmail,
  onBulkAddAllowedEmails,
  onDeleteAllowedEmail,
}) => {
  const [tab, setTab] = useState<'allowed' | 'roster' | 'portal'>('allowed');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [rosterModal, setRosterModal] = useState<RosterFormState | null>(null);
  const [rosterError, setRosterError] = useState('');
  const [seeding, setSeeding] = useState(false);

  // Add/bulk allowlist form state
  const [singleEmail, setSingleEmail] = useState('');
  const [singleName, setSingleName] = useState('');
  const [singleCode, setSingleCode] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [allowError, setAllowError] = useState('');
  const [allowSaving, setAllowSaving] = useState(false);

  const [form, setForm] = useState({
    displayName: '',
    employeeCode: '',
    roleTitle: '',
    department: '',
    employmentType: 'Full-Time' as EmploymentType,
    shiftStart: '09:30',
    shiftEnd: '18:30',
    defaultLocation: 'Guntur HQ',
    phone: '',
    joinedOn: '',
  });

  const allowedSet = useMemo(
    () =>
      new Set(
        allowedEmails.filter((a) => a.active).map((a) => normalizeEmail(a.email))
      ),
    [allowedEmails]
  );

  const openEdit = (user: UserProfile) => {
    setEditing(user);
    setForm({
      displayName: user.displayName,
      employeeCode: user.employeeCode,
      roleTitle: user.roleTitle,
      department: user.department,
      employmentType: user.employmentType,
      shiftStart: user.shiftStart,
      shiftEnd: user.shiftEnd,
      defaultLocation: user.defaultLocation,
      phone: user.phone,
      joinedOn: user.joinedOn,
    });
  };

  const openAddRoster = () => {
    setRosterError('');
    const nextNum = roster.length + 1;
    setRosterModal({
      isEditing: false,
      previousEmail: '',
      employeeCode: `KLW-${String(nextNum).padStart(3, '0')}`,
      name: '',
      roleTitle: '',
      department: 'Technical Instruction',
      employmentType: 'Full-Time',
      email: '',
      shiftStart: '09:30',
      shiftEnd: '18:30',
      defaultLocation: 'Guntur HQ',
      joinedOn: getTodayISO(),
      photoPath: '',
      active: true,
    });
  };

  const openEditRoster = (member: RosterMember) => {
    setRosterError('');
    setRosterModal({
      isEditing: true,
      previousEmail: member.email,
      employeeCode: member.employeeCode,
      name: member.name,
      roleTitle: member.roleTitle,
      department: member.department,
      employmentType: member.employmentType,
      email: member.email,
      shiftStart: member.shiftStart,
      shiftEnd: member.shiftEnd,
      defaultLocation: member.defaultLocation,
      joinedOn: member.joinedOn,
      photoPath: member.photoPath || '',
      active: member.active,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await onUpdateUser(editing.uid, form);
    setEditing(null);
  };

  const handleSaveRoster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rosterModal) return;
    if (
      !rosterModal.name.trim() ||
      !rosterModal.roleTitle.trim() ||
      !rosterModal.employeeCode.trim()
    ) {
      setRosterError('Employee code, full name, and role are required.');
      return;
    }
    setRosterError('');
    try {
      await onSaveRosterMember(
        {
          employeeCode: rosterModal.employeeCode.trim(),
          name: rosterModal.name.trim(),
          roleTitle: rosterModal.roleTitle.trim(),
          department: rosterModal.department,
          employmentType: rosterModal.employmentType,
          email: rosterModal.email.trim(),
          defaultLocation: rosterModal.defaultLocation,
          shiftStart: rosterModal.shiftStart,
          shiftEnd: rosterModal.shiftEnd,
          joinedOn: rosterModal.joinedOn || getTodayISO(),
          photoPath: rosterModal.photoPath || undefined,
          active: rosterModal.active,
        },
        rosterModal.previousEmail
      );
      setRosterModal(null);
    } catch (err) {
      setRosterError(err instanceof Error ? err.message : 'Unable to save roster member.');
    }
  };

  const handleAddSingleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setAllowError('');
    if (!singleEmail.trim()) return;
    setAllowSaving(true);
    try {
      await onSaveAllowedEmail({
        email: singleEmail.trim(),
        name: singleName.trim(),
        employeeCode: singleCode.trim(),
        active: true,
      });
      setSingleEmail('');
      setSingleName('');
      setSingleCode('');
    } catch (err) {
      setAllowError(err instanceof Error ? err.message : 'Could not add email.');
    } finally {
      setAllowSaving(false);
    }
  };

  const handleBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAllowError('');
    if (!bulkText.trim()) return;
    setAllowSaving(true);
    try {
      const res = await onBulkAddAllowedEmails(bulkText);
      if (res.invalid.length > 0) {
        setAllowError(`Skipped invalid entries: ${res.invalid.slice(0, 5).join(', ')}`);
      }
      if (res.added > 0) {
        setBulkText('');
      }
    } catch (err) {
      setAllowError(err instanceof Error ? err.message : 'Could not add emails.');
    } finally {
      setAllowSaving(false);
    }
  };

  const filteredAllowed = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allowedEmails.filter((a) => {
      if (!q) return true;
      return (
        a.email.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.employeeCode.toLowerCase().includes(q)
      );
    });
  }, [allowedEmails, search]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.employeeCode.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [users, search]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter((r) => {
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q)
      );
    });
  }, [roster, search]);

  const activeAllowedCount = allowedEmails.filter((a) => a.active).length;

  return (
    <div className="space-y-6 max-w-[1440px]">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            Team &amp; Portal Accounts
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">{activeAllowedCount}</span> allowed{' '}
            {activeAllowedCount === 1 ? 'email' : 'emails'} ·{' '}
            <span className="tabular-nums">{roster.length}</span> roster{' '}
            {roster.length === 1 ? 'member' : 'members'} ·{' '}
            <span className="tabular-nums">{users.length}</span> signed in
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 self-start flex-wrap">
          <button
            type="button"
            onClick={() => setTab('allowed')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'allowed'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Allowed Emails ({activeAllowedCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('roster')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'roster'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Team Roster ({roster.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('portal')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'portal'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Signed-In Accounts ({users.length})
          </button>
        </div>
      </div>

      {/* Add Emails Card (visible on Allowed Emails tab) */}
      {tab === 'allowed' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                Add Authorized Employee Emails
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Only Google accounts listed here can enter the portal and mark attendance. Anyone else is blocked automatically.
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setBulkMode(false)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  !bulkMode
                    ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Single
              </button>
              <button
                type="button"
                onClick={() => setBulkMode(true)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  bulkMode
                    ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Paste Many
              </button>
            </div>
          </div>

          {allowError && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {allowError}
            </div>
          )}

          {!bulkMode ? (
            <form
              onSubmit={(e) => void handleAddSingleEmail(e)}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
            >
              <input
                type="email"
                required
                value={singleEmail}
                onChange={(e) => setSingleEmail(e.target.value)}
                placeholder="employee@gmail.com"
                className="sm:col-span-5 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:border-[#B8331A] focus:outline-none"
              />
              <input
                type="text"
                value={singleName}
                onChange={(e) => setSingleName(e.target.value)}
                placeholder="Name (optional)"
                className="sm:col-span-3 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:border-[#B8331A] focus:outline-none"
              />
              <select
                value={singleCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setSingleCode(code);
                  const match = roster.find((r) => r.employeeCode === code);
                  if (match && !singleName) setSingleName(match.name);
                }}
                className="sm:col-span-2 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
              >
                <option value="">ID (optional)</option>
                {roster.map((r) => (
                  <option key={r.id} value={r.employeeCode}>
                    {r.employeeCode} — {r.name.split(' ')[0]}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={allowSaving}
                className="sm:col-span-2 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#B8331A] hover:bg-[#9A2914] disabled:opacity-60 px-4 text-xs font-semibold text-white whitespace-nowrap"
              >
                <MailPlus className="h-3.5 w-3.5" />
                {allowSaving ? 'Adding...' : 'Allow Email'}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleBulkAdd(e)} className="space-y-2.5">
              <textarea
                rows={3}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'Paste employee emails separated by commas or new lines:\nemp1@gmail.com\nemp2@gmail.com, emp3@klearnworld.in'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-mono text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-950 focus:border-[#B8331A] focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={allowSaving || !bulkText.trim()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#B8331A] hover:bg-[#9A2914] disabled:opacity-60 px-4 text-xs font-semibold text-white"
                >
                  <MailPlus className="h-3.5 w-3.5" />
                  {allowSaving ? 'Adding...' : 'Allow All Emails'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 p-4">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, ID..."
              className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:border-[#B8331A] focus:outline-none"
            />
          </div>

          {tab === 'roster' && (
            <div className="flex items-center gap-2">
              {roster.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={async () => {
                    setSeeding(true);
                    try {
                      await onLoadRosterSeed();
                    } finally {
                      setSeeding(false);
                    }
                  }}
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  {seeding ? 'Loading...' : 'Load K-Learn World Team'}
                </button>
              )}
              <button
                type="button"
                onClick={openAddRoster}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#B8331A] hover:bg-[#9A2914] px-3.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Team Member
              </button>
            </div>
          )}
        </div>

        {tab === 'allowed' ? (
          <div className="overflow-x-auto sheet-scroll">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-4 pr-3 font-medium">Allowed Google Email</th>
                  <th className="py-3 px-3 font-medium">Linked Employee</th>
                  <th className="py-3 px-3 font-medium">Portal Status</th>
                  <th className="py-3 pl-3 pr-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {filteredAllowed.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                      Add your employees’ Google email addresses above. Only listed emails will be allowed to sign in.
                    </td>
                  </tr>
                ) : (
                  filteredAllowed.map((entry) => {
                    const isOwnerRow =
                      normalizeEmail(entry.email) === normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL);
                    const signedInUser = users.find(
                      (u) => normalizeEmail(u.email) === normalizeEmail(entry.email)
                    );
                    return (
                      <tr
                        key={entry.email}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                      >
                        <td className="py-3 pl-4 pr-3 font-mono text-xs text-slate-900 dark:text-white">
                          {entry.email}
                          {isOwnerRow && (
                            <span className="ml-2 font-sans text-slate-500 dark:text-slate-400">
                              · Owner / Admin
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300">
                          {signedInUser ? (
                            <>
                              <span className="font-medium text-slate-900 dark:text-white">
                                {signedInUser.displayName}
                              </span>{' '}
                              <span className="font-mono text-slate-500 dark:text-slate-400">
                                ({signedInUser.employeeCode})
                              </span>
                            </>
                          ) : entry.name || entry.employeeCode ? (
                            <>
                              {entry.name || 'Assigned'}{' '}
                              {entry.employeeCode && (
                                <span className="font-mono text-slate-500 dark:text-slate-400">
                                  ({entry.employeeCode})
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400">Any employee profile</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                          {!entry.active ? (
                            <span className="text-slate-400">Blocked / paused</span>
                          ) : signedInUser ? (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              Joined portal
                            </span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400">
                              Not signed in yet
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                          {isOwnerRow ? (
                            <span className="text-xs text-slate-400">Protected</span>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void onSaveAllowedEmail({
                                    email: entry.email,
                                    name: entry.name,
                                    employeeCode: entry.employeeCode,
                                    active: !entry.active,
                                  })
                                }
                                title={entry.active ? 'Pause access' : 'Re-allow access'}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                              >
                                {entry.active ? (
                                  <UserMinus className="h-3.5 w-3.5" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteAllowedEmail(entry.email)}
                                title="Remove email from allowed list"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : tab === 'portal' ? (
          <div className="overflow-x-auto sheet-scroll">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-4 pr-3 font-medium">Employee</th>
                  <th className="py-3 px-3 font-medium">Role &amp; Dept</th>
                  <th className="py-3 px-3 font-medium">Type</th>
                  <th className="py-3 px-3 font-medium">Shift</th>
                  <th className="py-3 px-3 font-medium">Access</th>
                  <th className="py-3 pl-3 pr-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {filteredUsers.map((u) => {
                  const isOwnerRow =
                    normalizeEmail(u.email) === normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL);
                  const isGrantedAdmin = adminUids.includes(u.uid);
                  const isSelf = u.uid === currentUid;
                  const isEmailAllowed = isOwnerRow || allowedSet.has(normalizeEmail(u.email));
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-3 pl-4 pr-3">
                        <div className="flex items-center gap-3">
                          <EmployeeAvatar
                            name={u.displayName}
                            photoPath={u.photoURL}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-white truncate">
                              {u.displayName}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              <span className="font-mono">{u.employeeCode}</span> · {u.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-800 dark:text-slate-200">{u.roleTitle}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{u.department}</div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300">
                        {u.employmentType}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {u.shiftStart}–{u.shiftEnd}
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        {!isEmailAllowed ? (
                          <span className="font-medium text-red-700 dark:text-red-400">
                            Email removed
                          </span>
                        ) : u.active ? (
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            Active
                          </span>
                        ) : (
                          <span className="text-slate-400">Inactive</span>
                        )}
                        {(isOwnerRow || isGrantedAdmin) && (
                          <span className="ml-2 text-slate-500 dark:text-slate-400">
                            · {isOwnerRow ? 'Owner / Admin' : 'Admin'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            title="Edit employee profile"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {!isOwnerRow && (
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateUser(u.uid, { active: !u.active })
                              }
                              title={u.active ? 'Mark inactive' : 'Activate'}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                            >
                              {u.active ? (
                                <UserMinus className="h-3.5 w-3.5" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                          {isBootstrappedAdmin && !isSelf && (
                            <button
                              type="button"
                              onClick={() =>
                                void onToggleAdminGrant(u, !isGrantedAdmin)
                              }
                              title={isGrantedAdmin ? 'Revoke admin' : 'Grant admin'}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#B8331A] dark:hover:bg-slate-800"
                            >
                              {isGrantedAdmin ? (
                                <ShieldOff className="h-3.5 w-3.5" />
                              ) : (
                                <Shield className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto sheet-scroll">
            <table className="w-full min-w-[840px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-4 pr-3 font-medium">Team Member</th>
                  <th className="py-3 px-3 font-medium">Role &amp; Dept</th>
                  <th className="py-3 px-3 font-medium">Email Allowlist</th>
                  <th className="py-3 px-3 font-medium">Portal Status</th>
                  <th className="py-3 pl-3 pr-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                      Click “Load K-Learn World Team” above to populate all 8 team members, or add members individually.
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((r) => {
                    const joined = linkedRosterIds.has(r.id);
                    const isOwnerRow =
                      normalizeEmail(r.email) === normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL);
                    const isAllowed =
                      Boolean(r.email) && allowedSet.has(normalizeEmail(r.email));
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-3 pl-4 pr-3">
                          <div className="flex items-center gap-3">
                            <EmployeeAvatar name={r.name} photoPath={r.photoPath} size="md" />
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 dark:text-white truncate">
                                {r.name}
                              </div>
                              <div className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                                {r.employeeCode}
                                {r.email ? ` · ${r.email}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-slate-800 dark:text-slate-200">{r.roleTitle}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{r.department}</div>
                        </td>
                        <td className="py-3 px-3 text-xs whitespace-nowrap">
                          {isAllowed ? (
                            <span className="font-medium text-emerald-700 dark:text-emerald-400">
                              Allowed
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditRoster(r)}
                              className="font-medium text-[#B8331A] dark:text-[#E25B40] hover:underline"
                            >
                              Set real email
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                          {!r.active ? (
                            <span className="text-slate-400">Inactive</span>
                          ) : joined ? (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              Joined portal
                            </span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400">
                              Awaiting sign-in
                            </span>
                          )}
                          {isOwnerRow && (
                            <span className="ml-2 font-normal text-slate-500 dark:text-slate-400">
                              · Owner / Admin
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditRoster(r)}
                              title="Edit email & roster member"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void onSaveRosterMember(
                                  {
                                    employeeCode: r.employeeCode,
                                    name: r.name,
                                    roleTitle: r.roleTitle,
                                    department: r.department,
                                    employmentType: r.employmentType,
                                    email: r.email,
                                    defaultLocation: r.defaultLocation,
                                    shiftStart: r.shiftStart,
                                    shiftEnd: r.shiftEnd,
                                    joinedOn: r.joinedOn,
                                    photoPath: r.photoPath || undefined,
                                    active: !r.active,
                                  },
                                  r.email
                                )
                              }
                              title={r.active ? 'Mark inactive' : 'Activate'}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                            >
                              {r.active ? (
                                <UserMinus className="h-3.5 w-3.5" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5" />
                              )}
                            </button>
                            {!isOwnerRow && (
                              <button
                                type="button"
                                onClick={() => onDeleteRosterMember(r)}
                                title="Remove from roster"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Portal User Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Edit {editing.displayName}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Code</label>
                  <input
                    type="text"
                    required
                    value={form.employeeCode}
                    onChange={(e) => setForm((f) => ({ ...f, employeeCode: e.target.value }))}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={form.displayName}
                    onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Role</label>
                  <input
                    type="text"
                    required
                    value={form.roleTitle}
                    onChange={(e) => setForm((f) => ({ ...f, roleTitle: e.target.value }))}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Department</label>
                  <select
                    value={form.department}
                    onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  >
                    {DEFAULT_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Type</label>
                  <select
                    value={form.employmentType}
                    onChange={(e) => setForm((f) => ({ ...f, employmentType: e.target.value as EmploymentType }))}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  >
                    <option value="Full-Time">Full-Time</option>
                    <option value="Intern">Intern</option>
                    <option value="Part-Time">Part-Time</option>
                    <option value="Contract">Contract</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Shift Start</label>
                  <input
                    type="time"
                    value={form.shiftStart}
                    onChange={(e) => setForm((f) => ({ ...f, shiftStart: e.target.value }))}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Shift End</label>
                  <input
                    type="time"
                    value={form.shiftEnd}
                    onChange={(e) => setForm((f) => ({ ...f, shiftEnd: e.target.value }))}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Default Location</label>
                <select
                  value={form.defaultLocation}
                  onChange={(e) => setForm((f) => ({ ...f, defaultLocation: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                >
                  {WORK_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-[#B8331A] px-4 text-xs font-semibold text-white hover:bg-[#9A2914]"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Roster Member Modal */}
      {rosterModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setRosterModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {rosterModal.isEditing ? `Edit ${rosterModal.name}` : 'Add Team Member'}
              </h2>
              <button
                type="button"
                onClick={() => setRosterModal(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saving a Google email here automatically adds it to <strong>Allowed Emails</strong> so only that email can sign in for this employee.
            </p>

            {rosterError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {rosterError}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveRoster(e)} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Employee ID
                  </label>
                  <input
                    type="text"
                    required
                    disabled={rosterModal.isEditing}
                    value={rosterModal.employeeCode}
                    onChange={(e) =>
                      setRosterModal((m) => (m ? { ...m, employeeCode: e.target.value } : null))
                    }
                    placeholder="KLW-009"
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60 px-2.5 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={rosterModal.name}
                    onChange={(e) =>
                      setRosterModal((m) => (m ? { ...m, name: e.target.value } : null))
                    }
                    placeholder="Employee full name"
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Authorized Google Email
                </label>
                <input
                  type="email"
                  value={rosterModal.email}
                  onChange={(e) =>
                    setRosterModal((m) => (m ? { ...m, email: e.target.value } : null))
                  }
                  placeholder="employee@gmail.com"
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Role / Designation
                  </label>
                  <input
                    type="text"
                    required
                    value={rosterModal.roleTitle}
                    onChange={(e) =>
                      setRosterModal((m) => (m ? { ...m, roleTitle: e.target.value } : null))
                    }
                    placeholder="e.g. Technical Trainer"
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Department
                  </label>
                  <select
                    value={rosterModal.department}
                    onChange={(e) =>
                      setRosterModal((m) => (m ? { ...m, department: e.target.value } : null))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  >
                    {DEFAULT_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Type
                  </label>
                  <select
                    value={rosterModal.employmentType}
                    onChange={(e) =>
                      setRosterModal((m) =>
                        m ? { ...m, employmentType: e.target.value as EmploymentType } : null
                      )
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  >
                    <option value="Full-Time">Full-Time</option>
                    <option value="Intern">Intern</option>
                    <option value="Part-Time">Part-Time</option>
                    <option value="Contract">Contract</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Shift Start
                  </label>
                  <input
                    type="time"
                    value={rosterModal.shiftStart}
                    onChange={(e) =>
                      setRosterModal((m) => (m ? { ...m, shiftStart: e.target.value } : null))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Shift End
                  </label>
                  <input
                    type="time"
                    value={rosterModal.shiftEnd}
                    onChange={(e) =>
                      setRosterModal((m) => (m ? { ...m, shiftEnd: e.target.value } : null))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Default Location
                  </label>
                  <select
                    value={rosterModal.defaultLocation}
                    onChange={(e) =>
                      setRosterModal((m) => (m ? { ...m, defaultLocation: e.target.value } : null))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  >
                    {WORK_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc}>{loc}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Joined Date
                  </label>
                  <input
                    type="date"
                    value={rosterModal.joinedOn}
                    onChange={(e) =>
                      setRosterModal((m) => (m ? { ...m, joinedOn: e.target.value } : null))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRosterModal(null)}
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-[#B8331A] px-4 text-xs font-semibold text-white hover:bg-[#9A2914]"
                >
                  {rosterModal.isEditing ? 'Save Changes' : 'Add Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
