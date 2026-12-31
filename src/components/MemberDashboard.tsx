import { useMemo, useState } from 'react';
import {
  Bell,
  Clock,
  History,
  LayoutDashboard,
  Plus,
  Check,
  FileText,
  MessageSquarePlus,
  Send,
  AlertCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ActiveSession,
  ADMIN_REQUEST_CATEGORIES,
  AdminRequest,
  AdminRequestCategory,
  AppNotification,
  ApprovedContribution,
  ContributionRequest,
  Member,
  MIN_MONTHLY_CONTRIBUTION,
  PROJECT_BASELINE_TARGET,
  PROJECT_CLASS,
  PROJECT_MONTHS,
  PROJECT_NAME,
  ProjectSettings,
  computePaymentStatus,
  formatAdminRequestCategory,
  formatDateOnly,
  formatDateTime,
  formatMonthLabel,
  formatRwf,
} from '../types/futurevault';
import { AppShell, NavItem } from './AppShell';
import { ContributionModal } from './ContributionModal';
import { AdminRequestStatusText, PaymentStatusText, RequestStatusText } from './StatusText';

interface MemberDashboardProps {
  session: ActiveSession;
  settings: ProjectSettings | null;
  memberRecord: Member | null;
  requests: ContributionRequest[];
  adminRequests: AdminRequest[];
  approvedContributions: ApprovedContribution[];
  notifications: AppNotification[];
  selectedMonth: string;
  onSelectMonth: (m: string) => void;
  onSubmitContribution: (data: {
    amountRwf: number;
    contributionMonth: string;
    handoverDate: string;
    reference: string;
    description: string;
  }) => Promise<void>;
  onSubmitAdminRequest: (data: {
    category: AdminRequestCategory;
    subject: string;
    message: string;
  }) => Promise<void>;
  onUpdateAvatar: (photoDataUrl: string) => Promise<void>;
  onRemoveAvatar: () => Promise<void>;
  onOpenInstallModal?: () => void;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onSignOut: () => void;
  loading: boolean;
}

