import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  FileBarChart2,
  History,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Search,
  Settings2,
  ShieldCheck,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ADMIN_SLOTS,
  ActiveSession,
  Administrator,
  AdminRequest,
  AdminRequestStatus,
  AdminRole,
  AdminSlotId,
  ApprovedContribution,
  AuditLog,
  ContributionRequest,
  MAX_MEMBERS,
  Member,
  MIN_MONTHLY_CONTRIBUTION,
  MonthlyMemberStatus,
  PROJECT_BASELINE_TARGET,
  PROJECT_CLASS,
  PROJECT_MONTHS,
  PROJECT_NAME,
  ProjectSettings,
  SignupRequest,
  formatAdminRequestCategory,
  formatContact,
  formatDateOnly,
  formatDateTime,
  formatMonthLabel,
  formatRwf,
} from '../types/futurevault';
import { AppShell, NavItem } from './AppShell';
import { UserAvatar } from './UserAvatar';
import { AccountStatusText, AdminRequestStatusText, PaymentStatusText, RequestStatusText } from './StatusText';
import { AdminReportsPanel } from './admin/AdminReportsPanel';
import { AdminSetupPanel } from './admin/AdminSetupPanel';
import {
  getOfficialAdminByMemberId,
  getOfficialAdminBySlot,
} from '../data/officialAdmins';

interface AdminDashboardProps {
  session: ActiveSession;
  settings: ProjectSettings | null;
  administrators: Administrator[];
  members: Member[];
  userAvatars: Record<string, string>;
  signupRequests: SignupRequest[];
  requests: ContributionRequest[];
  adminRequests: AdminRequest[];
  approvedContributions: ApprovedContribution[];
  monthStatuses: MonthlyMemberStatus[];
  auditLogs: AuditLog[];
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  onApproveRequest: (requestId: string) => Promise<void>;
  onRejectRequest: (requestId: string, reason: string) => Promise<void>;
  onRespondAdminRequest: (requestId: string, status: AdminRequestStatus, reply: string) => Promise<void>;
  onApproveSignup: (applicantUid: string) => Promise<{ memberId: string; memberNumber: number; closedRegistration: boolean }>;
  onRejectSignup: (applicantUid: string, reason: string) => Promise<void>;
  onSaveAdminSlot: (slotId: AdminSlotId, role: AdminRole, fullName: string, email: string, phone?: string) => Promise<void>;
  onAppointMemberAsAdmin: (member: Member, slotId: AdminSlotId, role: AdminRole) => Promise<void>;
  onRegisterMember: (data: {
    memberNumber: number;
    fullName: string;
    email: string;
    phone?: string;
  }) => Promise<void>;
  onBulkImportMembers: (
    rows: { memberNumber: number; fullName: string; email: string; phone?: string }[]
  ) => Promise<number>;
  onUpdateAvatar: (photoDataUrl: string) => Promise<void>;
  onRemoveAvatar: () => Promise<void>;
  onOpenInstallModal?: () => void;
  onSignOut: () => void;
  loading: boolean;
}

type AdminTab = 'overview' | 'signups' | 'requests' | 'member_requests' | 'members' | 'reports' | 'audit' | 'setup';

