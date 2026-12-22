import React, { useState } from 'react';
import {
  BarChart3,
  CalendarCheck,
  CalendarRange,
  ClipboardCheck,
  Clock,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { ORGANIZATION } from '../data/organization';
import { ThemeMode } from '../types/attendance';
import { AdminView, EmployeeView, PortalMode, UserProfile } from '../types/portal';
import { BrandLogo, EmployeeAvatar } from './EmployeeAvatar';

interface PortalLayoutProps {
  profile: UserProfile;
  isAdmin: boolean;
  mode: PortalMode;
  onChangeMode: (mode: PortalMode) => void;
  employeeView: EmployeeView;
  onSelectEmployeeView: (view: EmployeeView) => void;
  adminView: AdminView;
  onSelectAdminView: (view: AdminView) => void;
  pendingApprovalCount: number;
  pendingUserCount?: number;
  breadcrumb: string;
  headerActions?: React.ReactNode;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSignOut: () => Promise<void>;
  children: React.ReactNode;
}

const EMPLOYEE_NAV: { id: EmployeeView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'my-today', label: 'My Today', icon: Clock },
  { id: 'my-attendance', label: 'My Attendance', icon: CalendarRange },
  { id: 'my-requests', label: 'My Requests', icon: ClipboardCheck },
  { id: 'my-profile', label: 'My Profile', icon: UserCircle2 },
];

const ADMIN_NAV: { id: AdminView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'daily', label: 'Team Today', icon: CalendarCheck },
  { id: 'monthly', label: 'Monthly Register', icon: CalendarRange },
  { id: 'approvals', label: 'Approvals', icon: ClipboardCheck },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'employees', label: 'Team & Accounts', icon: Users },
  { id: 'settings', label: 'Holidays & Policy', icon: Settings },
];

export const PortalLayout: React.FC<PortalLayoutProps> = ({
  profile,
  isAdmin,
  mode,
  onChangeMode,
  employeeView,
  onSelectEmployeeView,
  adminView,
  onSelectAdminView,
  pendingApprovalCount,
  pendingUserCount = 0,
  breadcrumb,
  headerActions,
  theme,
  onToggleTheme,
  onSignOut,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderSidebar = () => (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="flex h-16 items-center justify-between gap-3 px-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            if (mode === 'employee') onSelectEmployeeView('my-today');
            else onSelectAdminView('daily');
            setMobileOpen(false);
          }}
          className="inline-flex items-center gap-3 text-left min-w-0 focus:outline-none"
        >
          <BrandLogo size="sm" />
          <span className="font-display text-base font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap truncate">
            {ORGANIZATION.shortName}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Mode switcher (only for admins) */}
      {isAdmin && (
        <div className="px-3 pt-4 pb-1">
          <div className="grid grid-cols-2 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => {
                onChangeMode('employee');
                setMobileOpen(false);
              }}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'employee'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              My Portal
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeMode('admin');
                setMobileOpen(false);
              }}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'admin'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Admin Console
            </button>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {mode === 'employee'
          ? EMPLOYEE_NAV.map((item) => {
              const Icon = item.icon;
              const active = employeeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectEmployeeView(item.id);
                    setMobileOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[#B8331A] dark:text-[#E25B40]' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })
          : ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = adminView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectAdminView(item.id);
                    setMobileOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#B8331A] dark:text-[#E25B40]' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'approvals' && pendingApprovalCount > 0 && (
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#B8331A] dark:text-[#E25B40]">
                      {pendingApprovalCount}
                    </span>
                  )}
                  {item.id === 'employees' && pendingUserCount > 0 && (
                    <span className="font-mono text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                      {pendingUserCount}
                    </span>
                  )}
                </button>
              );
            })}
      </nav>

      {/* Account footer */}
      <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            onChangeMode('employee');
            onSelectEmployeeView('my-profile');
            setMobileOpen(false);
          }}
          className="w-full flex items-center gap-2.5 text-left rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 p-1 -m-1 transition-colors"
        >
          <EmployeeAvatar
            name={profile.displayName}
            photoPath={profile.photoURL}
            size="sm"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {profile.displayName}
            </div>
            <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {profile.employeeCode} · {isAdmin ? 'Admin' : 'Employee'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle appearance"
            className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-slate-500" />
            )}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen no-print">
        {renderSidebar()}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-slate-950/50 no-print"
          onClick={() => setMobileOpen(false)}
        >
          <aside className="w-64 h-full max-w-[80vw]" onClick={(e) => e.stopPropagation()}>
            {renderSidebar()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {mode === 'admin' ? 'Admin Console' : 'My Portal'}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-slate-900 dark:text-white truncate">
                {breadcrumb}
              </span>
            </div>
          </div>

          {headerActions && (
            <div className="flex items-center gap-2.5 shrink-0">{headerActions}</div>
          )}
        </header>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 print-full">
          {children}
        </main>
      </div>
    </div>
  );
};