export function MemberDashboard({
  session,
  settings,
  memberRecord,
  requests,
  adminRequests,
  approvedContributions,
  notifications,
  selectedMonth,
  onSelectMonth,
  onSubmitContribution,
  onSubmitAdminRequest,
  onUpdateAvatar,
  onRemoveAvatar,
  onOpenInstallModal,
  onMarkNotificationRead,
  onSignOut,
  loading,
}: MemberDashboardProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'history' | 'requests' | 'make_request' | 'notifications'>('overview');
  const [modalOpen, setModalOpen] = useState(false);
  const [requestFilter, setRequestFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [reqCategory, setReqCategory] = useState<AdminRequestCategory>('GENERAL');
  const [reqSubject, setReqSubject] = useState('');
  const [reqMessage, setReqMessage] = useState('');
  const [reqBusy, setReqBusy] = useState(false);
  const [reqNotice, setReqNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const pendingRequests = useMemo(() => requests.filter((r) => r.status === 'PENDING'), [requests]);
  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const personalTotal = useMemo(
    () => approvedContributions.reduce((sum, item) => sum + item.amountRwf, 0),
    [approvedContributions]
  );

  const monthApprovedTotal = useMemo(
    () =>
      approvedContributions
        .filter((c) => c.contributionMonth === selectedMonth)
        .reduce((sum, item) => sum + item.amountRwf, 0),
    [approvedContributions, selectedMonth]
  );

  const monthStatus = computePaymentStatus(monthApprovedTotal);
  const monthProgressPct = Math.min(100, Math.round((monthApprovedTotal / MIN_MONTHLY_CONTRIBUTION) * 100));
  const collectiveBalance = settings?.totalApprovedBalance ?? 0;
  const collectivePct = Math.min(100, Math.round((collectiveBalance / PROJECT_BASELINE_TARGET) * 100));

  const chartData = useMemo(() => {
    const byMonth = new Map<string, number>();
    approvedContributions.forEach((c) => {
      byMonth.set(c.contributionMonth, (byMonth.get(c.contributionMonth) || 0) + c.amountRwf);
    });
    return PROJECT_MONTHS.slice(0, 12).map((m) => ({
      monthKey: m,
      label: formatMonthLabel(m).split(' ')[0],
      approved: byMonth.get(m) || 0,
    }));
  }, [approvedContributions]);

  const filteredRequests = useMemo(() => {
    if (requestFilter === 'ALL') return requests;
    return requests.filter((r) => r.status === requestFilter);
  }, [requests, requestFilter]);

  const openAdminRequestsCount = useMemo(
    () => adminRequests.filter((r) => r.status === 'OPEN' || r.status === 'IN_REVIEW').length,
    [adminRequests]
  );

  const handleSendAdminRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqNotice(null);
    if (reqSubject.trim().length < 2) {
      setReqNotice({ type: 'err', text: 'Please enter a short subject for your request.' });
      return;
    }
    if (reqMessage.trim().length < 5) {
      setReqNotice({ type: 'err', text: 'Please write a brief description of your request.' });
      return;
    }
    setReqBusy(true);
    try {
      await onSubmitAdminRequest({
        category: reqCategory,
        subject: reqSubject.trim(),
        message: reqMessage.trim(),
      });
      setReqSubject('');
      setReqMessage('');
      setReqCategory('GENERAL');
      setReqNotice({
        type: 'ok',
        text: 'Your request has been sent to the administrators. You will see their reply here and in Notifications.',
      });
    } catch (err) {
      setReqNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to send your request.',
      });
    } finally {
      setReqBusy(false);
    }
  };

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'history', label: 'Contribution History', icon: History },
    { id: 'requests', label: 'My Contributions', icon: FileText, badgeCount: pendingRequests.length },
    { id: 'make_request', label: 'Make Request', icon: MessageSquarePlus, badgeCount: openAdminRequestsCount },
    { id: 'notifications', label: 'Notifications', icon: Bell, badgeCount: unreadCount },
  ];

  const pageTitle =
    activeTab === 'overview'
      ? `Welcome, ${session.fullName}`
      : activeTab === 'history'
        ? 'Approved Contribution History'
        : activeTab === 'requests'
          ? 'Contribution Requests'
          : activeTab === 'make_request'
            ? 'Make a Request to Admin'
            : 'Notifications';

  return (
    <AppShell
      session={session}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => {
        setActiveTab(id as typeof activeTab);
        setReqNotice(null);
      }}
      pageTitle={pageTitle}
      pageSubtitle={`Member #${String(session.memberNumber || 0).padStart(2, '0')} · Class ${PROJECT_CLASS} · Minimum monthly contribution: ${formatRwf(MIN_MONTHLY_CONTRIBUTION)}`}
      headerAction={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 h-9 px-3.5 sm:px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">SUBMIT CONTRIBUTION REQUEST</span>
          <span className="sm:hidden">Submit Request</span>
        </button>
      }
      onUpdateAvatar={onUpdateAvatar}
      onRemoveAvatar={onRemoveAvatar}
      onOpenInstallModal={onOpenInstallModal}
      onSignOut={onSignOut}
    >
      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-28 bg-slate-200/70 rounded-xl" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-28 bg-slate-200/70 rounded-xl" />
            ))}
          </div>
          <div className="h-72 bg-slate-200/70 rounded-xl" />
        </div>
      ) : (
        <>
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Prominent Welcome & Primary CTA Banner */}
              <section className="bg-navy-900 text-white rounded-xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                <div className="max-w-2xl">
                  <div className="text-xs font-medium text-gold-400 mb-1.5">
                    Personal Account · Member {session.memberId} · {memberRecord?.accountStatus || 'ACTIVE'}
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                    Your {formatMonthLabel(selectedMonth)} Contribution Standing
                  </h2>
                  <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                    Minimum monthly contribution is <strong className="text-white font-mono">{formatRwf(MIN_MONTHLY_CONTRIBUTION)}</strong>. Multiple partial requests in one month combine automatically once approved by the Project Manager.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                  <select
                    aria-label="Select contribution month"
                    value={selectedMonth}
                    onChange={(e) => onSelectMonth(e.target.value)}
                    className="h-11 px-3 text-sm bg-navy-800 border border-white/20 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {PROJECT_MONTHS.map((m) => (
                      <option key={m} value={m} className="text-slate-900 bg-white">
                        {formatMonthLabel(m)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="inline-flex items-center justify-center gap-2 h-11 px-5 text-xs font-bold tracking-wide text-navy-950 bg-gold-400 hover:bg-gold-500 hover:text-white rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    SUBMIT CONTRIBUTION REQUEST
                  </button>
                </div>
              </section>

              {/* KPI Strip (Single-Elevation Hairline Panels) */}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Total Approved Personal Contributions
                  </div>
                  <div className="font-mono text-2xl font-semibold text-navy-900 tabular-nums mt-2">
                    {formatRwf(personalTotal)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1.5">
                    {approvedContributions.length} approved {approvedContributions.length === 1 ? 'entry' : 'entries'}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      {formatMonthLabel(selectedMonth)} Status
                    </span>
                    <PaymentStatusText status={monthStatus} />
                  </div>
                  <div className="font-mono text-2xl font-semibold text-navy-900 tabular-nums mt-2">
                    {formatRwf(monthApprovedTotal)}
                  </div>
                  <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        monthStatus === 'PAID'
                          ? 'bg-teal-600'
                          : monthStatus === 'PARTIALLY_PAID'
                            ? 'bg-amber-500'
                            : 'bg-slate-300'
                      }`}
                      style={{ width: `${monthProgressPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1.5">
                    {monthApprovedTotal >= MIN_MONTHLY_CONTRIBUTION
                      ? 'Minimum 2,000 RWF reached'
                      : `${formatRwf(MIN_MONTHLY_CONTRIBUTION - monthApprovedTotal)} remaining to reach minimum`}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Pending Requests</div>
                  <div className="font-mono text-2xl font-semibold text-amber-800 tabular-nums mt-2">
                    {pendingRequests.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-1.5">
                    {formatRwf(pendingRequests.reduce((s, r) => s + r.amountRwf, 0))} awaiting approval
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {PROJECT_NAME} Fund Progress
                  </div>
                  <div className="font-mono text-2xl font-semibold text-teal-800 tabular-nums mt-2">
                    {formatRwf(collectiveBalance)}
                  </div>
                  <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-700 rounded-full transition-all"
                      style={{ width: `${collectivePct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1.5">
                    {collectivePct}% of 24-month baseline ({formatRwf(PROJECT_BASELINE_TARGET)})
                  </div>
                </div>
              </section>

              {/* Chart & Recent Requests Split */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-4 mb-5">
                    <div>
                      <h3 className="font-display text-base font-semibold text-navy-900">
                        2027 Monthly Personal Contributions
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Approved contributions only · Dashed line shows 2,000 RWF minimum
                      </p>
                    </div>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: '#64748b', fontSize: 11 }}
                          axisLine={{ stroke: '#e2e8f0' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: '#64748b', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(value: unknown) => [formatRwf(Number(value)), 'Approved']}
                          contentStyle={{
                            backgroundColor: '#0b172a',
                            border: 'none',
                            borderRadius: '8px',
                            color: '#ffffff',
                            fontSize: '12px',
                          }}
                        />
                        <ReferenceLine
                          y={MIN_MONTHLY_CONTRIBUTION}
                          stroke="#b8862d"
                          strokeDasharray="4 4"
                          label={{ value: 'Min 2,000', position: 'insideTopRight', fill: '#9f7122', fontSize: 10 }}
                        />
                        <Bar dataKey="approved" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={32} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h3 className="font-display text-base font-semibold text-navy-900">
                      Recent Activity
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('requests')}
                      className="text-xs font-medium text-teal-700 hover:text-teal-900"
                    >
                      View all
                    </button>
                  </div>
                  {requests.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
                      <Clock className="w-8 h-8 text-slate-300 mb-3" />
                      <p className="text-sm font-medium text-slate-700">No requests submitted yet</p>
                      <p className="text-xs text-slate-500 mt-1 max-w-xs">
                        Click "Submit Contribution Request" to log an off-platform payment handover.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {requests.slice(0, 5).map((r) => (
                        <div key={r.requestId} className="py-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-navy-900">
                              {formatMonthLabel(r.contributionMonth)}
                              <span className="text-slate-400 font-normal"> · {formatDateOnly(r.handoverDate)}</span>
                            </div>
                            <div className="text-xs text-slate-500 truncate mt-0.5">
                              {r.reference || r.description || 'Contribution handover claim'}
                            </div>
                            {r.status === 'REJECTED' && r.rejectionReason && (
                              <div className="text-xs text-red-700 mt-1">
                                Reason: {r.rejectionReason}
                              </div>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-sm font-semibold text-navy-900 tabular-nums">
                              {formatRwf(r.amountRwf)}
                            </div>
                            <div className="mt-0.5">
                              <RequestStatusText status={r.status} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'history' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-navy-900">
                    Approved Personal Contributions
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Immutable ledger records confirmed by the Project Manager. Total: {formatRwf(personalTotal)}
                  </p>
                </div>
              </div>
              {approvedContributions.length === 0 ? (
                <div className="py-16 text-center px-6">
                  <History className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm font-medium text-slate-700">No approved contributions recorded yet</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Approved contributions appear here automatically after Project Manager verification.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                      <tr>
                        <th className="py-3 px-4 whitespace-nowrap">Month</th>
                        <th className="py-3 px-4 whitespace-nowrap">Handover Date</th>
                        <th className="py-3 px-4 whitespace-nowrap">Reference / Note</th>
                        <th className="py-3 px-4 whitespace-nowrap text-right">Amount</th>
                        <th className="py-3 px-4 whitespace-nowrap">Approved By</th>
                        <th className="py-3 px-4 whitespace-nowrap">Approved At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {approvedContributions.map((c) => (
                        <tr key={c.requestId} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-medium text-navy-900 whitespace-nowrap">
                            {formatMonthLabel(c.contributionMonth)}
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap tabular-nums">
                            {formatDateOnly(c.handoverDate)}
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                            {c.reference || c.description || '—'}
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-teal-800 text-right tabular-nums whitespace-nowrap">
                            {formatRwf(c.amountRwf)}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {c.approvedByName}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                            {formatDateTime(c.approvedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'requests' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setRequestFilter(status)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        requestFilter === status
                          ? 'bg-white text-navy-900 shadow-sm'
                          : 'text-slate-600 hover:text-navy-900'
                      }`}
                    >
                      {status === 'ALL' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  SUBMIT CONTRIBUTION REQUEST
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {filteredRequests.length === 0 ? (
                  <div className="py-16 text-center px-6">
                    <FileText className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm font-medium text-slate-700">No requests matching this filter</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                        <tr>
                          <th className="py-3 px-4 whitespace-nowrap">Month</th>
                          <th className="py-3 px-4 whitespace-nowrap">Handover</th>
                          <th className="py-3 px-4 whitespace-nowrap">Reference / Note</th>
                          <th className="py-3 px-4 whitespace-nowrap text-right">Amount</th>
                          <th className="py-3 px-4 whitespace-nowrap">Status</th>
                          <th className="py-3 px-4 whitespace-nowrap">Review Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRequests.map((r) => (
                          <tr key={r.requestId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-medium text-navy-900 whitespace-nowrap">
                              {formatMonthLabel(r.contributionMonth)}
                            </td>
                            <td className="py-3 px-4 text-slate-600 whitespace-nowrap tabular-nums">
                              {formatDateOnly(r.handoverDate)}
                            </td>
                            <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                              {r.reference || r.description || '—'}
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-navy-900 text-right tabular-nums whitespace-nowrap">
                              {formatRwf(r.amountRwf)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <RequestStatusText status={r.status} />
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 max-w-sm">
                              {r.status === 'REJECTED' && r.rejectionReason ? (
                                <span className="text-red-700">{r.rejectionReason}</span>
                              ) : r.status === 'APPROVED' ? (
                                <span className="text-slate-500">
                                  Confirmed by {r.reviewedByName}
                                </span>
                              ) : (
                                <span className="text-slate-400">Awaiting Project Manager review</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === 'make_request' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden h-fit">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-semibold text-navy-900">
                    Send a Request to Admin
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Need help, a record correction, or have a question? Send it directly to the administrators.
                  </p>
                </div>
                <form onSubmit={handleSendAdminRequest} className="p-6 space-y-4">
                  {reqNotice && (
                    <div
                      role="status"
                      className={`flex items-start gap-2 p-3 rounded-lg border text-xs ${
                        reqNotice.type === 'ok'
                          ? 'bg-teal-50 border-teal-200 text-teal-900'
                          : 'bg-red-50 border-red-200 text-red-800'
                      }`}
                    >
                      {reqNotice.type === 'ok' ? (
                        <Check className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      )}
                      <span>{reqNotice.text}</span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="admin-req-cat" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Request Type
                    </label>
                    <select
                      id="admin-req-cat"
                      value={reqCategory}
                      onChange={(e) => setReqCategory(e.target.value as AdminRequestCategory)}
                      className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {ADMIN_REQUEST_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="admin-req-subject" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Subject
                    </label>
                    <input
                      id="admin-req-subject"
                      type="text"
                      required
                      maxLength={120}
                      value={reqSubject}
                      onChange={(e) => setReqSubject(e.target.value)}
                      placeholder="Short summary of your request..."
                      className="w-full h-10 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-req-msg" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Message Details
                    </label>
                    <textarea
                      id="admin-req-msg"
                      rows={5}
                      required
                      maxLength={800}
                      value={reqMessage}
                      onChange={(e) => setReqMessage(e.target.value)}
                      placeholder="Explain clearly what you need assistance with..."
                      className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-none"
                    />
                    <div className="text-[11px] text-slate-400 text-right mt-1 tabular-nums">
                      {reqMessage.length} / 800
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={reqBusy}
                    className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {reqBusy ? 'Sending Request...' : 'Send Request to Admin'}
                  </button>
                </form>
              </section>

              <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-navy-900">
                      My Requests & Admin Replies
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Track status and responses from Class {PROJECT_CLASS} administrators.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {adminRequests.length} total
                  </span>
                </div>

                {adminRequests.length === 0 ? (
                  <div className="py-16 text-center px-6">
                    <MessageSquarePlus className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm font-medium text-slate-700">No requests sent yet</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Use the form on the left to reach out to the administrators anytime.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {adminRequests.map((r) => (
                      <div key={r.requestId} className="p-5 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-navy-900">{r.subject}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {formatAdminRequestCategory(r.category)} · {formatDateTime(r.createdAt)}
                            </div>
                          </div>
                          <AdminRequestStatusText status={r.status} />
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                          {r.message}
                        </p>
                        {r.adminReply && (
                          <div className="mt-2 p-3.5 rounded-lg bg-teal-50/70 border border-teal-200/80 text-xs">
                            <div className="font-semibold text-teal-900">
                              Response from {r.handledByName || 'Administrator'}
                              {r.handledByRole ? ` (${r.handledByRole})` : ''}
                            </div>
                            <p className="text-teal-950 mt-1 leading-relaxed whitespace-pre-wrap">
                              {r.adminReply}
                            </p>
                            {r.handledAt && (
                              <div className="text-[10px] text-teal-700/80 mt-1.5 tabular-nums">
                                {formatDateTime(r.handledAt)}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'notifications' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="font-display text-base font-semibold text-navy-900">
                  Personal Notifications
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Updates on your submitted contribution requests and monthly compliance status.
                </p>
              </div>
              {notifications.length === 0 ? (
                <div className="py-16 text-center px-6">
                  <Bell className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm font-medium text-slate-700">No notifications yet</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {notifications.map((n) => (
                    <div
                      key={n.notificationId}
                      className={`px-6 py-4 flex items-start justify-between gap-4 ${
                        n.read ? 'bg-white' : 'bg-teal-50/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-navy-900">{n.title}</div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                        <div className="text-[11px] text-slate-400 mt-1.5 tabular-nums">
                          {formatDateTime(n.createdAt)}
                        </div>
                      </div>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead(n.notificationId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 border border-teal-200 bg-white rounded-md hover:bg-teal-50 shrink-0 whitespace-nowrap"
                        >
                          <Check className="w-3 h-3" />
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      <ContributionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        defaultMonth={selectedMonth}
        currentMonthApprovedTotal={monthApprovedTotal}
        onSubmit={onSubmitContribution}
      />
    </AppShell>
  );
}
