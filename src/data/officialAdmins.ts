import { AdminRole, AdminSlotId, formatMemberId } from '../types/futurevault';

export interface OfficialAdminEntry {
  adminNumber: number;
  slotId: AdminSlotId;
  role: AdminRole;
  fullName: string;
  memberNumber: number;
  memberId: string;
}

export const OFFICIAL_ADMINS: OfficialAdminEntry[] = [
  {
    adminNumber: 1,
    slotId: 'slot_pm',
    role: 'Project Manager',
    fullName: 'IRIHO Kennedy Kenny',
    memberNumber: 43,
    memberId: formatMemberId(43),
  },
  {
    adminNumber: 2,
    slotId: 'slot_apm',
    role: 'Assistant Project Manager',
    fullName: 'IRAKIZA Adonis',
    memberNumber: 7,
    memberId: formatMemberId(7),
  },
  {
    adminNumber: 3,
    slotId: 'slot_secretary',
    role: 'Secretary',
    fullName: 'URUKUNDO Paisible',
    memberNumber: 1,
    memberId: formatMemberId(1),
  },
  {
    adminNumber: 4,
    slotId: 'slot_dean_finance',
    role: 'Dean of Finance',
    fullName: 'IYIZIRE Nsanze Gabriella',
    memberNumber: 3,
    memberId: formatMemberId(3),
  },
  {
    adminNumber: 5,
    slotId: 'slot_auditor',
    role: 'Financial Auditor',
    fullName: 'SHYAKA Sam Kelly',
    memberNumber: 15,
    memberId: formatMemberId(15),
  },
];

function canonicalKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');
}

const ADMIN_BY_KEY = new Map<string, OfficialAdminEntry>(
  OFFICIAL_ADMINS.map((entry) => [canonicalKey(entry.fullName), entry])
);

const ADMIN_BY_SLOT = new Map<AdminSlotId, OfficialAdminEntry>(
  OFFICIAL_ADMINS.map((entry) => [entry.slotId, entry])
);

const ADMIN_BY_MEMBER_ID = new Map<string, OfficialAdminEntry>(
  OFFICIAL_ADMINS.map((entry) => [entry.memberId, entry])
);

export function findOfficialAdminMatch(inputName: string): OfficialAdminEntry | null {
  const key = canonicalKey(inputName);
  if (!key) return null;
  return ADMIN_BY_KEY.get(key) || null;
}

export function getOfficialAdminBySlot(slotId: AdminSlotId): OfficialAdminEntry | null {
  return ADMIN_BY_SLOT.get(slotId) || null;
}

export function getOfficialAdminByMemberId(memberId: string): OfficialAdminEntry | null {
  return ADMIN_BY_MEMBER_ID.get(memberId) || null;
}

export function isNameAuthorizedForSlot(inputName: string, slotId: AdminSlotId): boolean {
  const expected = ADMIN_BY_SLOT.get(slotId);
  if (!expected) return false;
  return canonicalKey(inputName) === canonicalKey(expected.fullName);
}
