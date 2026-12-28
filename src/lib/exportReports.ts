import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  ApprovedContribution,
  AuditLog,
  ContributionRequest,
  Member,
  MIN_MONTHLY_CONTRIBUTION,
  MonthlyMemberStatus,
  PROJECT_CLASS,
  PROJECT_MONTHS,
  PROJECT_NAME,
  PROJECT_TAGLINE,
  formatDateOnly,
  formatDateTime,
  formatMonthLabel,
  formatRwf,
} from '../types/futurevault';

export interface FinancialReportPayload {
  selectedMonth: string;
  generatedBy: string;
  generatedRole: string;
  totalApprovedBalance: number;
  members: Member[];
  requests: ContributionRequest[];
  approvedContributions: ApprovedContribution[];
  monthStatuses: MonthlyMemberStatus[];
  auditLogs: AuditLog[];
}

function getMonthlyTotals(approved: ApprovedContribution[]) {
  return PROJECT_MONTHS.map((monthKey) => {
    const items = approved.filter((c) => c.contributionMonth === monthKey);
    const total = items.reduce((sum, item) => sum + item.amountRwf, 0);
    return {
      monthKey,
      monthLabel: formatMonthLabel(monthKey),
      count: items.length,
      total,
    };
  });
}

function getAnnualTotals(approved: ApprovedContribution[]) {
  return ['2027', '2028'].map((year) => {
    const items = approved.filter((c) => c.contributionMonth.startsWith(year));
    const total = items.reduce((sum, item) => sum + item.amountRwf, 0);
    return { year, count: items.length, total };
  });
}

