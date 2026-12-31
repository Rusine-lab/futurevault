import { CheckCircle2, Clock, AlertCircle, XCircle, MinusCircle, Eye } from 'lucide-react';
import { AccountStatus, AdminRequestStatus, PaymentStatus, RequestStatus } from '../types/futurevault';

export function PaymentStatusText({ status }: { status: PaymentStatus }) {
  if (status === 'PAID') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
        Paid
      </span>
    );
  }
  if (status === 'PARTIALLY_PAID') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        Partially Paid
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
      <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
      Unpaid
    </span>
  );
}

export function RequestStatusText({ status }: { status: RequestStatus }) {
  if (status === 'APPROVED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
        Approved
      </span>
    );
  }
  if (status === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
      Pending Review
    </span>
  );
}

export function AccountStatusText({ status }: { status: AccountStatus }) {
  if (status === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
        Active
      </span>
    );
  }
  if (status === 'SUSPENDED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
        <MinusCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
        Suspended
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      Invited
    </span>
  );
}

export function AdminRequestStatusText({ status }: { status: AdminRequestStatus }) {
  if (status === 'RESOLVED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
        Resolved
      </span>
    );
  }
  if (status === 'DECLINED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
        Declined
      </span>
    );
  }
  if (status === 'IN_REVIEW') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900 whitespace-nowrap">
        <Eye className="w-3.5 h-3.5 text-teal-700 shrink-0" />
        In Review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
      Open
    </span>
  );
}
