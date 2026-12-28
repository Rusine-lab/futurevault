import { useMemo } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ApprovedContribution,
  AuditLog,
  ContributionRequest,
  Member,
  MonthlyMemberStatus,
  PROJECT_MONTHS,
  formatMonthLabel,
  formatRwf,
} from '../../types/futurevault';
import {
  exportFinancialReportExcel,
  exportFinancialReportPdf,
} from '../../lib/exportReports';

interface AdminReportsPanelProps {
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

export function AdminReportsPanel({
  selectedMonth,
  generatedBy,
  generatedRole,
  totalApprovedBalance,
  members,
  requests,
  approvedContributions,
  monthStatuses,
  auditLogs,
}: AdminReportsPanelProps) {
  const reportPayload = {
    selectedMonth,
    generatedBy,
    generatedRole,
    totalApprovedBalance,
    members,
    requests,
    approvedContributions,
    monthStatuses,
    auditLogs,
  };

  const annualTotals = useMemo(() => {
    return ['2027', '2028'].map((year) => {
      const items = approvedContributions.filter((c) => c.contributionMonth.startsWith(year));
      return {
        year,
        count: items.length,
        total: items.reduce((s, c) => s + c.amountRwf, 0),
      };
    });
  }, [approvedContributions]);

  const monthlyTotals = useMemo(() => {
    return PROJECT_MONTHS.map((m) => {
      const items = approvedContributions.filter((c) => c.contributionMonth === m);
      return {
        monthKey: m,
        label: formatMonthLabel(m),
        count: items.length,
        total: items.reduce((s, c) => s + c.amountRwf, 0),
      };
    }).filter((m) => m.total > 0 || m.monthKey.startsWith('2027'));
  }, [approvedContributions]);

  const complianceCounts = useMemo(() => {
    const paid = monthStatuses.filter((s) => s.status === 'PAID').length;
    const partial = monthStatuses.filter((s) => s.status === 'PARTIALLY_PAID').length;
    const unpaid = monthStatuses.filter((s) => s.status === 'UNPAID').length;
    return [
      { name: 'Paid (≥ 2,000)', value: paid, color: '#0f766e' },
      { name: 'Partially Paid', value: partial, color: '#d97706' },
      { name: 'Unpaid (0 RWF)', value: unpaid, color: '#dc2626' },
    ];
  }, [monthStatuses]);

  const pendingRequests = requests.filter((r) => r.status === 'PENDING');
  const rejectedRequests = requests.filter((r) => r.status === 'REJECTED');
  const pendingValue = pendingRequests.reduce((s, r) => s + r.amountRwf, 0);

  return (
    <div className="space-y-6">
      {/* Export Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-navy-900">
            Financial Reports & Official Exports
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All figures derive strictly from Project Manager-approved ledger records. Monitoring month: {formatMonthLabel(selectedMonth)}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => exportFinancialReportPdf(reportPayload)}
            className="inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => exportFinancialReportExcel(reportPayload)}
            className="inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel (.xlsx)
          </button>
        </div>
      </section>

      {/* Summary KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Approved Contributions</div>
          <div className="font-mono text-2xl font-semibold text-teal-800 tabular-nums mt-2">
            {formatRwf(totalApprovedBalance)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{approvedContributions.length} approved entries</div>
        </div>
        {annualTotals.map((a) => (
          <div key={a.year} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">{a.year} Annual Collections</div>
            <div className="font-mono text-2xl font-semibold text-navy-900 tabular-nums mt-2">
              {formatRwf(a.total)}
            </div>
            <div className="text-xs text-slate-500 mt-1">{a.count} approved entries</div>
          </div>
        ))}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Excluded Requests</div>
          <div className="font-mono text-lg font-semibold text-amber-800 tabular-nums mt-2">
            {pendingRequests.length} pending · {rejectedRequests.length} rejected
          </div>
          <div className="text-xs text-slate-500 mt-1">{formatRwf(pendingValue)} awaiting review</div>
        </div>
      </section>

      {/* Charts Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h3 className="font-display text-base font-semibold text-navy-900 mb-1">
            Monthly Approved Collections
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Totals verified per contribution month (RWF)
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTotals} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                  tickFormatter={(v: string) => v.split(' ')[0]}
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
                <Bar dataKey="total" fill="#0b172a" radius={[4, 4, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h3 className="font-display text-base font-semibold text-navy-900 mb-1">
            Payment Compliance — {formatMonthLabel(selectedMonth)}
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Distribution across {members.length} registered members
          </p>
          <div className="h-64 w-full">
            {members.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Register members to populate compliance statistics.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={complianceCounts}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {complianceCounts.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b172a',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Contributions per Member Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-semibold text-navy-900">
            Cumulative Contributions per Member
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            All-time approved totals across January 2027 – December 2028
          </p>
        </div>
        {members.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            No registered members yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600 sticky top-0">
                <tr>
                  <th className="py-2.5 px-4">#</th>
                  <th className="py-2.5 px-4">Member Name</th>
                  <th className="py-2.5 px-4 text-right">Approved Total</th>
                  <th className="py-2.5 px-4 text-right">Share of Fund</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...members]
                  .sort((a, b) => b.totalApprovedContributions - a.totalApprovedContributions)
                  .map((m) => {
                    const share =
                      totalApprovedBalance > 0
                        ? ((m.totalApprovedContributions / totalApprovedBalance) * 100).toFixed(1)
                        : '0.0';
                    return (
                      <tr key={m.memberId} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                          {String(m.memberNumber).padStart(2, '0')}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-navy-900">{m.fullName}</td>
                        <td className="py-2.5 px-4 font-mono font-semibold text-teal-800 text-right tabular-nums">
                          {formatRwf(m.totalApprovedContributions)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-600 text-right tabular-nums">
                          {share}%
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
