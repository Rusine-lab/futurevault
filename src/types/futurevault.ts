export type AccountType = 'MEMBER' | 'ADMIN';

export type AdminRole =
  | 'Project Manager'
  | 'Assistant Project Manager'
  | 'Secretary'
  | 'Dean of Finance'
  | 'Financial Auditor';

export type AdminSlotId =
  | 'slot_pm'
  | 'slot_apm'
  | 'slot_secretary'
  | 'slot_dean_finance'
  | 'slot_auditor';

export type AccountStatus = 'INVITED' | 'ACTIVE' | 'SUSPENDED';

export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type PaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';

export type NotificationType = 'SUBMISSION' | 'APPROVED' | 'REJECTED' | 'SYSTEM' | 'REMINDER';

export type AdminRequestCategory =
  | 'ACCOUNT_UPDATE'
  | 'CONTRIBUTION_ISSUE'
  | 'CORRECTION'
  | 'GENERAL'
  | 'OTHER';

export type AdminRequestStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DECLINED';

export const ADMIN_REQUEST_CATEGORIES: { value: AdminRequestCategory; label: string }[] = [
  { value: 'GENERAL', label: 'General Question / Inquiry' },
  { value: 'CONTRIBUTION_ISSUE', label: 'Contribution Verification Issue' },
  { value: 'CORRECTION', label: 'Record or Amount Correction' },
  { value: 'ACCOUNT_UPDATE', label: 'Account / Contact Update' },
  { value: 'OTHER', label: 'Other Request' },
];

export function formatAdminRequestCategory(category: AdminRequestCategory): string {
  return ADMIN_REQUEST_CATEGORIES.find((c) => c.value === category)?.label || category;
}

export const PROJECT_NAME = 'FUTUREVAULT';
export const PROJECT_CLASS = 'S5MS2A';
export const PROJECT_TAGLINE = 'Your Contributions. Our Progress. One Shared Vision.';
export const PROJECT_START_MONTH = '2027-01';
export const PROJECT_END_MONTH = '2028-12';
export const MIN_MONTHLY_CONTRIBUTION = 2000;
export const MAX_MEMBERS = 45;
export const MAX_ADMINS = 5;
export const CURRENCY = 'RWF';
export const BOOTSTRAPPED_PM_EMAIL = 'sir0rusine0luc@gmail.com';
export const PROJECT_MONTH_TARGET = MAX_MEMBERS * MIN_MONTHLY_CONTRIBUTION; // 90,000 RWF baseline
export const PROJECT_TOTAL_MONTHS = 24;
export const PROJECT_BASELINE_TARGET = PROJECT_MONTH_TARGET * PROJECT_TOTAL_MONTHS; // 2,160,000 RWF baseline

export const ADMIN_SLOTS: { slotId: AdminSlotId; role: AdminRole; shortLabel: string; description: string }[] = [
  {
    slotId: 'slot_pm',
    role: 'Project Manager',
    shortLabel: 'PM',
    description: 'Sole authority to approve or reject contribution requests and configure accounts.',
  },
  {
    slotId: 'slot_apm',
    role: 'Assistant Project Manager',
    shortLabel: 'APM',
    description: 'Views collective finances, pending queue, compliance reports, and member roster.',
  },
  {
    slotId: 'slot_secretary',
    role: 'Secretary',
    shortLabel: 'Secretary',
    description: 'Monitors monthly records, notifications, member rosters, and exports reports.',
  },
  {
    slotId: 'slot_dean_finance',
    role: 'Dean of Finance',
    shortLabel: 'Finance Dean',
    description: 'Reviews collective balance, monthly collections, and annual financial summaries.',
  },
  {
    slotId: 'slot_auditor',
    role: 'Financial Auditor',
    shortLabel: 'Auditor',
    description: 'Independently inspects approved ledger transactions, requests, and immutable audit logs.',
  },
];

export const ROLE_TO_SLOT: Record<AdminRole, AdminSlotId> = {
  'Project Manager': 'slot_pm',
  'Assistant Project Manager': 'slot_apm',
  Secretary: 'slot_secretary',
  'Dean of Finance': 'slot_dean_finance',
  'Financial Auditor': 'slot_auditor',
};