export function AdminDashboard({
  session,
  settings,
  administrators,
  members,
  userAvatars,
  signupRequests,
  requests,
  adminRequests,
  approvedContributions,
  monthStatuses,
  auditLogs,
  selectedMonth,
  onSelectMonth,
  onApproveRequest,
  onRejectRequest,
  onRespondAdminRequest,
  onApproveSignup,
  onRejectSignup,
  onSaveAdminSlot,
  onAppointMemberAsAdmin,
  onRegisterMember,
  onBulkImportMembers,
  onUpdateAvatar,
  onRemoveAvatar,
  onOpenInstallModal,
  onSignOut,
  loading,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [requestStatusFilter, setRequestStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [requestMonthFilter, setRequestMonthFilter] = useState<string>('ALL');
  const [memberReqFilter, setMemberReqFilter] = useState<'ALL' | AdminRequestStatus>('OPEN');
  const [signupFilter, setSignupFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'ALL' | 'PAID' | 'PARTIALLY_PAID' | 'UNPAID'>('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  // Contribution review modals (Project Manager ONLY)
  const [approveTarget, setApproveTarget] = useState<ContributionRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ContributionRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Member-to-Admin request response modal
  const [replyTarget, setReplyTarget] = useState<AdminRequest | null>(null);
  const [replyStatus, setReplyStatus] = useState<AdminRequestStatus>('RESOLVED');
  const [replyMessage, setReplyMessage] = useState('');

  // Sign-up rejection modal (Project Manager ONLY)
  const [rejectSignupTarget, setRejectSignupTarget] = useState<SignupRequest | null>(null);
  const [rejectSignupReason, setRejectSignupReason] = useState('');

  // Appoint Member as Admin modal (Project Manager ONLY)
  const [appointTarget, setAppointTarget] = useState<Member | null>(null);
  const [appointSlotId, setAppointSlotId] = useState<AdminSlotId>('slot_apm');
  const [inviteCopied, setInviteCopied] = useState(false);

  const [actionBusy, setActionBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isProjectManager = session.adminRole === 'Project Manager';
  const isAuditor = session.adminRole === 'Financial Auditor';
  const isRosterFull = members.length >= MAX_MEMBERS;
  const appointableSlots = useMemo(
    () => ADMIN_SLOTS.filter((s) => s.slotId !== 'slot_pm'),
    []
  );
  const adminRoleByUid = useMemo(() => {
    const map = new Map<string, AdminRole>();
    administrators.forEach((a) => {
      if (a.uid && a.status === 'ACTIVE') map.set(a.uid, a.role);
    });
    return map;
  }, [administrators]);

  const handleCopyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2500);
    } catch {
      setActionNotice({ type: 'ok', text: `Share this link so members can sign up: ${window.location.origin}` });
    }
  };

  const confirmAppointAdmin = async () => {
    if (!appointTarget || !isProjectManager) return;
    const slot = appointableSlots.find((s) => s.slotId === appointSlotId);
    if (!slot) return;
    setActionBusy(true);
    setActionNotice(null);
    try {
      await onAppointMemberAsAdmin(appointTarget, slot.slotId, slot.role);
      setActionNotice({
        type: 'ok',
        text: `Appointed ${appointTarget.fullName} as ${slot.role}. They will see the Administrator Dashboard next time they sign in.`,
      });
      setAppointTarget(null);
    } catch (err) {
      setActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to appoint administrator.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const statusByMemberId = useMemo(
    () => new Map(monthStatuses.map((ms) => [ms.memberId, ms])),
    [monthStatuses]
  );

  const pendingRequests = useMemo(() => requests.filter((r) => r.status === 'PENDING'), [requests]);
  const openMemberRequests = useMemo(
    () => adminRequests.filter((r) => r.status === 'OPEN' || r.status === 'IN_REVIEW'),
    [adminRequests]
  );
  const filteredMemberRequests = useMemo(() => {
    if (memberReqFilter === 'ALL') return adminRequests;
    return adminRequests.filter((r) => r.status === memberReqFilter);
  }, [adminRequests, memberReqFilter]);
  const pendingSignups = useMemo(() => signupRequests.filter((s) => s.status === 'PENDING'), [signupRequests]);
  const totalApprovedBalance =
    settings?.totalApprovedBalance ?? approvedContributions.reduce((s, c) => s + c.amountRwf, 0);
  const projectPct = Math.min(100, Math.round((totalApprovedBalance / PROJECT_BASELINE_TARGET) * 100));

  const paidMembers = useMemo(
    () => members.filter((m) => (statusByMemberId.get(m.memberId)?.status || 'UNPAID') === 'PAID'),
    [members, statusByMemberId]
  );
  const partialMembers = useMemo(
    () => members.filter((m) => statusByMemberId.get(m.memberId)?.status === 'PARTIALLY_PAID'),
    [members, statusByMemberId]
  );
  const unpaidMembers = useMemo(
    () => members.filter((m) => (statusByMemberId.get(m.memberId)?.status || 'UNPAID') === 'UNPAID'),
    [members, statusByMemberId]
  );

  const filteredSignups = useMemo(() => {
    if (signupFilter === 'ALL') return signupRequests;
    return signupRequests.filter((s) => s.status === signupFilter);
  }, [signupRequests, signupFilter]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (requestStatusFilter !== 'ALL' && r.status !== requestStatusFilter) return false;
      if (requestMonthFilter !== 'ALL' && r.contributionMonth !== requestMonthFilter) return false;
      return true;
    });
  }, [requests, requestStatusFilter, requestMonthFilter]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      const status = statusByMemberId.get(m.memberId)?.status || 'UNPAID';
      if (memberStatusFilter !== 'ALL' && status !== memberStatusFilter) return false;
      if (q) {
        const hay = `${m.memberNumber} ${m.memberId} ${m.fullName} ${m.email} ${m.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [members, memberSearch, memberStatusFilter, statusByMemberId]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((l) =>
      `${l.action} ${l.actorName} ${l.actorRole} ${l.summary} ${l.details} ${l.targetId}`
        .toLowerCase()
        .includes(q)
    );
  }, [auditLogs, auditSearch]);

  const overviewChartData = useMemo(() => {
    const totals = new Map<string, number>();
    approvedContributions.forEach((c) => {
      totals.set(c.contributionMonth, (totals.get(c.contributionMonth) || 0) + c.amountRwf);
    });
    return PROJECT_MONTHS.slice(0, 12).map((m) => ({
      monthKey: m,
      label: formatMonthLabel(m).split(' ')[0],
      approved: totals.get(m) || 0,
    }));
  }, [approvedContributions]);

  const confirmApprove = async () => {
    if (!approveTarget || !isProjectManager) return;
    setActionBusy(true);
    setActionNotice(null);
    try {
      await onApproveRequest(approveTarget.requestId);
      setActionNotice({
        type: 'ok',
        text: `Approved ${formatRwf(approveTarget.amountRwf)} for ${approveTarget.memberName}. Collective balance and ${formatMonthLabel(approveTarget.contributionMonth)} status updated atomically.`,
      });
      setApproveTarget(null);
    } catch (err) {
      setActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to approve request.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const confirmReject = async () => {
    if (!rejectTarget || !isProjectManager) return;
    if (!rejectReason.trim()) {
      setActionNotice({ type: 'err', text: 'A rejection reason is required.' });
      return;
    }
    setActionBusy(true);
    setActionNotice(null);
    try {
      await onRejectRequest(rejectTarget.requestId, rejectReason.trim());
      setActionNotice({
        type: 'ok',
        text: `Rejected request from ${rejectTarget.memberName}. Collective fund balance was not altered.`,
      });
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      setActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to reject request.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleApproveSignupClick = async (applicant: SignupRequest) => {
    if (!isProjectManager) return;
    setActionBusy(true);
    setActionNotice(null);
    try {
      const result = await onApproveSignup(applicant.uid);
      setActionNotice({
        type: 'ok',
        text: result.closedRegistration
          ? `Approved ${applicant.fullName} as ${result.memberId}. Class S5MS2A has reached 45/45 members — public sign-up is now closed.`
          : `Approved ${applicant.fullName} as Member ${result.memberId} (#${String(result.memberNumber).padStart(2, '0')}).`,
      });
    } catch (err) {
      setActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to approve sign-up request.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const confirmRejectSignup = async () => {
    if (!rejectSignupTarget || !isProjectManager) return;
    if (!rejectSignupReason.trim()) {
      setActionNotice({ type: 'err', text: 'A rejection reason is required.' });
      return;
    }
    setActionBusy(true);
    setActionNotice(null);
    try {
      await onRejectSignup(rejectSignupTarget.uid, rejectSignupReason.trim());
      setActionNotice({
        type: 'ok',
        text: `Declined sign-up request from ${rejectSignupTarget.fullName}.`,
      });
      setRejectSignupTarget(null);
      setRejectSignupReason('');
    } catch (err) {
      setActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to decline sign-up request.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const confirmReplyMemberRequest = async () => {
    if (!replyTarget) return;
    if ((replyStatus === 'RESOLVED' || replyStatus === 'DECLINED') && !replyMessage.trim()) {
      setActionNotice({
        type: 'err',
        text: 'Please write a brief response before marking this request as resolved or declined.',
      });
      return;
    }
    setActionBusy(true);
    setActionNotice(null);
    try {
      await onRespondAdminRequest(replyTarget.requestId, replyStatus, replyMessage.trim());
      setActionNotice({
        type: 'ok',
        text: `Updated request "${replyTarget.subject}" from ${replyTarget.memberName} to ${replyStatus.replace('_', ' ')}.`,
      });
      setReplyTarget(null);
      setReplyMessage('');
    } catch (err) {
      setActionNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update request.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'signups', label: 'Member Sign-Ups', icon: UserCheck, badgeCount: pendingSignups.length },
    { id: 'requests', label: 'Contribution Requests', icon: ClipboardList, badgeCount: pendingRequests.length },
    { id: 'member_requests', label: 'Requests', icon: MessageSquare, badgeCount: openMemberRequests.length },
    { id: 'members', label: 'Members & Monitoring', icon: Users, badgeCount: unpaidMembers.length },
    { id: 'reports', label: 'Reports & Exports', icon: FileBarChart2 },
    { id: 'audit', label: 'Audit Logs', icon: History },
    { id: 'setup', label: 'Roles & Setup', icon: Settings2 },
  ];

  const titleMap: Record<AdminTab, string> = {
    overview: 'Executive Overview',
    signups: 'Member Sign-Up Approvals',
    requests: 'Contribution Requests',
    member_requests: 'Member Requests & Inquiries',
    members: 'Members & Monthly Monitoring',
    reports: 'Financial Reporting',
    audit: 'Immutable Audit Trail',
    setup: 'Administrator Roles & Roster Setup',
  };

  return (
    <AppShell
      session={session}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => {
        setActiveTab(id as AdminTab);
        setActionNotice(null);
      }}
      pageTitle={titleMap[activeTab]}
      pageSubtitle={`${session.adminRole} · ${
        isProjectManager ? 'Full Approval & Setup Authority' : 'Read-Only Oversight Access'
      }`}
      headerAction={
        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="admin-month-select" className="hidden md:inline text-xs text-slate-500">
            Monitoring month:
          </label>
          <select
            id="admin-month-select"
            value={selectedMonth}
            onChange={(e) => onSelectMonth(e.target.value)}
            className="h-9 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-navy-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            {PROJECT_MONTHS.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>
        </div>
      }
      onUpdateAvatar={onUpdateAvatar}
      onRemoveAvatar={onRemoveAvatar}
      onOpenInstallModal={onOpenInstallModal}
      onSignOut={onSignOut}
    >
      {actionNotice && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 p-3.5 mb-5 rounded-xl border text-xs ${
            actionNotice.type === 'ok'
              ? 'bg-teal-50 border-teal-200 text-teal-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-start gap-2">
            {actionNotice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            )}
            <span>{actionNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            aria-label="Dismiss message"
            className="text-slate-500 hover:text-navy-900"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-28 bg-slate-200/70 rounded-xl" />
            ))}
          </div>
          <div className="h-80 bg-slate-200/70 rounded-xl" />
        </div>
      ) : (
        <>
          {/* OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {!isProjectManager && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                  <span>
                    Signed in as <strong>{session.adminRole}</strong>. You have full visibility into collective finances, member sign-ups, reports, and audit logs.
                    Only the <strong>Project Manager</strong> can approve or reject contribution requests and member accounts.
                  </span>
                </div>
              )}

              {members.length === 0 && isProjectManager && (
                <div className="bg-navy-900 text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold">Initial Setup Ready for Class {PROJECT_CLASS}</h2>
                    <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                      Public member sign-up is now open ({MAX_MEMBERS} slots available). You can approve applicants in <strong>Member Sign-Ups</strong> or manually assign the 4 other admin seats and members inside <strong>Roles & Setup</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('setup')}
                    className="h-10 px-4 text-xs font-bold text-navy-950 bg-gold-400 hover:bg-gold-500 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Open Roles & Setup
                  </button>
                </div>
              )}

              {/* Primary KPI Grid */}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Total Approved Collective Fund</div>
                  <div className="font-mono text-2xl font-semibold text-teal-800 tabular-nums mt-2">
                    {formatRwf(totalApprovedBalance)}
                  </div>
                  <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-teal-700 rounded-full" style={{ width: `${projectPct}%` }} />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1.5">
                    {projectPct}% of 24-month baseline ({formatRwf(PROJECT_BASELINE_TARGET)})
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Registered Members</div>
                  <div className="font-mono text-2xl font-semibold text-navy-900 tabular-nums mt-2">
                    {members.length} <span className="text-sm text-slate-400 font-normal">/ {MAX_MEMBERS}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1.5">
                    {isRosterFull ? 'Sign-up closed (45/45 full)' : `${MAX_MEMBERS - members.length} slots open · ${pendingSignups.length} pending`}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Pending Requests</div>
                  <div className="font-mono text-2xl font-semibold text-amber-800 tabular-nums mt-2">
                    {pendingRequests.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-1.5">
                    {formatRwf(pendingRequests.reduce((s, r) => s + r.amountRwf, 0))} excluded from fund
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {formatMonthLabel(selectedMonth)} Compliance
                  </div>
                  <div className="flex items-baseline gap-4 mt-2 font-mono tabular-nums">
                    <div>
                      <span className="text-xl font-semibold text-teal-800">{paidMembers.length}</span>
                      <span className="text-[11px] text-slate-500 ml-1">Paid</span>
                    </div>
                    <div>
                      <span className="text-xl font-semibold text-amber-700">{partialMembers.length}</span>
                      <span className="text-[11px] text-slate-500 ml-1">Part.</span>
                    </div>
                    <div>
                      <span className="text-xl font-semibold text-red-700">{unpaidMembers.length}</span>
                      <span className="text-[11px] text-slate-500 ml-1">Unpaid</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1.5">
                    Min. threshold: {formatRwf(MIN_MONTHLY_CONTRIBUTION)} / month
                  </div>
                </div>
              </section>

              {/* Charts + Action Queue */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-4 mb-5">
                    <div>
                      <h3 className="font-display text-base font-semibold text-navy-900">
                        2027 Monthly Collection Statistics
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Approved contributions only (RWF)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reports')}
                      className="text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                    >
                      Open full reports
                    </button>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overviewChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
                          formatter={(v: unknown) => [formatRwf(Number(v)), 'Approved']}
                          contentStyle={{
                            backgroundColor: '#0b172a',
                            border: 'none',
                            borderRadius: '8px',
                            color: '#fff',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="approved" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={32} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h3 className="font-display text-base font-semibold text-navy-900">
                      Pending Approvals Queue
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setRequestStatusFilter('PENDING');
                        setActiveTab('requests');
                      }}
                      className="text-xs font-medium text-teal-700 hover:text-teal-900"
                    >
                      View all ({pendingRequests.length})
                    </button>
                  </div>
                  {pendingRequests.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
                      <CheckCircle2 className="w-8 h-8 text-teal-200 mb-3" />
                      <p className="text-sm font-medium text-slate-700">No pending requests</p>
                      <p className="text-xs text-slate-500 mt-1">All submitted claims have been reviewed.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {pendingRequests.slice(0, 5).map((r) => (
                        <div key={r.requestId} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-navy-900 truncate">
                              #{String(r.memberNumber).padStart(2, '0')} {r.memberName}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {formatMonthLabel(r.contributionMonth)} · {formatDateOnly(r.handoverDate)}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono text-sm font-semibold text-navy-900 tabular-nums">
                              {formatRwf(r.amountRwf)}
                            </span>
                            {isProjectManager && (
                              <button
                                type="button"
                                onClick={() => setApproveTarget(r)}
                                className="h-7 px-2.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors"
                              >
                                Review
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* MEMBER SIGN-UP APPROVALS (Auto-closes at 45/45) */}
          {activeTab === 'signups' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-navy-900">
                    Class {PROJECT_CLASS} Sign-Up Capacity: {members.length} / {MAX_MEMBERS}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isRosterFull
                      ? 'Maximum capacity reached. Public member sign-up is automatically closed.'
                      : `${MAX_MEMBERS - members.length} open slots remaining. Approving an applicant assigns the next slot (M01–M45) automatically.`}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap ${
                    isRosterFull ? 'text-red-700' : 'text-teal-800'
                  }`}
                >
                  {isRosterFull ? 'Sign-Up Closed' : 'Sign-Up Open'}
                </span>
              </div>

              {!isProjectManager && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700">
                  <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                  <span>
                    All administrators can review incoming sign-up applications. Only the <strong>Project Manager</strong> can approve or decline accounts.
                  </span>
                </div>
              )}

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
                {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setSignupFilter(status)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      signupFilter === status
                        ? 'bg-white text-navy-900 shadow-sm'
                        : 'text-slate-600 hover:text-navy-900'
                    }`}
                  >
                    {status === 'ALL' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {filteredSignups.length === 0 ? (
                  <div className="py-16 text-center text-sm text-slate-500">
                    No sign-up requests match this filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                        <tr>
                          <th className="py-3 px-4 whitespace-nowrap">Applicant</th>
                          <th className="py-3 px-4 whitespace-nowrap">Phone</th>
                          <th className="py-3 px-4 whitespace-nowrap">Note</th>
                          <th className="py-3 px-4 whitespace-nowrap">Submitted</th>
                          <th className="py-3 px-4 whitespace-nowrap">Status</th>
                          <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredSignups.map((s) => (
                          <tr key={s.uid} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="font-medium text-navy-900">{s.fullName}</div>
                              <div className="text-[11px] font-mono text-slate-500">{s.email}</div>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                              {s.phone || '—'}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                              {s.note || '—'}
                              {s.status === 'REJECTED' && s.rejectionReason && (
                                <div className="text-red-700 mt-0.5 truncate">
                                  Reason: {s.rejectionReason}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                              {formatDateTime(s.createdAt)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <RequestStatusText status={s.status} />
                              {s.status === 'APPROVED' && s.assignedMemberId && (
                                <span className="ml-2 font-mono text-[11px] text-slate-500">
                                  ({s.assignedMemberId})
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-right">
                              {s.status === 'PENDING' && isProjectManager ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={actionBusy || isRosterFull}
                                    onClick={() => handleApproveSignupClick(s)}
                                    className="h-8 px-3 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50 transition-colors"
                                  >
                                    {isRosterFull ? 'Full (45/45)' : 'Approve'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={() => {
                                      setRejectSignupTarget(s);
                                      setRejectSignupReason('');
                                    }}
                                    className="h-8 px-3 text-xs font-medium text-red-700 border border-red-200 bg-white rounded-md hover:bg-red-50 disabled:opacity-50 transition-colors"
                                  >
                                    Decline
                                  </button>
                                </div>
                              ) : s.status === 'PENDING' ? (
                                <span className="text-[11px] text-slate-500">PM only</span>
                              ) : (
                                <span className="text-[11px] text-slate-500">{s.reviewedByName}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CONTRIBUTION REQUESTS & EXCLUSIVE PM APPROVAL */}
          {activeTab === 'requests' && (
            <div className="space-y-4">
              {!isProjectManager && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700">
                  <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                  <span>
                    All five administrators can review this queue. <strong>Approve</strong> and <strong>Reject</strong> actions are strictly restricted to the <strong>Project Manager</strong> ({session.adminRole} has read-only permission).
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setRequestStatusFilter(status)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        requestStatusFilter === status
                          ? 'bg-white text-navy-900 shadow-sm'
                          : 'text-slate-600 hover:text-navy-900'
                      }`}
                    >
                      {status === 'ALL' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filter requests by month"
                  value={requestMonthFilter}
                  onChange={(e) => setRequestMonthFilter(e.target.value)}
                  className="h-9 px-3 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="ALL">All Months</option>
                  {PROJECT_MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {filteredRequests.length === 0 ? (
                  <div className="py-16 text-center text-sm text-slate-500">
                    No contribution requests match the current filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                        <tr>
                          <th className="py-3 px-4 whitespace-nowrap">Member</th>
                          <th className="py-3 px-4 whitespace-nowrap">Month</th>
                          <th className="py-3 px-4 whitespace-nowrap">Handover Date</th>
                          <th className="py-3 px-4 whitespace-nowrap">Reference / Note</th>
                          <th className="py-3 px-4 whitespace-nowrap text-right">Amount</th>
                          <th className="py-3 px-4 whitespace-nowrap">Status</th>
                          <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRequests.map((r) => (
                          <tr key={r.requestId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-medium text-navy-900">{r.memberName}</div>
                              <div className="text-[11px] font-mono text-slate-500">{r.memberId}</div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                              {formatMonthLabel(r.contributionMonth)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-slate-600 tabular-nums">
                              {formatDateOnly(r.handoverDate)}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 max-w-[220px] truncate">
                              {r.reference || r.description || '—'}
                              {r.status === 'REJECTED' && r.rejectionReason && (
                                <div className="text-red-700 truncate mt-0.5">
                                  Reason: {r.rejectionReason}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-navy-900 text-right tabular-nums whitespace-nowrap">
                              {formatRwf(r.amountRwf)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <RequestStatusText status={r.status} />
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-right">
                              {r.status === 'PENDING' && isProjectManager ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setApproveTarget(r)}
                                    className="h-8 px-3 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectTarget(r);
                                      setRejectReason('');
                                    }}
                                    className="h-8 px-3 text-xs font-medium text-red-700 border border-red-200 bg-white rounded-md hover:bg-red-50 transition-colors"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : r.status === 'PENDING' ? (
                                <span className="text-[11px] text-slate-500">PM only</span>
                              ) : (
                                <span className="text-[11px] text-slate-500">{r.reviewedByName}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MEMBER REQUESTS & INQUIRIES */}
          {activeTab === 'member_requests' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                  {(['OPEN', 'IN_REVIEW', 'RESOLVED', 'DECLINED', 'ALL'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setMemberReqFilter(status)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        memberReqFilter === status
                          ? 'bg-white text-navy-900 shadow-sm'
                          : 'text-slate-600 hover:text-navy-900'
                      }`}
                    >
                      {status === 'ALL'
                        ? 'All'
                        : status === 'IN_REVIEW'
                          ? 'In Review'
                          : status.charAt(0) + status.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {openMemberRequests.length} active · {adminRequests.length} total
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {filteredMemberRequests.length === 0 ? (
                  <div className="py-16 text-center px-6">
                    <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm font-medium text-slate-700">No member requests match this filter</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Requests sent by members from their Make Request tab appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredMemberRequests.map((r) => (
                      <div key={r.requestId} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-slate-50/60">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <UserAvatar
                            name={r.memberName}
                            photoDataUrl={userAvatars[r.memberUid]}
                            size="md"
                            className="border-slate-200"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-sm font-semibold text-navy-900">{r.subject}</span>
                              <AdminRequestStatusText status={r.status} />
                            </div>
                            <div className="text-[11px] text-slate-500">
                              <span className="font-medium text-slate-700">{r.memberName}</span> ({r.memberId}) ·{' '}
                              {formatAdminRequestCategory(r.category)} · {formatDateTime(r.createdAt)}
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                              {r.message}
                            </p>
                            {r.adminReply && (
                              <div className="mt-2 p-3 rounded-lg bg-teal-50/70 border border-teal-200/70 text-xs">
                                <span className="font-semibold text-teal-900">
                                  {r.handledByName || 'Admin'} ({r.handledByRole || 'Admin'}):{' '}
                                </span>
                                <span className="text-teal-950">{r.adminReply}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget(r);
                            setReplyStatus(r.status === 'OPEN' ? 'RESOLVED' : r.status);
                            setReplyMessage(r.adminReply || '');
                          }}
                          className="h-9 px-3.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors shrink-0 whitespace-nowrap"
                        >
                          {r.adminReply ? 'Update Reply' : 'Respond'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MEMBERS & MONTHLY MONITORING */}
          {activeTab === 'members' && (
            <div className="space-y-6">
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-sm font-bold text-red-800">
                        UNPAID MEMBERS ({formatMonthLabel(selectedMonth)})
                      </h3>
                      <p className="text-[11px] text-slate-500">0 RWF approved in this month</p>
                    </div>
                    <span className="font-mono text-lg font-semibold text-red-700 tabular-nums">
                      {unpaidMembers.length}
                    </span>
                  </div>
                  {unpaidMembers.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      {members.length === 0
                        ? 'No members registered yet.'
                        : 'Every registered member has contributed this month.'}
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {unpaidMembers.map((m) => (
                        <div key={m.memberId} className="px-5 py-2.5 flex items-center justify-between text-xs">
                          <span className="font-medium text-navy-900">
                            <span className="font-mono text-slate-400 mr-2">
                              {String(m.memberNumber).padStart(2, '0')}
                            </span>
                            {m.fullName}
                          </span>
                          <span className="font-mono text-red-700 tabular-nums">0 RWF</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-sm font-bold text-amber-800">
                        PARTIALLY PAID MEMBERS ({formatMonthLabel(selectedMonth)})
                      </h3>
                      <p className="text-[11px] text-slate-500">Above 0 RWF, below 2,000 RWF minimum</p>
                    </div>
                    <span className="font-mono text-lg font-semibold text-amber-700 tabular-nums">
                      {partialMembers.length}
                    </span>
                  </div>
                  {partialMembers.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      No partially paid members in {formatMonthLabel(selectedMonth)}.
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {partialMembers.map((m) => {
                        const approved = statusByMemberId.get(m.memberId)?.approvedTotal ?? 0;
                        return (
                          <div key={m.memberId} className="px-5 py-2.5 flex items-center justify-between text-xs">
                            <span className="font-medium text-navy-900">
                              <span className="font-mono text-slate-400 mr-2">
                                {String(m.memberNumber).padStart(2, '0')}
                              </span>
                              {m.fullName}
                            </span>
                            <span className="font-mono text-amber-800 tabular-nums">
                              {formatRwf(approved)}{' '}
                              <span className="text-slate-400">
                                (rem. {formatRwf(MIN_MONTHLY_CONTRIBUTION - approved)})
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Invite Members & Share Sign-Up Link Banner */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-navy-900">
                    Invite Members to {PROJECT_NAME} ({members.length} / {MAX_MEMBERS})
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Anyone can create their own member account using email & password, phone number, or Google.{' '}
                    {isProjectManager
                      ? 'As Project Manager, you can appoint any member below as an administrator.'
                      : 'Only the Project Manager can appoint administrators.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="h-9 px-3.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
                  >
                    {inviteCopied ? 'Invite Link Copied!' : 'Copy Sign-Up Link'}
                  </button>
                  {isProjectManager && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('setup')}
                      className="h-9 px-3.5 text-xs font-medium text-navy-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      Manual Invite / Roles
                    </button>
                  )}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search number, name, email, or phone..."
                      className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                    {(['ALL', 'PAID', 'PARTIALLY_PAID', 'UNPAID'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setMemberStatusFilter(st)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          memberStatusFilter === st
                            ? 'bg-white text-navy-900 shadow-sm'
                            : 'text-slate-600 hover:text-navy-900'
                        }`}
                      >
                        {st === 'ALL'
                          ? 'All'
                          : st === 'PARTIALLY_PAID'
                            ? 'Partially Paid'
                            : st.charAt(0) + st.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {filteredMembers.length === 0 ? (
                    <div className="py-16 text-center text-sm text-slate-500">
                      {members.length === 0
                        ? 'No members registered yet. Share the Sign-Up link above so members can create their own accounts.'
                        : 'No members match your search criteria.'}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                          <tr>
                            <th className="py-3 px-4 whitespace-nowrap">No.</th>
                            <th className="py-3 px-4 whitespace-nowrap">Full Name</th>
                            <th className="py-3 px-4 whitespace-nowrap text-right">Total Approved</th>
                            <th className="py-3 px-4 whitespace-nowrap text-right">
                              {formatMonthLabel(selectedMonth)}
                            </th>
                            <th className="py-3 px-4 whitespace-nowrap">Payment Status</th>
                            <th className="py-3 px-4 whitespace-nowrap">Account Status</th>
                            {isProjectManager && (
                              <th className="py-3 px-4 whitespace-nowrap text-right">Role Action</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredMembers.map((m) => {
                            const ms = statusByMemberId.get(m.memberId);
                            const monthVal = ms?.approvedTotal ?? 0;
                            const paymentStatus = ms?.status ?? 'UNPAID';
                            const currentAdminRole = m.uid ? adminRoleByUid.get(m.uid) : undefined;
                            const officialAdmin = getOfficialAdminByMemberId(m.memberId);
                            return (
                              <tr key={m.memberId} className="hover:bg-slate-50/70">
                                <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                                  #{String(m.memberNumber).padStart(2, '0')}
                                </td>
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-3">
                                    <UserAvatar
                                      name={m.fullName}
                                      photoDataUrl={m.uid ? userAvatars[m.uid] : undefined}
                                      size="sm"
                                      className="border-slate-200"
                                    />
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium text-navy-900">{m.fullName}</span>
                                        {currentAdminRole && (
                                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-navy-900 text-gold-400">
                                            {currentAdminRole}
                                          </span>
                                        )}
                                        {!currentAdminRole && officialAdmin && officialAdmin.role !== 'Project Manager' && (
                                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                                            Official: {officialAdmin.role}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        {formatContact(m.email, m.phone)}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-4 font-mono font-semibold text-navy-900 text-right tabular-nums whitespace-nowrap">
                                  {formatRwf(m.totalApprovedContributions)}
                                </td>
                                <td className="py-3 px-4 font-mono text-teal-800 text-right tabular-nums whitespace-nowrap">
                                  {formatRwf(monthVal)}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <PaymentStatusText status={paymentStatus} />
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <AccountStatusText status={m.accountStatus} />
                                </td>
                                {isProjectManager && (
                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    {currentAdminRole === 'Project Manager' || officialAdmin?.role === 'Project Manager' ? (
                                      <span className="text-[11px] text-slate-400">PM</span>
                                    ) : officialAdmin ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAppointTarget(m);
                                          setAppointSlotId(officialAdmin.slotId);
                                        }}
                                        className="h-8 px-2.5 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 transition-colors"
                                      >
                                        {currentAdminRole ? 'Verified Role' : 'Appoint Role'}
                                      </button>
                                    ) : (
                                      <span className="text-[11px] text-slate-400">Member</span>
                                    )}
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* REPORTS & EXPORTS */}
          {activeTab === 'reports' && (
            <AdminReportsPanel
              selectedMonth={selectedMonth}
              generatedBy={session.fullName}
              generatedRole={session.adminRole || 'Administrator'}
              totalApprovedBalance={totalApprovedBalance}
              members={members}
              requests={requests}
              approvedContributions={approvedContributions}
              monthStatuses={monthStatuses}
              auditLogs={auditLogs}
            />
          )}

          {/* IMMUTABLE AUDIT LOGS */}
          {activeTab === 'audit' && (
            <div className="space-y-4">
              {isAuditor && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-teal-950">
                  <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Financial Auditor Oversight:</strong> Every approval, rejection, role change, and member registration is stored in an append-only ledger. No administrator can modify or delete audit entries.
                  </span>
                </div>
              )}

              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter logs by action, administrator, member, or ID..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {filteredAuditLogs.length === 0 ? (
                  <div className="py-16 text-center text-sm text-slate-500">
                    No audit log entries recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                        <tr>
                          <th className="py-3 px-4 whitespace-nowrap">Timestamp</th>
                          <th className="py-3 px-4 whitespace-nowrap">Action</th>
                          <th className="py-3 px-4 whitespace-nowrap">Actor & Role</th>
                          <th className="py-3 px-4 whitespace-nowrap">Summary</th>
                          <th className="py-3 px-4 whitespace-nowrap">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredAuditLogs.map((l) => (
                          <tr key={l.logId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                              {formatDateTime(l.createdAt)}
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] font-semibold text-navy-900 whitespace-nowrap">
                              {l.action}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="text-xs font-medium text-navy-900">{l.actorName}</div>
                              <div className="text-[11px] text-slate-500">{l.actorRole}</div>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-800 max-w-xs">{l.summary}</td>
                            <td className="py-3 px-4 text-xs text-slate-500 max-w-xs truncate">{l.details}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SETUP & ROSTER */}
          {activeTab === 'setup' && (
            <AdminSetupPanel
              isProjectManager={isProjectManager}
              administrators={administrators}
              members={members}
              onSaveAdminSlot={onSaveAdminSlot}
              onRegisterMember={onRegisterMember}
              onBulkImportMembers={onBulkImportMembers}
            />
          )}
        </>
      )}

      {/* Contribution Approval Confirmation Modal */}
      {approveTarget && isProjectManager && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-navy-900">
                Confirm Contribution Approval
              </h3>
            </div>
            <div className="p-6 space-y-4 text-xs text-slate-700 leading-relaxed">
              <p>
                By approving this request, you confirm that{' '}
                <strong className="font-mono text-navy-900">{formatRwf(approveTarget.amountRwf)}</strong>{' '}
                from <strong>{approveTarget.memberName} ({approveTarget.memberId})</strong> for{' '}
                <strong>{formatMonthLabel(approveTarget.contributionMonth)}</strong> has been physically or independently received outside the application.
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Handover Date</span>
                  <span className="font-mono text-navy-900">{formatDateOnly(approveTarget.handoverDate)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Reference</span>
                  <span className="font-mono text-navy-900">{approveTarget.reference || '—'}</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                This action is atomic and immutable: it updates the collective fund, member total, monthly compliance status, ledger history, member notification, and audit log simultaneously.
              </p>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={confirmApprove}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {actionBusy ? 'Approving...' : 'Confirm & Approve'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contribution Rejection Modal */}
      {rejectTarget && isProjectManager && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-navy-900">
                Reject Contribution Request
              </h3>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Rejecting <strong className="font-mono text-navy-900">{formatRwf(rejectTarget.amountRwf)}</strong> from{' '}
                <strong>{rejectTarget.memberName}</strong> will <strong>not</strong> change the collective fund balance.
              </p>
              <div>
                <label htmlFor="reject-reason" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Rejection Reason (Required)
                </label>
                <textarea
                  id="reject-reason"
                  rows={3}
                  maxLength={400}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Explain clearly why this request could not be verified..."
                  className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason('');
                }}
                className="h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy || !rejectReason.trim()}
                onClick={confirmReject}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60"
              >
                <XCircle className="w-3.5 h-3.5" />
                {actionBusy ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sign-Up Decline Modal */}
      {rejectSignupTarget && isProjectManager && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-navy-900">
                Decline Member Sign-Up Request
              </h3>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Decline the membership application from <strong>{rejectSignupTarget.fullName}</strong> ({rejectSignupTarget.email}). No member slot will be consumed.
              </p>
              <div>
                <label htmlFor="decline-signup-reason" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Reason (Required)
                </label>
                <textarea
                  id="decline-signup-reason"
                  rows={3}
                  maxLength={400}
                  value={rejectSignupReason}
                  onChange={(e) => setRejectSignupReason(e.target.value)}
                  placeholder="e.g., Email is not on the Class S5MS2A enrollment list..."
                  className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setRejectSignupTarget(null);
                  setRejectSignupReason('');
                }}
                className="h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy || !rejectSignupReason.trim()}
                onClick={confirmRejectSignup}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60"
              >
                <XCircle className="w-3.5 h-3.5" />
                {actionBusy ? 'Declining...' : 'Confirm Decline'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Appoint Member as Admin Modal (Project Manager ONLY) */}
      {appointTarget && isProjectManager && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-navy-900">
                Appoint Administrator Role
              </h3>
              <button
                type="button"
                onClick={() => setAppointTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="font-semibold text-navy-900">{appointTarget.fullName}</div>
                <div className="text-slate-600 mt-0.5">
                  {appointTarget.memberId} · {formatContact(appointTarget.email, appointTarget.phone)}
                </div>
              </div>
              <div>
                <label htmlFor="appoint-role" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Select Administrator Seat
                </label>
                <select
                  id="appoint-role"
                  value={appointSlotId}
                  onChange={(e) => setAppointSlotId(e.target.value as AdminSlotId)}
                  className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {appointableSlots.map((slot) => {
                    const official = getOfficialAdminBySlot(slot.slotId);
                    return (
                      <option key={slot.slotId} value={slot.slotId}>
                        {slot.role} — {official?.fullName || 'Authorized only'}
                      </option>
                    );
                  })}
                </select>
                <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                  Administrator seats are strictly locked to the 5 official names and roles. Only the Project Manager retains approval and rejection authority.
                </p>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAppointTarget(null)}
                className="h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={confirmAppointAdmin}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {actionBusy ? 'Appointing...' : 'Confirm Appointment'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Respond to Member Request Modal */}
      {replyTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-navy-900">
                Respond to Member Request
              </h3>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="font-semibold text-navy-900">{replyTarget.subject}</div>
                <div className="text-slate-500">
                  {replyTarget.memberName} ({replyTarget.memberId}) · {formatAdminRequestCategory(replyTarget.category)}
                </div>
                <p className="text-slate-700 pt-1 leading-relaxed whitespace-pre-wrap">
                  {replyTarget.message}
                </p>
              </div>
              <div>
                <label htmlFor="reply-status" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Status
                </label>
                <select
                  id="reply-status"
                  value={replyStatus}
                  onChange={(e) => setReplyStatus(e.target.value as AdminRequestStatus)}
                  className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_REVIEW">In Review</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="DECLINED">Declined</option>
                </select>
              </div>
              <div>
                <label htmlFor="reply-message" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Admin Response
                </label>
                <textarea
                  id="reply-message"
                  rows={4}
                  maxLength={800}
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  placeholder="Write your reply to this member..."
                  className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-none"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={confirmReplyMemberRequest}
                className="h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60"
              >
                {actionBusy ? 'Saving...' : 'Save Response'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
