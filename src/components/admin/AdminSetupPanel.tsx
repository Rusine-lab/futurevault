import React, { useState } from 'react';
import { ShieldCheck, UserPlus, Upload, AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import {
  ADMIN_SLOTS,
  Administrator,
  AdminRole,
  AdminSlotId,
  EMAIL_REGEX,
  MAX_MEMBERS,
  Member,
  formatMemberId,
} from '../../types/futurevault';
import { AccountStatusText } from '../StatusText';
import { getOfficialAdminBySlot } from '../../data/officialAdmins';

interface AdminSetupPanelProps {
  isProjectManager: boolean;
  administrators: Administrator[];
  members: Member[];
  onSaveAdminSlot: (slotId: AdminSlotId, role: AdminRole, fullName: string, email: string) => Promise<void>;
  onRegisterMember: (data: {
    memberNumber: number;
    fullName: string;
    email: string;
    phone?: string;
  }) => Promise<void>;
  onBulkImportMembers: (
    rows: { memberNumber: number; fullName: string; email: string; phone?: string }[]
  ) => Promise<number>;
}

export function AdminSetupPanel({
  isProjectManager,
  administrators,
  members,
  onSaveAdminSlot,
  onRegisterMember,
  onBulkImportMembers,
}: AdminSetupPanelProps) {
  const [editingSlot, setEditingSlot] = useState<AdminSlotId | null>(null);
  const [slotName, setSlotName] = useState('');
  const [slotEmail, setSlotEmail] = useState('');
  const [busySlot, setBusySlot] = useState(false);

  const [memberNum, setMemberNum] = useState<string>(String(Math.min(MAX_MEMBERS, members.length + 1)));
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [busyMember, setBusyMember] = useState(false);

  const [csvText, setCsvText] = useState('');
  const [busyBulk, setBusyBulk] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const adminBySlot = new Map(administrators.map((a) => [a.slotId, a]));

  const startEditSlot = (slotId: AdminSlotId) => {
    const existing = adminBySlot.get(slotId);
    setEditingSlot(slotId);
    setSlotName(existing?.fullName || '');
    setSlotEmail(existing?.email || '');
    setFeedback(null);
  };

  const submitSlot = async (slotId: AdminSlotId, role: AdminRole) => {
    setFeedback(null);
    if (!slotName.trim() || !EMAIL_REGEX.test(slotEmail.trim().toLowerCase())) {
      setFeedback({ type: 'err', text: 'Enter a valid full name and email address.' });
      return;
    }
    setBusySlot(true);
    try {
      await onSaveAdminSlot(slotId, role, slotName.trim(), slotEmail.trim().toLowerCase());
      setEditingSlot(null);
      setFeedback({ type: 'ok', text: `${role} seat updated and logged to audit trail.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save seat.' });
    } finally {
      setBusySlot(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const num = Number(memberNum);
    if (!Number.isInteger(num) || num < 1 || num > MAX_MEMBERS) {
      setFeedback({ type: 'err', text: `Member number must be between 1 and ${MAX_MEMBERS}.` });
      return;
    }
    if (!memberName.trim() || !EMAIL_REGEX.test(memberEmail.trim().toLowerCase())) {
      setFeedback({ type: 'err', text: 'Enter a valid full name and authorized email address.' });
      return;
    }
    setBusyMember(true);
    try {
      await onRegisterMember({
        memberNumber: num,
        fullName: memberName.trim(),
        email: memberEmail.trim().toLowerCase(),
        phone: memberPhone.trim(),
      });
      setMemberName('');
      setMemberEmail('');
      setMemberPhone('');
      setMemberNum(String(Math.min(MAX_MEMBERS, num + 1)));
      setFeedback({ type: 'ok', text: `Member ${formatMemberId(num)} saved successfully.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save member.' });
    } finally {
      setBusyMember(false);
    }
  };

  const handleBulkImport = async () => {
    setFeedback(null);
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setFeedback({ type: 'err', text: 'Paste one member per line: MemberNumber, FullName, Email, Phone (optional).' });
      return;
    }
    const parsed: { memberNumber: number; fullName: string; email: string; phone?: string }[] = [];
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split(',').map((p) => p.trim());
      if (parts.length < 3) {
        setFeedback({ type: 'err', text: `Line ${i + 1} is incomplete. Expected: Number, FullName, Email[, Phone]` });
        return;
      }
      const num = Number(parts[0]);
      if (!Number.isInteger(num) || num < 1 || num > MAX_MEMBERS) {
        setFeedback({ type: 'err', text: `Line ${i + 1}: Member number must be 1–45.` });
        return;
      }
      if (!EMAIL_REGEX.test(parts[2].toLowerCase())) {
        setFeedback({ type: 'err', text: `Line ${i + 1}: Invalid email "${parts[2]}".` });
        return;
      }
      parsed.push({
        memberNumber: num,
        fullName: parts[1],
        email: parts[2].toLowerCase(),
        phone: parts[3] || '',
      });
    }

    setBusyBulk(true);
    try {
      const count = await onBulkImportMembers(parsed);
      setCsvText('');
      setFeedback({ type: 'ok', text: `Imported ${count} member records into the S5MS2A roster.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Bulk import failed.' });
    } finally {
      setBusyBulk(false);
    }
  };

  return (
    <div className="space-y-6">
      {!isProjectManager && (
        <div className="flex items-start gap-3 p-4 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed">
          <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
          <span>
            <strong>View-Only Access:</strong> You can inspect the five administrator seats and roster configuration below. Only the <strong>Project Manager</strong> can add or update administrator and member accounts.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2.5 p-3.5 rounded-lg text-xs border ${
            feedback.type === 'ok'
              ? 'bg-teal-50 border-teal-200 text-teal-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Five Fixed Administrator Seats */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-navy-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              Five Authorized Administrator Roles
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Strictly limited to 5 positions. Only the Project Manager holds approval and rejection authority.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-600 tabular-nums shrink-0">
            {administrators.length} / 5 Assigned
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {ADMIN_SLOTS.map((slot) => {
            const assigned = adminBySlot.get(slot.slotId);
            const isEditing = editingSlot === slot.slotId;
            return (
              <div key={slot.slotId} className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="min-w-0 max-w-xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-semibold text-navy-900">
                      {slot.role}
                    </span>
                    {slot.role === 'Project Manager' && (
                      <span className="text-[11px] font-semibold text-gold-600">
                        · Exclusive Approval Authority
                      </span>
                    )}
                    {assigned && <AccountStatusText status={assigned.status} />}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{slot.description}</p>
                  {getOfficialAdminBySlot(slot.slotId) && (
                    <div className="text-[11px] text-teal-800 font-medium mt-1">
                      Authorized official: {getOfficialAdminBySlot(slot.slotId)?.fullName} ({getOfficialAdminBySlot(slot.slotId)?.memberId})
                    </div>
                  )}
                  {!isEditing && assigned && (
                    <div className="text-xs text-slate-700 mt-2">
                      <span className="font-medium text-navy-900">{assigned.fullName}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="font-mono">
                        {assigned.email && assigned.phone
                          ? `${assigned.email} · ${assigned.phone}`
                          : assigned.email || assigned.phone || '—'}
                      </span>
                    </div>
                  )}
                  {!isEditing && !assigned && (
                    <div className="text-xs text-amber-800 mt-2">Seat unassigned — appoint any member from the Members tab or assign by email here.</div>
                  )}
                </div>

                {isProjectManager && !isEditing && (
                  <button
                    type="button"
                    onClick={() => startEditSlot(slot.slotId)}
                    className="h-9 px-3.5 text-xs font-medium text-navy-900 bg-white border border-slate-300 rounded-lg hover:border-teal-600 hover:text-teal-800 transition-colors shrink-0 self-start md:self-center whitespace-nowrap"
                  >
                    {assigned ? 'Update Seat' : 'Assign Seat'}
                  </button>
                )}

                {isProjectManager && isEditing && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full md:w-auto">
                    <input
                      type="text"
                      placeholder="Full name"
                      value={slotName}
                      onChange={(e) => setSlotName(e.target.value)}
                      className="h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <input
                      type="email"
                      placeholder="Authorized Google email"
                      value={slotEmail}
                      onChange={(e) => setSlotEmail(e.target.value)}
                      className="h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busySlot}
                        onClick={() => submitSlot(slot.slotId, slot.role)}
                        className="h-9 px-3.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSlot(null)}
                        className="h-9 px-3 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Member Registration Forms (PM only) */}
      {isProjectManager && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-base font-semibold text-navy-900 flex items-center gap-2 mb-1">
              <UserPlus className="w-4 h-4 text-teal-700" />
              Register or Update Member (M01–M45)
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Registered members can sign in with their matching verified Google email address. Currently {members.length} / 45 slots filled.
            </p>
            <form onSubmit={handleAddMember} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Number (1–45)</label>
                  <input
                    type="number"
                    min={1}
                    max={45}
                    required
                    value={memberNum}
                    onChange={(e) => setMemberNum(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Actual S5MS2A member name"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Authorized Email</label>
                  <input
                    type="email"
                    required
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="member@gmail.com"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone (Optional)</label>
                  <input
                    type="text"
                    maxLength={32}
                    value={memberPhone}
                    onChange={(e) => setMemberPhone(e.target.value)}
                    placeholder="+250 ..."
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyMember}
                className="inline-flex items-center justify-center gap-2 h-9 px-4 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 disabled:opacity-60 transition-colors"
              >
                {busyMember ? 'Saving...' : 'Save Member Record'}
              </button>
            </form>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-base font-semibold text-navy-900 flex items-center gap-2 mb-1">
              <Upload className="w-4 h-4 text-teal-700" />
              Bulk CSV Onboarding (Up to 45 Members)
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              Paste one member per line: <span className="font-mono">Number, FullName, Email, Phone</span>
            </p>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'1, First Member Name, member01@gmail.com, +250780000001\n2, Second Member Name, member02@gmail.com,'}
              className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-none mb-3"
            />
            <button
              type="button"
              disabled={busyBulk}
              onClick={handleBulkImport}
              className="inline-flex items-center justify-center gap-2 h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              {busyBulk ? 'Importing...' : 'Import Member List'}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
