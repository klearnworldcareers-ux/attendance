import React, { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { LeaveRequest } from '../types/portal';
import { STATUS_META } from '../data/organization';

interface AdminApprovalsViewProps {
  requests: LeaveRequest[];
  onReview: (
    request: LeaveRequest,
    decision: 'approved' | 'rejected',
    comment: string
  ) => Promise<void>;
}

export const AdminApprovalsView: React.FC<AdminApprovalsViewProps> = ({
  requests,
  onReview,
}) => {
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(() => {
    return requests.filter((r) => (filter === 'pending' ? r.status === 'pending' : true));
  }, [requests, filter]);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const handleDecision = async (
    req: LeaveRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyId(req.id);
    try {
      await onReview(req, decision, (comments[req.id] || '').trim());
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            Leave & Correction Approvals
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Approving a request automatically updates the employee’s attendance register for the requested dates.
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 self-start">
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === 'pending'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Pending ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            All ({requests.length})
          </button>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200/80 dark:divide-slate-800">
        {visible.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
            {filter === 'pending'
              ? 'No pending requests right now.'
              : 'No requests have been submitted yet.'}
          </div>
        ) : (
          visible.map((req) => (
            <div key={req.id} className="p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {req.employeeName}
                    </span>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {req.employeeCode}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {req.type} ({STATUS_META[req.requestedStatus].label})
                    </span>
                  </div>
                  <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {req.startDate === req.endDate
                      ? req.startDate
                      : `${req.startDate} to ${req.endDate}`}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed pt-1">
                    {req.reason}
                  </p>
                </div>

                <span
                  className={`text-xs font-semibold capitalize shrink-0 ${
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

              {req.status === 'pending' ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2">
                  <input
                    type="text"
                    maxLength={300}
                    value={comments[req.id] || ''}
                    onChange={(e) =>
                      setComments((c) => ({ ...c, [req.id]: e.target.value }))
                    }
                    placeholder="Optional reviewer note..."
                    className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:border-[#B8331A] focus:outline-none"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleDecision(req, 'rejected')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleDecision(req, 'approved')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#15803D] hover:bg-emerald-800 px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  </div>
                </div>
              ) : (
                req.adminComment && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Note: {req.adminComment}
                  </p>
                )
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
};
