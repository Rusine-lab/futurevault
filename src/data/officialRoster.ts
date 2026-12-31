import { formatMemberId } from '../types/futurevault';

export interface OfficialRosterEntry {
  memberNumber: number;
  memberId: string;
  fullName: string;
}

const RAW_ROSTER_NAMES: string[] = [
  'URUKUNDO Paisible',
  'GASARO Queen',
  'IYIZIRE Nsanze Gabriella',
  'HABUMUGISHA Aurely Fischery',
  'AHISHAKIYE Hope Mary',
  'IRANEZEZA Beni Bella',
  'IRAKIZA Adonis',
  'NZARAMBA Mukunde Bonnete',
  'SHIMA Hirwa Eunice',
  'SHAMI Winner Igor',
  'INEZA Bruce',
  'INEZA Gabriella',
  'MUSENGAMANA Aurelien',
  'IYAREMYE Ishimwe Faylin',
  'SHYAKA Sam Kelly',
  'IMPANO Jean Luc',
  'NIYOGISUBIZO Eric',
  'MANZI Kenny',
  'ISIMBI Sereine',
  'GATO Mark',
  'NIYONAGIZE Valens',
  'INGABIRE Pauline',
  'IBYIMANIKORA Kelvin',
  'GASARO Elvira Liannah',
  'KANTENGWA Annah',
  'BIRORI Muhirwa Raymond',
  'IGANZE Maxime',
  'HABUMUGISHA Alliance Lucky',
  'MUGISHA Brivael Junior',
  'NDUWAMUNGU Ingabire Blessing',
  'MUNEZERO Frank',
  'INEZA Nzeyimana Ella Berrynice',
  'IGIRANEZA Joshua',
  'MWIZERWA David',
  'DUKUZIMANA Rachel',
  'INEZA Yvannah Jessy',
  'MICOMYIZA James',
  'GANZA Hirwa Joel',
  'MUCYO Ndoli Elissa',
  'ISHIMWE Bella Roger',
  'HIRWA Uwayo Aime Salvi Patrick',
  'KAMUGISHA Adeline Ruth',
  'IRIHO Kennedy Kenny',
  'HIRWA Faith Brian',
  'HABINSHUTI Queen Audace',
];

export const OFFICIAL_ROSTER: OfficialRosterEntry[] = RAW_ROSTER_NAMES.map(
  (fullName, idx) => ({
    memberNumber: idx + 1,
    memberId: formatMemberId(idx + 1),
    fullName,
  })
);

function normalizeTokens(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Computes a canonical order-insensitive signature of a full name
 * (e.g. "Paisible Urukundo" and "URUKUNDO Paisible" produce the same key).
 */
function canonicalNameKey(name: string): string {
  return normalizeTokens(name).sort().join(' ');
}

const ROSTER_BY_KEY = new Map<string, OfficialRosterEntry>(
  OFFICIAL_ROSTER.map((entry) => [canonicalNameKey(entry.fullName), entry])
);

/**
 * Matches a user-supplied full name strictly against the official 45-member
 * Class S5MS2A roster. Case-insensitive, whitespace-insensitive, accent-insensitive,
 * and word-order-insensitive — requires all name words to match exactly.
 */
export function findOfficialRosterMatch(inputName: string): OfficialRosterEntry | null {
  const key = canonicalNameKey(inputName);
  if (!key) return null;
  return ROSTER_BY_KEY.get(key) || null;
}