export function exportFinancialReportPdf(payload: FinancialReportPayload): void {
  const docPdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = docPdf.internal.pageSize.getWidth();

  // Header band
  docPdf.setFillColor(11, 23, 42); // Navy 900
  docPdf.rect(0, 0, pageWidth, 92, 'F');
  docPdf.setFillColor(184, 134, 45); // Subtle gold seam
  docPdf.rect(0, 92, pageWidth, 3, 'F');

  docPdf.setTextColor(255, 255, 255);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(20);
  docPdf.text(`${PROJECT_NAME} — FINANCIAL REPORT`, 40, 42);

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(10);
  docPdf.setTextColor(203, 213, 225);
  docPdf.text(
    `${PROJECT_CLASS} · ${PROJECT_TAGLINE}`,
    40,
    60
  );
  docPdf.text(
    `Generated: ${formatDateTime(new Date())} by ${payload.generatedBy} (${payload.generatedRole})`,
    40,
    76
  );

  // Executive KPIs
  const pendingTotal = payload.requests
    .filter((r) => r.status === 'PENDING')
    .reduce((s, r) => s + r.amountRwf, 0);
  const rejectedCount = payload.requests.filter((r) => r.status === 'REJECTED').length;
  const paidCount = payload.monthStatuses.filter((m) => m.status === 'PAID').length;
  const partialCount = payload.monthStatuses.filter((m) => m.status === 'PARTIALLY_PAID').length;
  const unpaidCount = payload.monthStatuses.filter((m) => m.status === 'UNPAID').length;

  autoTable(docPdf, {
    startY: 112,
    head: [['Key Financial Metric', 'Value']],
    body: [
      ['Total Approved Collective Contributions', formatRwf(payload.totalApprovedBalance)],
      ['Registered Members', `${payload.members.length} / 45`],
      ['Minimum Monthly Contribution', formatRwf(MIN_MONTHLY_CONTRIBUTION)],
      ['Selected Monitoring Month', formatMonthLabel(payload.selectedMonth)],
      ['Compliance Breakdown (Selected Month)', `${paidCount} Paid · ${partialCount} Partially Paid · ${unpaidCount} Unpaid`],
      ['Pending Requests (Not Counted in Fund)', `${payload.requests.filter((r) => r.status === 'PENDING').length} requests (${formatRwf(pendingTotal)})`],
      ['Rejected Requests', `${rejectedCount} requests`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 6 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 240 } },
  });

  // Annual collections
  const annual = getAnnualTotals(payload.approvedContributions);
  const lastY1 = (docPdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260;
  docPdf.setTextColor(15, 23, 42);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text('Annual Collections Summary (Approved Only)', 40, lastY1 + 24);

  autoTable(docPdf, {
    startY: lastY1 + 32,
    head: [['Year', 'Approved Entries', 'Total Approved (RWF)']],
    body: annual.map((a) => [a.year, String(a.count), formatRwf(a.total)]),
    theme: 'striped',
    headStyles: { fillColor: [11, 23, 42], textColor: 255 },
    styles: { fontSize: 9, cellPadding: 6 },
  });

  // Member compliance for selected month
  const lastY2 = (docPdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 360;
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text(
    `Member Contributions & ${formatMonthLabel(payload.selectedMonth)} Compliance`,
    40,
    lastY2 + 24
  );

  const statusMap = new Map(payload.monthStatuses.map((s) => [s.memberId, s]));
  autoTable(docPdf, {
    startY: lastY2 + 32,
    head: [['#', 'Member Name', 'Total Approved', `${formatMonthLabel(payload.selectedMonth)}`, 'Status']],
    body: payload.members.map((m) => {
      const ms = statusMap.get(m.memberId);
      const monthVal = ms?.approvedTotal ?? 0;
      const statusLabel =
        ms?.status === 'PAID'
          ? 'PAID'
          : ms?.status === 'PARTIALLY_PAID'
            ? 'PARTIALLY PAID'
            : 'UNPAID';
      return [
        String(m.memberNumber).padStart(2, '0'),
        m.fullName,
        formatRwf(m.totalApprovedContributions),
        formatRwf(monthVal),
        statusLabel,
      ];
    }),
    theme: 'striped',
    headStyles: { fillColor: [11, 23, 42], textColor: 255 },
    styles: { fontSize: 8, cellPadding: 4 },
  });

  // Approved ledger on new page if records exist
  if (payload.approvedContributions.length > 0) {
    docPdf.addPage();
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(13);
    docPdf.setTextColor(15, 23, 42);
    docPdf.text('Approved Contributions Ledger', 40, 44);
    autoTable(docPdf, {
      startY: 54,
      head: [['Request ID', 'Member', 'Month', 'Handover Date', 'Amount', 'Approved By']],
      body: payload.approvedContributions.map((c) => [
        c.requestId.slice(0, 14),
        `#${String(c.memberNumber).padStart(2, '0')} ${c.memberName}`,
        formatMonthLabel(c.contributionMonth),
        formatDateOnly(c.handoverDate),
        formatRwf(c.amountRwf),
        c.approvedByName,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [15, 118, 110], textColor: 255 },
      styles: { fontSize: 7.5, cellPadding: 4 },
    });
  }

  // Disclaimer footer on all pages
  const pageCount = docPdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    docPdf.setPage(i);
    docPdf.setFontSize(8);
    docPdf.setTextColor(100, 116, 139);
    docPdf.text(
      `FUTUREVAULT is a financial record-keeping ledger only (no money transfers). Page ${i} of ${pageCount}`,
      40,
      docPdf.internal.pageSize.getHeight() - 24
    );
  }

  docPdf.save(`FUTUREVAULT_${PROJECT_CLASS}_${payload.selectedMonth}.pdf`);
}

export function exportFinancialReportExcel(payload: FinancialReportPayload): void {
  const wb = XLSX.utils.book_new();
  const statusMap = new Map(payload.monthStatuses.map((s) => [s.memberId, s]));

  // Sheet 1: Overview
  const paidCount = payload.monthStatuses.filter((m) => m.status === 'PAID').length;
  const partialCount = payload.monthStatuses.filter((m) => m.status === 'PARTIALLY_PAID').length;
  const unpaidCount = payload.monthStatuses.filter((m) => m.status === 'UNPAID').length;

  const summaryRows = [
    { Metric: 'Project Name', Value: PROJECT_NAME },
    { Metric: 'Class', Value: PROJECT_CLASS },
    { Metric: 'Generated By', Value: `${payload.generatedBy} (${payload.generatedRole})` },
    { Metric: 'Generated At', Value: formatDateTime(new Date()) },
    { Metric: 'Total Approved Collective Contributions (RWF)', Value: payload.totalApprovedBalance },
    { Metric: 'Minimum Monthly Contribution (RWF)', Value: MIN_MONTHLY_CONTRIBUTION },
    { Metric: 'Registered Members', Value: payload.members.length },
    { Metric: 'Selected Monitoring Month', Value: formatMonthLabel(payload.selectedMonth) },
    { Metric: 'Paid Members (Selected Month)', Value: paidCount },
    { Metric: 'Partially Paid Members (Selected Month)', Value: partialCount },
    { Metric: 'Unpaid Members (Selected Month)', Value: unpaidCount },
    { Metric: 'Pending Requests Count', Value: payload.requests.filter((r) => r.status === 'PENDING').length },
    { Metric: 'Rejected Requests Count', Value: payload.requests.filter((r) => r.status === 'REJECTED').length },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

  // Sheet 2: Members Compliance
  const memberRows = payload.members.map((m) => {
    const ms = statusMap.get(m.memberId);
    return {
      MemberNumber: m.memberNumber,
      MemberID: m.memberId,
      FullName: m.fullName,
      Email: m.email,
      AccountStatus: m.accountStatus,
      TotalApprovedRWF: m.totalApprovedContributions,
      SelectedMonth: formatMonthLabel(payload.selectedMonth),
      SelectedMonthApprovedRWF: ms?.approvedTotal ?? 0,
      SelectedMonthStatus:
        ms?.status === 'PAID'
          ? 'PAID'
          : ms?.status === 'PARTIALLY_PAID'
            ? 'PARTIALLY PAID'
            : 'UNPAID',
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(memberRows), 'Members');

  // Sheet 3: Monthly Collections
  const monthlyRows = getMonthlyTotals(payload.approvedContributions).map((m) => ({
    MonthKey: m.monthKey,
    Month: m.monthLabel,
    ApprovedEntries: m.count,
    TotalApprovedRWF: m.total,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(monthlyRows), 'Monthly Collections');

  // Sheet 4: Annual Collections
  const annualRows = getAnnualTotals(payload.approvedContributions).map((a) => ({
    Year: a.year,
    ApprovedEntries: a.count,
    TotalApprovedRWF: a.total,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(annualRows), 'Annual Collections');

  // Sheet 5: Approved Ledger
  const ledgerRows = payload.approvedContributions.map((c) => ({
    RequestID: c.requestId,
    MemberID: c.memberId,
    MemberNumber: c.memberNumber,
    MemberName: c.memberName,
    ContributionMonth: c.contributionMonth,
    HandoverDate: c.handoverDate,
    AmountRWF: c.amountRwf,
    Reference: c.reference,
    Description: c.description,
    ApprovedBy: c.approvedByName,
    ApprovedRole: c.approvedByRole,
    ApprovedAt: formatDateTime(c.approvedAt),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ledgerRows), 'Approved Ledger');

  // Sheet 6: All Requests (Pending + Rejected + Approved)
  const requestRows = payload.requests.map((r) => ({
    RequestID: r.requestId,
    MemberID: r.memberId,
    MemberName: r.memberName,
    ContributionMonth: r.contributionMonth,
    HandoverDate: r.handoverDate,
    AmountRWF: r.amountRwf,
    Status: r.status,
    Reference: r.reference,
    RejectionReason: r.rejectionReason,
    ReviewedBy: r.reviewedByName,
    ReviewedRole: r.reviewedByRole,
    ReviewedAt: r.reviewedAt ? formatDateTime(r.reviewedAt) : '',
    SubmittedAt: formatDateTime(r.createdAt),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(requestRows), 'All Requests');

  // Sheet 7: Audit Logs
  const auditRows = payload.auditLogs.map((l) => ({
    LogID: l.logId,
    Timestamp: formatDateTime(l.createdAt),
    Action: l.action,
    ActorName: l.actorName,
    ActorRole: l.actorRole,
    TargetType: l.targetType,
    TargetID: l.targetId,
    Summary: l.summary,
    Details: l.details,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(auditRows), 'Audit Logs');

  XLSX.writeFile(wb, `FUTUREVAULT_${PROJECT_CLASS}_${payload.selectedMonth}.xlsx`);
}
