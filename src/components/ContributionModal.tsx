import React, { useState } from 'react';
import { X, AlertCircle, ShieldAlert } from 'lucide-react';
import {
  MIN_MONTHLY_CONTRIBUTION,
  PROJECT_MONTHS,
  formatMonthLabel,
  formatRwf,
} from '../types/futurevault';

interface ContributionModalProps {
  open: boolean;
  onClose: () => void;
  defaultMonth: string;
  currentMonthApprovedTotal: number;
  onSubmit: (data: {
    amountRwf: number;
    contributionMonth: string;
    handoverDate: string;
    reference: string;
    description: string;
  }) => Promise<void>;
}

export function ContributionModal({
  open,
  onClose,
  defaultMonth,
  currentMonthApprovedTotal,
  onSubmit,
}: ContributionModalProps) {
  const [amount, setAmount] = useState<string>('2000');
  const [month, setMonth] = useState<string>(defaultMonth);
  const [handoverDate, setHandoverDate] = useState<string>(
    defaultMonth.startsWith('2027') || defaultMonth.startsWith('2028')
      ? `${defaultMonth}-14`
      : '2027-01-14'
  );
  const [reference, setReference] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const numericAmount = Number(amount);
  const remainingAfterThis =
    Number.isFinite(numericAmount) && numericAmount > 0 && month === defaultMonth
      ? Math.max(0, MIN_MONTHLY_CONTRIBUTION - (currentMonthApprovedTotal + numericAmount))
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid amount greater than 0 RWF.');
      return;
    }
    if (numericAmount > 50000000) {
      setError('Amount exceeds the maximum single entry limit of 50,000,000 RWF.');
      return;
    }
    if (!handoverDate) {
      setError('Select the date the money was handed over.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        amountRwf: Math.round(numericAmount),
        contributionMonth: month,
        handoverDate,
        reference,
        description,
      });
      setAmount('2000');
      setReference('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit contribution request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-contribution-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div>
            <h2
              id="submit-contribution-title"
              className="font-display text-lg font-bold text-navy-900"
            >
              Submit Contribution Request
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Record money already handed over outside the platform. Pending until approved by the Project Manager.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-500 hover:text-navy-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="contrib-amount" className="block text-xs font-medium text-slate-700 mb-1.5">
                Contribution Amount (RWF)
              </label>
              <input
                id="contrib-amount"
                type="number"
                min={1}
                step={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-10 px-3 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Min. monthly goal: {formatRwf(MIN_MONTHLY_CONTRIBUTION)} (partial or higher amounts accepted)
              </p>
            </div>

            <div>
              <label htmlFor="contrib-month" className="block text-xs font-medium text-slate-700 mb-1.5">
                Contribution Month
              </label>
              <select
                id="contrib-month"
                value={month}
                onChange={(e) => {
                  const next = e.target.value;
                  setMonth(next);
                  setHandoverDate(`${next}-14`);
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              >
                {PROJECT_MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {remainingAfterThis !== null && numericAmount > 0 && (
            <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              {remainingAfterThis === 0 ? (
                <span>
                  Once approved, your {formatMonthLabel(month)} total reaches{' '}
                  <strong className="font-mono text-teal-800">
                    {formatRwf(currentMonthApprovedTotal + numericAmount)}
                  </strong>{' '}
                  — marked <strong className="text-teal-800">Paid</strong>.
                </span>
              ) : (
                <span>
                  Once approved, your {formatMonthLabel(month)} total becomes{' '}
                  <strong className="font-mono text-amber-800">
                    {formatRwf(currentMonthApprovedTotal + numericAmount)}
                  </strong>{' '}
                  (<strong className="text-amber-800">Partially Paid</strong>;{' '}
                  <span className="font-mono">{formatRwf(remainingAfterThis)}</span> remaining to reach minimum).
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="contrib-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                Date Money Was Handed Over
              </label>
              <input
                id="contrib-date"
                type="date"
                required
                min="2026-01-01"
                max="2029-12-31"
                value={handoverDate}
                onChange={(e) => setHandoverDate(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>

            <div>
              <label htmlFor="contrib-ref" className="block text-xs font-medium text-slate-700 mb-1.5">
                Reference (Optional)
              </label>
              <input
                id="contrib-ref"
                type="text"
                maxLength={120}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g., CASH-03 or Receipt #"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="contrib-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
              Description / Notes (Optional)
            </label>
            <textarea
              id="contrib-desc"
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., First installment handed over to class representative"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 resize-none"
            />
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Submitting this form does <strong>not</strong> transfer money or increase the FUTUREVAULT balance until the Project Manager independently confirms receipt and approves it.
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-navy-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