export const PROJECT_MONTHS: string[] = [
  '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06',
  '2027-07', '2027-08', '2027-09', '2027-10', '2027-11', '2027-12',
  '2028-01', '2028-02', '2028-03', '2028-04', '2028-05', '2028-06',
  '2028-07', '2028-08', '2028-09', '2028-10', '2028-11', '2028-12',
];

export const MEMBER_ID_REGEX = /^M(0[1-9]|[1-3][0-9]|4[0-5])$/;
export const MONTH_KEY_REGEX = /^202[78]-(0[1-9]|1[0-2])$/;
export const DATE_REGEX = /^202[6-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
export const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function formatMemberId(num: number): string {
  return `M${String(num).padStart(2, '0')}`;
}

export function formatRwf(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} RWF`;
}

export function formatMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function formatMonthLong(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function computePaymentStatus(approvedTotal: number): PaymentStatus {
  if (approvedTotal >= MIN_MONTHLY_CONTRIBUTION) return 'PAID';
  if (approvedTotal > 0) return 'PARTIALLY_PAID';
  return 'UNPAID';
}

export function formatContact(email?: string | null, phone?: string | null): string {
  if (email && phone) return `${email} · ${phone}`;
  return email || phone || '—';
}

export interface ProjectSettings {
  projectName: string;
  className: string;
  tagline: string;
  startMonth: string;
  endMonth: string;
  minimumMonthlyContribution: number;
  currency: 'RWF';
  maxMembers: number;
  maxAdmins: number;
  totalApprovedBalance: number;
  totalApprovedCount: number;
  totalRegisteredMembers: number;
  initialized: boolean;
  updatedAt: string;
  updatedByUid: string;
}

export interface Administrator {
  slotId: AdminSlotId;
  role: AdminRole;
  fullName: string;
  email: string;
  phone?: string;
  uid: string;
  status: AccountStatus;
  assignedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Member {
  memberId: string;
  memberNumber: number;
  fullName: string;
  email: string;
  phone: string;
  uid: string;
  accountStatus: AccountStatus;
  totalApprovedContributions: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContributionRequest {
  requestId: string;
  memberId: string;
  memberNumber: number;
  memberName: string;
  memberUid: string;
  amountRwf: number;
  contributionMonth: string;
  handoverDate: string;
  reference: string;
  description: string;
  status: RequestStatus;
  rejectionReason: string;
  reviewedByUid: string;
  reviewedByName: string;
  reviewedByRole: string;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovedContribution {
  requestId: string;
  memberId: string;
  memberNumber: number;
  memberName: string;
  memberUid: string;
  amountRwf: number;
  contributionMonth: string;
  handoverDate: string;
  reference: string;
  description: string;
  approvedByUid: string;
  approvedByName: string;
  approvedByRole: 'Project Manager';
  approvedAt: string;
}

export interface MonthlySummary {
  monthKey: string;
  totalApproved: number;
  contributionCount: number;
  paidCount: number;
  partiallyPaidCount: number;
  unpaidCount: number;
  updatedAt: string;
}

export interface MonthlyMemberStatus {
  monthKey: string;
  memberId: string;
  memberNumber: number;
  memberName: string;
  memberUid: string;
  approvedTotal: number;
  requestCount: number;
  status: PaymentStatus;
  updatedAt: string;
}

export interface AppNotification {
  notificationId: string;
  recipientUid: string;
  recipientMemberId: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedRequestId: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  logId: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  targetType: string;
  targetId: string;
  summary: string;
  details: string;
  createdAt: string;
}

export interface ActiveSession {
  uid: string;
  email: string;
  phone?: string;
  fullName: string;
  accountType: AccountType;
  adminRole?: AdminRole;
  slotId?: AdminSlotId;
  memberId?: string;
  memberNumber?: number;
  photoDataUrl?: string;
}

export interface RegistrationStatus {
  registeredCount: number;
  maxMembers: number;
  isOpen: boolean;
  updatedAt: string;
}

export interface SignupRequest {
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  note: string;
  status: RequestStatus;
  assignedMemberId: string;
  assignedMemberNumber: number;
  rejectionReason: string;
  reviewedByUid: string;
  reviewedByName: string;
  reviewedByRole: string;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRequest {
  requestId: string;
  memberId: string;
  memberNumber: number;
  memberName: string;
  memberUid: string;
  category: AdminRequestCategory;
  subject: string;
  message: string;
  status: AdminRequestStatus;
  adminReply: string;
  handledByUid: string;
  handledByName: string;
  handledByRole: string;
  handledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

