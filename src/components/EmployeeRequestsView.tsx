import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  LeaveRequest,
  RequestTargetStatus,
  RequestType,
  UserProfile,
} from '../types/portal';
import { getTodayISO } from '../utils/dateUtils';
import { STATUS_META } from '../data/organization';

interface EmployeeRequestsViewProps {
  profile: UserProfile;
  requests: LeaveRequest[];
  prefillDate?: string | null;
  onClearPrefillDate: () => void;
  onSubmitRequest: (payload: {
    type: RequestType;
    startDate: string;
    endDate: string;
    requestedStatus: RequestTargetStatus;
    reason: string;
  }) => Promise<void>;
  onCancelRequest: (requestId: string) => Promise<void>;
}

const REQUEST_TYPES: {
  type: RequestType;
  defaultStatus: RequestTargetStatus;
  hint: string;
}[] = [
  { type: 'Leave', defaultStatus: 'SL', hint: 'Casual or sick leave' },
  { type: 'WFH', defaultStatus: 'WFH', hint: 'Work from home approval' },
  { type: 'On Duty', defaultStatus: 'OD', hint: 'Campus or client visit' },
  { type: 'Correction', defaultStatus: 'P', hint: 'Fix a missed or wrong entry' },
];

export const EmployeeRequestsView: React.FC<EmployeeRequestsViewProps> = ({
  profile,
  requests,
  prefillDate,
  onClearPrefillDate,
  onSubmitRequest,
  onCancelRequest,
}) => {
  const [type, setType] = useState<RequestType>('Leave');
  const [startDate, setStartDate] = useState(getTodayISO());
  const [endDate, setEndDate] = useState(getTodayISO());
  const [requestedStatus, setRequestedStatus] = useState<RequestTargetStatus>('SL');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (prefillDate) {
      setType('Correction');
      setRequestedStatus('P');
      setStartDate(prefillDate);
      setEndDate(prefillDate);
      onClearPrefillDate();
    }
  }, [prefillDate, onClearPrefillDate]);

  const handleSelectType = (nextType: RequestType) => {
    setType(nextType);
    const match = REQUEST_TYPES.find((r) => r.type === nextType);
    if (match) setRequestedStatus(match.defaultStatus);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (reason.trim().length < 3) {
      setError('Please enter a brief reason (at least 3 characters).');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitRequest({
        type,
        startDate,
        endDate: endDate < startDate ? startDate : endDate,
        requestedStatus,
        reason: reason.trim(),
      });
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
          My Leave & Requests
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Submit leave, work-from-home, on-duty, or attendance correction requests for {profile.displayName}.
        </p>
      </div>

      {/* Request Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          New Request
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {REQUEST_TYPES.map((item) => {
            const active = type === item.type;
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => handleSelectType(item.type)}
                className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-[#B8331A] bg-red-50/60 dark:bg-[#B8331A]/15 text-slate-950 dark:text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-semibold">{item.type}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {item.hint}
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              From Date
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }}
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              To Date
            </label>
            <input
              type="date"
              required
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 font-mono text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Requested Attendance Code
            </label>
            <select
              value={requestedStatus}
              onChange={(e) =>
                setRequestedStatus(e.target.value as RequestTargetStatus)
              }
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-[#B8331A] focus:outline-none"
            >
              {(['SL', 'WFH', 'OD', 'P', 'L', 'HD'] as RequestTargetStatus[]).map(
                (code) => (
                  <option key={code} value={code}>
                    {code} — {STATUS_META[code].label}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Reason
          </label>
          <textarea
            rows={2}
            required
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Briefly explain your request (e.g. family event, campus training session, forgot to check out)..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#B8331A] focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="h-10 rounded-lg bg-[#B8331A] hover:bg-[#9A2914] disabled:opacity-60 px-5 text-sm font-semibold text-white transition-colors"
          >
            {submitting ? 'Submitting...' : 'Submit Request'}
          </button>
        </div>
      </form>

      {/* Request History */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Submitted Requests
          </h2>
        </div>

        {requests.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            You have not submitted any leave or correction requests yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {requests.map((req) => (
              <div
                key={req.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {req.type}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {req.startDate === req.endDate
                        ? req.startDate
                        : `${req.startDate} to ${req.endDate}`}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span
                      className={`text-xs font-semibold capitalize ${
                        req.status === 'approved'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : req.status === 'rejected'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {req.reason}
                  </p>
                  {req.adminComment && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Reviewer note: {req.adminComment}
                    </p>
                  )}
                </div>

                {req.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => void onCancelRequest(req.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 shrink-0 self-start"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
