import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { findOfficialRosterMatch } from '../data/officialRoster';
import { getOfficialAdminBySlot, isNameAuthorizedForSlot } from '../data/officialAdmins';
import {
  ActiveSession,
  ADMIN_SLOTS,
  Administrator,
  AdminRole,
  AdminRequest,
  AdminRequestCategory,
  AdminRequestStatus,
  AdminSlotId,
  AppNotification,
  ApprovedContribution,
  AuditLog,
  BOOTSTRAPPED_PM_EMAIL,
  ContributionRequest,
  EMAIL_REGEX,
  MAX_ADMINS,
  MAX_MEMBERS,
  MEMBER_ID_REGEX,
  MIN_MONTHLY_CONTRIBUTION,
  MONTH_KEY_REGEX,
  Member,
  MonthlyMemberStatus,
  MonthlySummary,
  PROJECT_CLASS,
  PROJECT_END_MONTH,
  PROJECT_NAME,
  PROJECT_START_MONTH,
  PROJECT_TAGLINE,
  ProjectSettings,
  RegistrationStatus,
  SignupRequest,
  computePaymentStatus,
  formatMemberId,
  formatRwf,
} from '../types/futurevault';

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const secs = (val as { seconds: number }).seconds;
    return new Date(secs * 1000).toISOString();
  }
  return new Date().toISOString();
}

function makeUniqueId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${rand}`;
}

export interface SessionResolutionResult {
  session: ActiveSession | null;
  pendingSignup?: SignupRequest | null;
  error?: string;
}

/**
 * Public non-PII check of how many of the 45 Class S5MS2A slots are filled.
 */
export async function fetchRegistrationStatus(): Promise<RegistrationStatus> {
  try {
    const snap = await getDoc(doc(db, 'registration_status', 'current'));
    if (!snap.exists()) {
      return {
        registeredCount: 0,
        maxMembers: MAX_MEMBERS,
        isOpen: false,
        updatedAt: '',
      };
    }
    const d = snap.data();
    const count = Number(d.registeredCount || 0);
    return {
      registeredCount: count,
      maxMembers: MAX_MEMBERS,
      isOpen: Boolean(d.isOpen) && count < MAX_MEMBERS,
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch {
    return {
      registeredCount: 0,
      maxMembers: MAX_MEMBERS,
      isOpen: false,
      updatedAt: '',
    };
  }
}

export async function fetchMySignupRequest(uid: string): Promise<SignupRequest | null> {
  try {
    const snap = await getDoc(doc(db, 'signup_requests', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ...(d as Omit<SignupRequest, 'reviewedAt' | 'createdAt' | 'updatedAt'>),
      reviewedAt: d.reviewedAt ? toIsoString(d.reviewedAt) : null,
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch {
    return null;
  }
}

/**
 * Resolves a verified Firebase Auth user against live Firestore authorization collections:
 * 1. Bootstrapped Project Manager email (initializes project_settings, registration_status, slot_pm)
 * 2. Active/Invited Administrator seat in /administrators
 * 3. Active/Invited Member record in /members (M01..M45)
 * 4. Pending/Rejected sign-up request in /signup_requests
 * Otherwise returns unauthorized error.
 */
export async function resolveAuthorizedSession(
  user: User,
  preferredAccountType: 'MEMBER' | 'ADMIN'
): Promise<SessionResolutionResult> {
  const email = (user.email || '').trim().toLowerCase();
  const phone = (user.phoneNumber || '').trim().slice(0, 32);
  const hasVerifiedEmail = Boolean(email && user.emailVerified);

  if (!email && !phone) {
    return {
      session: null,
      error: 'Please sign in with a valid email address, Google account, or phone number.',
    };
  }

  const displayName = (user.displayName || (email ? email.split('@')[0] : phone)).trim().slice(0, 120);

  // 0. If signing in through the Member Account portal, always prioritize personal Member account
  //    so administrators ALSO get their own Member Dashboard to submit personal contributions!
  if (preferredAccountType === 'MEMBER') {
    try {
      const memberIndexSnap = await getDoc(doc(db, 'member_uids', user.uid));
      if (memberIndexSnap.exists()) {
        const data = memberIndexSnap.data();
        if (data.status !== 'ACTIVE') {
          return { session: null, error: 'This member account is currently suspended.' };
        }
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid: user.uid,
            email: data.email || '',
            phone: data.phone || phone || '',
            fullName: data.fullName,
            accountType: 'MEMBER',
            linkedMemberId: data.memberId,
            linkedMemberNumber: data.memberNumber,
            status: 'ACTIVE',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return {
          session: {
            uid: user.uid,
            email: data.email || '',
            phone: data.phone || phone || '',
            fullName: data.fullName,
            accountType: 'MEMBER',
            memberId: data.memberId,
            memberNumber: data.memberNumber,
          },
        };
      }
    } catch {
      // Fall through to invitation lookup
    }

    if (hasVerifiedEmail) {
      try {
        const memberQuery = query(
          collection(db, 'members'),
          where('email', '==', email),
          limit(1)
        );
        const memberRes = await getDocs(memberQuery);
        if (!memberRes.empty) {
          const member = memberRes.docs[0].data();
          if (member.accountStatus === 'SUSPENDED') {
            return { session: null, error: 'Your member account has been suspended by the Project Manager.' };
          }
          const batch = writeBatch(db);
          batch.set(doc(db, 'member_uids', user.uid), {
            uid: user.uid,
            memberId: member.memberId,
            memberNumber: member.memberNumber,
            email,
            phone: member.phone || '',
            fullName: member.fullName,
            status: 'ACTIVE',
            updatedAt: serverTimestamp(),
          });
          if (member.accountStatus === 'INVITED') {
            batch.update(doc(db, 'members', member.memberId), {
              uid: user.uid,
              accountStatus: 'ACTIVE',
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          return {
            session: {
              uid: user.uid,
              email,
              phone: member.phone || '',
              fullName: member.fullName,
              accountType: 'MEMBER',
              memberId: member.memberId,
              memberNumber: member.memberNumber,
            },
          };
        }
      } catch {
        // Fall through
      }
    }

    return {
      session: null,
      error:
        'No personal member account is linked to these credentials yet. Switch to "Sign Up" and enter your official name from the Class S5MS2A 45-member list (even administrators must link a member slot to submit contributions).',
    };
  }

  // 1. Bootstrapped Project Manager (STRICTLY requires verified email AND Administrator portal)
  if (hasVerifiedEmail && email === BOOTSTRAPPED_PM_EMAIL.toLowerCase()) {
    try {
      const settingsRef = doc(db, 'project_settings', 'current');
      const settingsSnap = await getDoc(settingsRef);
      let currentRegisteredCount = 0;

      if (!settingsSnap.exists()) {
        await setDoc(settingsRef, {
          projectName: PROJECT_NAME,
          className: PROJECT_CLASS,
          tagline: PROJECT_TAGLINE,
          startMonth: PROJECT_START_MONTH,
          endMonth: PROJECT_END_MONTH,
          minimumMonthlyContribution: MIN_MONTHLY_CONTRIBUTION,
          currency: 'RWF',
          maxMembers: MAX_MEMBERS,
          maxAdmins: MAX_ADMINS,
          totalApprovedBalance: 0,
          totalApprovedCount: 0,
          totalRegisteredMembers: 0,
          initialized: true,
          updatedAt: serverTimestamp(),
          updatedByUid: user.uid,
        });
      } else {
        currentRegisteredCount = Number(settingsSnap.data().totalRegisteredMembers || 0);
      }

      // Ensure public registration_status/current exists and mirrors member count
      const regRef = doc(db, 'registration_status', 'current');
      const regSnap = await getDoc(regRef);
      if (!regSnap.exists()) {
        const safeCount = Math.min(MAX_MEMBERS, Math.max(0, currentRegisteredCount));
        await setDoc(regRef, {
          registeredCount: safeCount,
          maxMembers: MAX_MEMBERS,
          isOpen: safeCount < MAX_MEMBERS,
          updatedAt: serverTimestamp(),
        });
      }

      const pmSlotRef = doc(db, 'administrators', 'slot_pm');
      const pmSlotSnap = await getDoc(pmSlotRef);
      if (!pmSlotSnap.exists()) {
        await setDoc(pmSlotRef, {
          slotId: 'slot_pm',
          role: 'Project Manager',
          fullName: 'IRIHO Kennedy Kenny',
          email,
          uid: user.uid,
          status: 'ACTIVE',
          assignedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (pmSlotSnap.data().uid !== user.uid) {
        await updateDoc(pmSlotRef, {
          uid: user.uid,
          status: 'ACTIVE',
          assignedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      const adminIndexRef = doc(db, 'admin_uids', user.uid);
      const adminIndexSnap = await getDoc(adminIndexRef);
      if (!adminIndexSnap.exists()) {
        await setDoc(adminIndexRef, {
          uid: user.uid,
          slotId: 'slot_pm',
          role: 'Project Manager',
          email,
          fullName: pmSlotSnap.exists() ? pmSlotSnap.data().fullName : displayName,
          status: 'ACTIVE',
          updatedAt: serverTimestamp(),
        });
      }

      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          email,
          fullName: pmSlotSnap.exists() ? pmSlotSnap.data().fullName : displayName,
          accountType: 'ADMIN',
          linkedAdminRole: 'Project Manager',
          status: 'ACTIVE',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        session: {
          uid: user.uid,
          email,
          fullName: pmSlotSnap.exists() ? pmSlotSnap.data().fullName : displayName,
          accountType: 'ADMIN',
          adminRole: 'Project Manager',
          slotId: 'slot_pm',
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'project_settings/current');
    }
  }

  // 2. Check existing admin_uids index (works for BOTH verified-email and PM-appointed phone admins)
  try {
    const adminIndexSnap = await getDoc(doc(db, 'admin_uids', user.uid));
    if (adminIndexSnap.exists()) {
      const data = adminIndexSnap.data();
      if (data.status !== 'ACTIVE') {
        return { session: null, error: 'This administrator account is currently suspended.' };
      }
      return {
        session: {
          uid: user.uid,
          email: data.email || '',
          phone: data.phone || phone || '',
          fullName: data.fullName,
          accountType: 'ADMIN',
          adminRole: data.role as AdminRole,
          slotId: data.slotId as AdminSlotId,
        },
      };
    }
  } catch {
    // Proceed to check invitations
  }

  // 3. Check invited administrator slot by verified email ONLY
  if (hasVerifiedEmail) {
    try {
      const adminQuery = query(
        collection(db, 'administrators'),
        where('email', '==', email),
        limit(1)
      );
      const adminRes = await getDocs(adminQuery);
      if (!adminRes.empty) {
        const slotDoc = adminRes.docs[0];
        const slot = slotDoc.data();
        if (slot.status === 'SUSPENDED') {
          return { session: null, error: 'This administrator seat has been suspended.' };
        }
        const batch = writeBatch(db);
        batch.set(doc(db, 'admin_uids', user.uid), {
          uid: user.uid,
          slotId: slot.slotId,
          role: slot.role,
          email,
          phone: slot.phone || '',
          fullName: slot.fullName,
          status: 'ACTIVE',
          updatedAt: serverTimestamp(),
        });
        if (slot.status === 'INVITED') {
          batch.update(doc(db, 'administrators', slot.slotId), {
            uid: user.uid,
            status: 'ACTIVE',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();

        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid: user.uid,
            email,
            phone: slot.phone || '',
            fullName: slot.fullName,
            accountType: 'ADMIN',
            linkedAdminRole: slot.role,
            status: 'ACTIVE',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        return {
          session: {
            uid: user.uid,
            email,
            phone: slot.phone || '',
            fullName: slot.fullName,
            accountType: 'ADMIN',
            adminRole: slot.role as AdminRole,
            slotId: slot.slotId as AdminSlotId,
          },
        };
      }
    } catch {
      // Fall through to member lookup
    }
  }

  if (preferredAccountType === 'ADMIN') {
    return {
      session: null,
      error:
        'This account is not assigned to any of the five FUTUREVAULT administrator roles. Only the Project Manager can appoint administrators.',
    };
  }

  // 4. Check existing member_uids index (works for Google, Email/Password, and Phone Auth)
  try {
    const memberIndexSnap = await getDoc(doc(db, 'member_uids', user.uid));
    if (memberIndexSnap.exists()) {
      const data = memberIndexSnap.data();
      if (data.status !== 'ACTIVE') {
        return { session: null, error: 'This member account is currently suspended.' };
      }

      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          email: data.email || '',
          phone: data.phone || phone || '',
          fullName: data.fullName,
          accountType: 'MEMBER',
          linkedMemberId: data.memberId,
          linkedMemberNumber: data.memberNumber,
          status: 'ACTIVE',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        session: {
          uid: user.uid,
          email: data.email || '',
          phone: data.phone || phone || '',
          fullName: data.fullName,
          accountType: 'MEMBER',
          memberId: data.memberId,
          memberNumber: data.memberNumber,
        },
      };
    }
  } catch {
    // Fall through to invitation lookup
  }

  // 5. Check invited member slot by verified email
  if (hasVerifiedEmail) {
    try {
      const memberQuery = query(
        collection(db, 'members'),
        where('email', '==', email),
        limit(1)
      );
      const memberRes = await getDocs(memberQuery);
      if (!memberRes.empty) {
        const mDoc = memberRes.docs[0];
        const member = mDoc.data();
        if (member.accountStatus === 'SUSPENDED') {
          return { session: null, error: 'Your member account has been suspended by the Project Manager.' };
        }

        const batch = writeBatch(db);
        batch.set(doc(db, 'member_uids', user.uid), {
          uid: user.uid,
          memberId: member.memberId,
          memberNumber: member.memberNumber,
          email,
          phone: member.phone || '',
          fullName: member.fullName,
          status: 'ACTIVE',
          updatedAt: serverTimestamp(),
        });
        if (member.accountStatus === 'INVITED') {
          batch.update(doc(db, 'members', member.memberId), {
            uid: user.uid,
            accountStatus: 'ACTIVE',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();

        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid: user.uid,
            email,
            phone: member.phone || '',
            fullName: member.fullName,
            accountType: 'MEMBER',
            linkedMemberId: member.memberId,
            linkedMemberNumber: member.memberNumber,
            status: 'ACTIVE',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        return {
          session: {
            uid: user.uid,
            email,
            phone: member.phone || '',
            fullName: member.fullName,
            accountType: 'MEMBER',
            memberId: member.memberId,
            memberNumber: member.memberNumber,
          },
        };
      }
    } catch {
      // Fall through
    }
  }

  // 6. No existing role yet -> return unauthorized message (caller can auto-enroll as MEMBER during Sign Up!)
  return {
    session: null,
    error:
      'No FUTUREVAULT member account was found for these credentials yet. Switch to "Sign Up" to create your member account instantly.',
  };
}

/**
 * Counts taken slots from the zero-PII /member_slots collection (works for any signed-in user).
 */
export async function fetchOpenMemberSlotCount(): Promise<number> {
  try {
    const snap = await getDocs(query(collection(db, 'member_slots'), limit(MAX_MEMBERS)));
    return snap.size;
  } catch {
    return 0;
  }
}

/**
 * Open member self-registration strictly verified against the official
 * 45-member Class S5MS2A roster. Claims the member's exact assigned slot
 * (M01..M45) atomically via /member_slots so no roster name can be claimed twice.
 * Supports Google, Email/Password, and Phone Auth users.
 */
export async function selfRegisterAsMember(
  user: User,
  profile: { fullName?: string; phone?: string } = {}
): Promise<ActiveSession> {
  const email = (user.email || '').trim().toLowerCase();
  const phone = (profile.phone || user.phoneNumber || '').trim().slice(0, 32);
  if (!email && !phone) {
    throw new Error('Please provide either an email address or a phone number to register.');
  }

  // Check if user is already registered (e.g., returning member)
  const existingIdx = await getDoc(doc(db, 'member_uids', user.uid));
  if (existingIdx.exists()) {
    const d = existingIdx.data();
    return {
      uid: user.uid,
      email: d.email || '',
      phone: d.phone || phone,
      fullName: d.fullName,
      accountType: 'MEMBER',
      memberId: d.memberId,
      memberNumber: d.memberNumber,
    };
  }

  const candidateName = (profile.fullName || user.displayName || '').trim();
  const match = findOfficialRosterMatch(candidateName);
  if (!match) {
    throw new Error(
      `Your name ("${candidateName || 'empty'}") is not on the official Class ${PROJECT_CLASS} 45-member list. Please enter your exact full name as registered.`
    );
  }

  const { memberId, memberNumber: num, fullName: cleanName } = match;

  try {
    await runTransaction(db, async (tx) => {
      const slotRef = doc(db, 'member_slots', memberId);
      const memberRef = doc(db, 'members', memberId);
      const memberIdxRef = doc(db, 'member_uids', user.uid);
      const userRef = doc(db, 'users', user.uid);

      const slotSnap = await tx.get(slotRef);
      if (slotSnap.exists()) {
        throw new Error('ROSTER_NAME_TAKEN');
      }
      const idxSnap = await tx.get(memberIdxRef);
      if (idxSnap.exists()) {
        throw new Error('ALREADY_REGISTERED');
      }
      const userSnap = await tx.get(userRef);

      tx.set(slotRef, {
        taken: true,
        memberNumber: num,
        updatedAt: serverTimestamp(),
      });
      tx.set(memberRef, {
        memberId,
        memberNumber: num,
        fullName: cleanName,
        email,
        phone,
        uid: user.uid,
        accountStatus: 'ACTIVE',
        totalApprovedContributions: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(memberIdxRef, {
        uid: user.uid,
        memberId,
        memberNumber: num,
        email,
        phone,
        fullName: cleanName,
        status: 'ACTIVE',
        updatedAt: serverTimestamp(),
      });
      if (!userSnap.exists()) {
        tx.set(userRef, {
          uid: user.uid,
          email,
          phone,
          fullName: cleanName,
          accountType: 'MEMBER',
          linkedMemberId: memberId,
          linkedMemberNumber: num,
          status: 'ACTIVE',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    return {
      uid: user.uid,
      email,
      phone,
      fullName: cleanName,
      accountType: 'MEMBER',
      memberId,
      memberNumber: num,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const code = (err as { code?: string })?.code || '';
    if (msg === 'ALREADY_REGISTERED') {
      const snap = await getDoc(doc(db, 'member_uids', user.uid));
      if (snap.exists()) {
        const d = snap.data();
        return {
          uid: user.uid,
          email: d.email || '',
          phone: d.phone || phone,
          fullName: d.fullName,
          accountType: 'MEMBER',
          memberId: d.memberId,
          memberNumber: d.memberNumber,
        };
      }
    }
    if (msg === 'ROSTER_NAME_TAKEN' || code === 'permission-denied') {
      throw new Error(
        `${cleanName} (#${String(num).padStart(2, '0')}) is already registered on ${PROJECT_NAME}. If this is your name, please switch to "Sign In" or contact the Project Manager.`
      );
    }
    handleFirestoreError(err, OperationType.WRITE, `members/${memberId}`);
  }
}

// ---------------------------------------------------------------------------
// Member Self-Registration (Sign-Up Request — Admin Approval Required)
// ---------------------------------------------------------------------------
export async function submitSignupRequest(
  user: User,
  input: { fullName: string; phone?: string; note?: string }
): Promise<SignupRequest> {
  const email = (user.email || '').trim().toLowerCase();
  if (!email || !user.emailVerified) {
    throw new Error('Please verify your email address before submitting a sign-up request.');
  }
  const cleanName = input.fullName.trim().slice(0, 120);
  const cleanPhone = (input.phone || '').trim().slice(0, 32);
  const cleanNote = (input.note || '').trim().slice(0, 300);
  if (!cleanName) {
    throw new Error('Please enter your full name.');
  }

  const regStatus = await fetchRegistrationStatus();
  if (!regStatus.isOpen || regStatus.registeredCount >= MAX_MEMBERS) {
    throw new Error('Registration is closed because all 45 Class S5MS2A member slots are full.');
  }

  try {
    const reqRef = doc(db, 'signup_requests', user.uid);
    const existing = await getDoc(reqRef);
    if (existing.exists()) {
      throw new Error('You have already submitted a sign-up request with this account.');
    }

    await setDoc(reqRef, {
      uid: user.uid,
      email,
      fullName: cleanName,
      phone: cleanPhone,
      note: cleanNote,
      status: 'PENDING',
      assignedMemberId: '',
      assignedMemberNumber: 0,
      rejectionReason: '',
      reviewedByUid: '',
      reviewedByName: '',
      reviewedByRole: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const nowIso = new Date().toISOString();
    return {
      uid: user.uid,
      email,
      fullName: cleanName,
      phone: cleanPhone,
      note: cleanNote,
      status: 'PENDING',
      assignedMemberId: '',
      assignedMemberNumber: 0,
      rejectionReason: '',
      reviewedByUid: '',
      reviewedByName: '',
      reviewedByRole: '',
      reviewedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `signup_requests/${user.uid}`);
  }
}

export async function fetchSignupRequests(): Promise<SignupRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'signup_requests'), orderBy('createdAt', 'desc'), limit(200))
    );
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        ...(d as Omit<SignupRequest, 'reviewedAt' | 'createdAt' | 'updatedAt'>),
        reviewedAt: d.reviewedAt ? toIsoString(d.reviewedAt) : null,
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'signup_requests');
  }
}

/**
 * Project Manager Action: Approve a pending sign-up request, assigning the next
 * open slot M01..M45 atomically and automatically closing sign-up at 45/45.
 */
export async function approveSignupRequest(
  session: ActiveSession,
  applicantUid: string
): Promise<{ memberId: string; memberNumber: number; closedRegistration: boolean }> {
  if (session.accountType !== 'ADMIN' || session.adminRole !== 'Project Manager') {
    throw new Error('Only the Project Manager can approve member sign-up requests.');
  }

  // Locate lowest open member slot M01..M45 first
  const existingMembersSnap = await getDocs(query(collection(db, 'members'), limit(50)));
  const takenIds = new Set(existingMembersSnap.docs.map((d) => d.id));
  if (takenIds.size >= MAX_MEMBERS) {
    throw new Error('All 45 member slots are already filled. Sign-up is closed.');
  }

  let nextNum = 0;
  for (let i = 1; i <= MAX_MEMBERS; i += 1) {
    if (!takenIds.has(formatMemberId(i))) {
      nextNum = i;
      break;
    }
  }
  if (nextNum === 0) {
    throw new Error('All 45 member slots are already filled. Sign-up is closed.');
  }
  const assignedMemberId = formatMemberId(nextNum);

  try {
    let closedRegistration = false;
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'signup_requests', applicantUid);
      const settingsRef = doc(db, 'project_settings', 'current');
      const regRef = doc(db, 'registration_status', 'current');
      const memberRef = doc(db, 'members', assignedMemberId);
      const memberUidRef = doc(db, 'member_uids', applicantUid);

      const [reqSnap, settingsSnap, regSnap, memberSnap, memberUidSnap] = await Promise.all([
        tx.get(reqRef),
        tx.get(settingsRef),
        tx.get(regRef),
        tx.get(memberRef),
        tx.get(memberUidRef),
      ]);

      if (!reqSnap.exists()) throw new Error('Sign-up request not found.');
      const reqData = reqSnap.data();
      if (reqData.status !== 'PENDING') {
        throw new Error(`Sign-up request is already ${reqData.status}.`);
      }
      if (memberSnap.exists()) {
        throw new Error(`Slot ${assignedMemberId} was just claimed. Please retry.`);
      }
      if (memberUidSnap.exists()) {
        throw new Error('This user is already registered as a member.');
      }

      const currentCount = regSnap.exists()
        ? Number(regSnap.data().registeredCount || 0)
        : takenIds.size;
      if (currentCount >= MAX_MEMBERS) {
        throw new Error('Registration is closed: all 45 member slots are full.');
      }

      const newCount = currentCount + 1;
      const isOpen = newCount < MAX_MEMBERS;
      closedRegistration = !isOpen;

      // 1. Create member slot record
      tx.set(memberRef, {
        memberId: assignedMemberId,
        memberNumber: nextNum,
        fullName: reqData.fullName,
        email: reqData.email,
        phone: reqData.phone || '',
        uid: applicantUid,
        accountStatus: 'ACTIVE',
        totalApprovedContributions: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 2. Link UID to member slot
      tx.set(memberUidRef, {
        uid: applicantUid,
        memberId: assignedMemberId,
        memberNumber: nextNum,
        email: reqData.email,
        fullName: reqData.fullName,
        status: 'ACTIVE',
        updatedAt: serverTimestamp(),
      });

      // 3. Mark sign-up request APPROVED
      tx.update(reqRef, {
        status: 'APPROVED',
        assignedMemberId,
        assignedMemberNumber: nextNum,
        rejectionReason: '',
        reviewedByUid: session.uid,
        reviewedByName: session.fullName.slice(0, 120),
        reviewedByRole: 'Project Manager',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 4. Update public registration_status counter (auto-closes at 45!)
      tx.set(regRef, {
        registeredCount: newCount,
        maxMembers: MAX_MEMBERS,
        isOpen,
        updatedAt: serverTimestamp(),
      });

      // 5. Update collective member count
      if (settingsSnap.exists()) {
        tx.update(settingsRef, {
          totalRegisteredMembers: newCount,
          updatedAt: serverTimestamp(),
          updatedByUid: session.uid,
        });
      }

      // 6. Welcome notification for member
      const notifId = makeUniqueId('ntf');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        recipientUid: applicantUid,
        recipientMemberId: assignedMemberId,
        title: `Welcome to ${PROJECT_NAME} (${assignedMemberId})`,
        message: `Your Class ${PROJECT_CLASS} membership request was approved by ${session.fullName}. You are registered as Member #${String(nextNum).padStart(2, '0')}.`,
        type: 'SYSTEM',
        relatedRequestId: '',
        read: false,
        createdAt: serverTimestamp(),
      });

      // 7. Immutable audit log
      const logId = makeUniqueId('log');
      tx.set(doc(db, 'audit_logs', logId), {
        logId,
        action: 'SIGNUP_APPROVED',
        actorUid: session.uid,
        actorName: session.fullName.slice(0, 120),
        actorRole: 'Project Manager',
        targetType: 'SIGNUP_REQUEST',
        targetId: applicantUid,
        summary: `Approved ${reqData.fullName} as ${assignedMemberId} (${newCount}/${MAX_MEMBERS})`,
        details: closedRegistration
          ? `Email: ${reqData.email}. Maximum 45-member limit reached; sign-up is now closed.`
          : `Email: ${reqData.email}.`,
        createdAt: serverTimestamp(),
      });
    });

    return { memberId: assignedMemberId, memberNumber: nextNum, closedRegistration };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `signup_requests/${applicantUid}`);
  }
}

export async function rejectSignupRequest(
  session: ActiveSession,
  applicantUid: string,
  reason: string
): Promise<void> {
  if (session.accountType !== 'ADMIN' || session.adminRole !== 'Project Manager') {
    throw new Error('Only the Project Manager can reject member sign-up requests.');
  }
  const cleanReason = reason.trim().slice(0, 400);
  if (!cleanReason) {
    throw new Error('Please provide a clear rejection reason.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'signup_requests', applicantUid);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Sign-up request not found.');
      const reqData = reqSnap.data();
      if (reqData.status !== 'PENDING') {
        throw new Error(`Sign-up request is already ${reqData.status}.`);
      }

      tx.update(reqRef, {
        status: 'REJECTED',
        rejectionReason: cleanReason,
        reviewedByUid: session.uid,
        reviewedByName: session.fullName.slice(0, 120),
        reviewedByRole: 'Project Manager',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const logId = makeUniqueId('log');
      tx.set(doc(db, 'audit_logs', logId), {
        logId,
        action: 'SIGNUP_REJECTED',
        actorUid: session.uid,
        actorName: session.fullName.slice(0, 120),
        actorRole: 'Project Manager',
        targetType: 'SIGNUP_REQUEST',
        targetId: applicantUid,
        summary: `Rejected membership request from ${reqData.fullName}`,
        details: `Email: ${reqData.email}. Reason: ${cleanReason}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `signup_requests/${applicantUid}`);
  }
}

// ---------------------------------------------------------------------------
// Data Loaders (Bounded & Role-Scoped)
// ---------------------------------------------------------------------------
export async function fetchProjectSettings(): Promise<ProjectSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'project_settings', 'current'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ...(d as Omit<ProjectSettings, 'updatedAt'>),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'project_settings/current');
  }
}

export async function fetchAdministrators(): Promise<Administrator[]> {
  try {
    const snap = await getDocs(query(collection(db, 'administrators'), limit(10)));
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          ...(d as Omit<Administrator, 'createdAt' | 'updatedAt'>),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      })
      .sort(
        (a, b) =>
          ADMIN_SLOTS.findIndex((s) => s.slotId === a.slotId) -
          ADMIN_SLOTS.findIndex((s) => s.slotId === b.slotId)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'administrators');
  }
}

export async function fetchMembers(): Promise<Member[]> {
  try {
    const snap = await getDocs(query(collection(db, 'members'), limit(50)));
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          ...(d as Omit<Member, 'createdAt' | 'updatedAt'>),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      })
      .sort((a, b) => a.memberNumber - b.memberNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'members');
  }
}

export async function fetchMemberRecord(memberId: string): Promise<Member | null> {
  try {
    const snap = await getDoc(doc(db, 'members', memberId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ...(d as Omit<Member, 'createdAt' | 'updatedAt'>),
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `members/${memberId}`);
  }
}

export async function fetchContributionRequests(memberUid?: string): Promise<ContributionRequest[]> {
  try {
    const q = memberUid
      ? query(
          collection(db, 'contribution_requests'),
          where('memberUid', '==', memberUid),
          limit(200)
        )
      : query(
          collection(db, 'contribution_requests'),
          orderBy('createdAt', 'desc'),
          limit(300)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          ...(d as Omit<ContributionRequest, 'reviewedAt' | 'createdAt' | 'updatedAt'>),
          reviewedAt: d.reviewedAt ? toIsoString(d.reviewedAt) : null,
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'contribution_requests');
  }
}

export async function fetchApprovedContributions(memberUid?: string): Promise<ApprovedContribution[]> {
  try {
    const q = memberUid
      ? query(
          collection(db, 'approved_contributions'),
          where('memberUid', '==', memberUid),
          limit(200)
        )
      : query(
          collection(db, 'approved_contributions'),
          orderBy('approvedAt', 'desc'),
          limit(400)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          ...(d as Omit<ApprovedContribution, 'approvedAt'>),
          approvedAt: toIsoString(d.approvedAt),
        };
      })
      .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'approved_contributions');
  }
}

export async function fetchMonthlySummaries(): Promise<MonthlySummary[]> {
  try {
    const snap = await getDocs(query(collection(db, 'monthly_summaries'), limit(30)));
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        ...(d as Omit<MonthlySummary, 'updatedAt'>),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'monthly_summaries');
  }
}

export async function fetchMonthlyMemberStatuses(monthKey: string): Promise<MonthlyMemberStatus[]> {
  try {
    const path = `monthly_summaries/${monthKey}/member_statuses`;
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          ...(d as Omit<MonthlyMemberStatus, 'updatedAt'>),
          updatedAt: toIsoString(d.updatedAt),
        };
      })
      .sort((a, b) => a.memberNumber - b.memberNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `monthly_summaries/${monthKey}/member_statuses`);
  }
}

export async function fetchNotifications(recipientUid: string): Promise<AppNotification[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', recipientUid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          ...(d as Omit<AppNotification, 'createdAt'>),
          createdAt: toIsoString(d.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  try {
    const q = query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        ...(d as Omit<AuditLog, 'createdAt'>),
        createdAt: toIsoString(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'audit_logs');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

// ---------------------------------------------------------------------------
// Member Action: Submit Contribution Request (Status = PENDING)
// ---------------------------------------------------------------------------
export async function submitContributionRequest(
  session: ActiveSession,
  input: {
    amountRwf: number;
    contributionMonth: string;
    handoverDate: string;
    reference: string;
    description: string;
  }
): Promise<ContributionRequest> {
  if (session.accountType !== 'MEMBER' || !session.memberId || !session.memberNumber) {
    throw new Error('Only registered members can submit contribution requests.');
  }
  const amount = Math.round(Number(input.amountRwf));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 50000000) {
    throw new Error('Enter a valid contribution amount between 1 and 50,000,000 RWF.');
  }
  if (!MONTH_KEY_REGEX.test(input.contributionMonth)) {
    throw new Error('Select a valid project month between January 2027 and December 2028.');
  }
  const requestId = makeUniqueId('req');
  const notifId = makeUniqueId('ntf');
  const logId = makeUniqueId('log');
  const reference = input.reference.trim().slice(0, 120);
  const description = input.description.trim().slice(0, 400);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'contribution_requests', requestId), {
      requestId,
      memberId: session.memberId,
      memberNumber: session.memberNumber,
      memberName: session.fullName.slice(0, 120),
      memberUid: session.uid,
      amountRwf: amount,
      contributionMonth: input.contributionMonth,
      handoverDate: input.handoverDate,
      reference,
      description,
      status: 'PENDING',
      rejectionReason: '',
      reviewedByUid: '',
      reviewedByName: '',
      reviewedByRole: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', notifId), {
      notificationId: notifId,
      recipientUid: 'ADMINS',
      recipientMemberId: session.memberId,
      title: `New Pending Request (${session.memberId})`,
      message: `${session.fullName} submitted ${formatRwf(amount)} for ${input.contributionMonth}. Awaiting Project Manager review.`,
      type: 'SUBMISSION',
      relatedRequestId: requestId,
      read: false,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'audit_logs', logId), {
      logId,
      action: 'REQUEST_SUBMITTED',
      actorUid: session.uid,
      actorName: session.fullName.slice(0, 120),
      actorRole: `Member (${session.memberId})`,
      targetType: 'CONTRIBUTION_REQUEST',
      targetId: requestId,
      summary: `Submitted ${formatRwf(amount)} claim for ${input.contributionMonth}`,
      details: reference ? `Ref: ${reference}` : 'No external reference provided.',
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    const nowIso = new Date().toISOString();
    return {
      requestId,
      memberId: session.memberId,
      memberNumber: session.memberNumber,
      memberName: session.fullName,
      memberUid: session.uid,
      amountRwf: amount,
      contributionMonth: input.contributionMonth,
      handoverDate: input.handoverDate,
      reference,
      description,
      status: 'PENDING',
      rejectionReason: '',
      reviewedByUid: '',
      reviewedByName: '',
      reviewedByRole: '',
      reviewedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `contribution_requests/${requestId}`);
  }
}

// ---------------------------------------------------------------------------
// Project Manager Action: Atomic Contribution Approval (Zero Duplicate Guarantee)
// ---------------------------------------------------------------------------
export async function approveContributionRequest(
  session: ActiveSession,
  requestId: string
): Promise<void> {
  if (session.accountType !== 'ADMIN' || session.adminRole !== 'Project Manager') {
    throw new Error('Only the Project Manager is authorized to approve contribution requests.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'contribution_requests', requestId);
      const ledgerRef = doc(db, 'approved_contributions', requestId);
      const settingsRef = doc(db, 'project_settings', 'current');

      const [reqSnap, ledgerSnap, settingsSnap] = await Promise.all([
        tx.get(reqRef),
        tx.get(ledgerRef),
        tx.get(settingsRef),
      ]);

      if (!reqSnap.exists()) throw new Error('Contribution request not found.');
      const reqData = reqSnap.data();

      if (reqData.status !== 'PENDING') {
        throw new Error(`Duplicate approval blocked: request is already ${reqData.status}.`);
      }
      if (ledgerSnap.exists()) {
        throw new Error('Duplicate approval blocked: ledger entry already exists for this request.');
      }

      const memberRef = doc(db, 'members', reqData.memberId);
      const monthSumRef = doc(db, 'monthly_summaries', reqData.contributionMonth);
      const memberMonthRef = doc(
        db,
        'monthly_summaries',
        reqData.contributionMonth,
        'member_statuses',
        reqData.memberId
      );

      const [memberSnap, monthSumSnap, memberMonthSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(monthSumRef),
        tx.get(memberMonthRef),
      ]);

      const amount = Number(reqData.amountRwf);
      const prevMemberMonthTotal = memberMonthSnap.exists()
        ? Number(memberMonthSnap.data().approvedTotal || 0)
        : 0;
      const prevMemberMonthCount = memberMonthSnap.exists()
        ? Number(memberMonthSnap.data().requestCount || 0)
        : 0;
      const prevStatus = memberMonthSnap.exists()
        ? memberMonthSnap.data().status
        : 'UNPAID';

      const newMemberMonthTotal = prevMemberMonthTotal + amount;
      const newStatus = computePaymentStatus(newMemberMonthTotal);

      const totalMembers = settingsSnap.exists()
        ? Number(settingsSnap.data().totalRegisteredMembers || 0)
        : 0;

      let paidCount = monthSumSnap.exists() ? Number(monthSumSnap.data().paidCount || 0) : 0;
      let partialCount = monthSumSnap.exists()
        ? Number(monthSumSnap.data().partiallyPaidCount || 0)
        : 0;
      let unpaidCount = monthSumSnap.exists()
        ? Number(monthSumSnap.data().unpaidCount || 0)
        : totalMembers;
      const prevMonthTotal = monthSumSnap.exists()
        ? Number(monthSumSnap.data().totalApproved || 0)
        : 0;
      const prevMonthCount = monthSumSnap.exists()
        ? Number(monthSumSnap.data().contributionCount || 0)
        : 0;

      if (prevStatus !== newStatus) {
        if (prevStatus === 'PAID') paidCount = Math.max(0, paidCount - 1);
        else if (prevStatus === 'PARTIALLY_PAID') partialCount = Math.max(0, partialCount - 1);
        else unpaidCount = Math.max(0, unpaidCount - 1);

        if (newStatus === 'PAID') paidCount += 1;
        else if (newStatus === 'PARTIALLY_PAID') partialCount += 1;
        else unpaidCount += 1;
      }

      tx.update(reqRef, {
        status: 'APPROVED',
        rejectionReason: '',
        reviewedByUid: session.uid,
        reviewedByName: session.fullName.slice(0, 120),
        reviewedByRole: 'Project Manager',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(ledgerRef, {
        requestId,
        memberId: reqData.memberId,
        memberNumber: reqData.memberNumber,
        memberName: reqData.memberName,
        memberUid: reqData.memberUid,
        amountRwf: amount,
        contributionMonth: reqData.contributionMonth,
        handoverDate: reqData.handoverDate,
        reference: reqData.reference || '',
        description: reqData.description || '',
        approvedByUid: session.uid,
        approvedByName: session.fullName.slice(0, 120),
        approvedByRole: 'Project Manager',
        approvedAt: serverTimestamp(),
      });

      if (settingsSnap.exists()) {
        tx.update(settingsRef, {
          totalApprovedBalance: increment(amount),
          totalApprovedCount: increment(1),
          updatedAt: serverTimestamp(),
          updatedByUid: session.uid,
        });
      }

      if (memberSnap.exists()) {
        tx.update(memberRef, {
          totalApprovedContributions: increment(amount),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(monthSumRef, {
        monthKey: reqData.contributionMonth,
        totalApproved: prevMonthTotal + amount,
        contributionCount: prevMonthCount + 1,
        paidCount: Math.min(MAX_MEMBERS, paidCount),
        partiallyPaidCount: Math.min(MAX_MEMBERS, partialCount),
        unpaidCount: Math.min(MAX_MEMBERS, unpaidCount),
        updatedAt: serverTimestamp(),
      });

      tx.set(memberMonthRef, {
        monthKey: reqData.contributionMonth,
        memberId: reqData.memberId,
        memberNumber: reqData.memberNumber,
        memberName: reqData.memberName,
        memberUid: reqData.memberUid,
        approvedTotal: newMemberMonthTotal,
        requestCount: prevMemberMonthCount + 1,
        status: newStatus,
        updatedAt: serverTimestamp(),
      });

      const notifId = makeUniqueId('ntf');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        recipientUid: reqData.memberUid,
        recipientMemberId: reqData.memberId,
        title: `Contribution Approved — ${formatRwf(amount)}`,
        message: `Your contribution for ${reqData.contributionMonth} was confirmed and approved by ${session.fullName}. Monthly status: ${newStatus.replace('_', ' ')}.`,
        type: 'APPROVED',
        relatedRequestId: requestId,
        read: false,
        createdAt: serverTimestamp(),
      });

      const logId = makeUniqueId('log');
      tx.set(doc(db, 'audit_logs', logId), {
        logId,
        action: 'CONTRIBUTION_APPROVED',
        actorUid: session.uid,
        actorName: session.fullName.slice(0, 120),
        actorRole: 'Project Manager',
        targetType: 'CONTRIBUTION_REQUEST',
        targetId: requestId,
        summary: `Approved ${formatRwf(amount)} for ${reqData.memberName} (${reqData.memberId}) — ${reqData.contributionMonth}`,
        details: `Previous month total: ${formatRwf(prevMemberMonthTotal)} -> New total: ${formatRwf(newMemberMonthTotal)} (${newStatus}).`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `contribution_requests/${requestId}`);
  }
}

// ---------------------------------------------------------------------------
// Project Manager Action: Reject Request (Collective Fund Unchanged)
// ---------------------------------------------------------------------------
export async function rejectContributionRequest(
  session: ActiveSession,
  requestId: string,
  reason: string
): Promise<void> {
  if (session.accountType !== 'ADMIN' || session.adminRole !== 'Project Manager') {
    throw new Error('Only the Project Manager is authorized to reject contribution requests.');
  }
  const cleanReason = reason.trim().slice(0, 400);
  if (!cleanReason) {
    throw new Error('Please provide a clear rejection reason for the member.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'contribution_requests', requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Contribution request not found.');
      const reqData = reqSnap.data();
      if (reqData.status !== 'PENDING') {
        throw new Error(`Cannot reject request: already ${reqData.status}.`);
      }

      tx.update(reqRef, {
        status: 'REJECTED',
        rejectionReason: cleanReason,
        reviewedByUid: session.uid,
        reviewedByName: session.fullName.slice(0, 120),
        reviewedByRole: 'Project Manager',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const notifId = makeUniqueId('ntf');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        recipientUid: reqData.memberUid,
        recipientMemberId: reqData.memberId,
        title: `Contribution Request Rejected`,
        message: `Your request of ${formatRwf(Number(reqData.amountRwf))} for ${reqData.contributionMonth} was rejected. Reason: ${cleanReason}`,
        type: 'REJECTED',
        relatedRequestId: requestId,
        read: false,
        createdAt: serverTimestamp(),
      });

      const logId = makeUniqueId('log');
      tx.set(doc(db, 'audit_logs', logId), {
        logId,
        action: 'CONTRIBUTION_REJECTED',
        actorUid: session.uid,
        actorName: session.fullName.slice(0, 120),
        actorRole: 'Project Manager',
        targetType: 'CONTRIBUTION_REQUEST',
        targetId: requestId,
        summary: `Rejected ${formatRwf(Number(reqData.amountRwf))} claim from ${reqData.memberName} (${reqData.memberId})`,
        details: `Reason: ${cleanReason}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `contribution_requests/${requestId}`);
  }
}

// ---------------------------------------------------------------------------
// Project Manager Setup: Assign Administrator Slot (Strictly 5 Seats)
// ---------------------------------------------------------------------------
export async function upsertAdministratorSlot(
  session: ActiveSession,
  slotId: AdminSlotId,
  role: AdminRole,
  fullName: string,
  email: string,
  phone?: string
): Promise<void> {
  if (session.adminRole !== 'Project Manager') {
    throw new Error('Only the Project Manager can configure administrator seats.');
  }
  const cleanName = fullName.trim().slice(0, 120);
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = (phone || '').trim().slice(0, 32);
  if (!cleanName || (!EMAIL_REGEX.test(cleanEmail) && !cleanPhone)) {
    throw new Error('Enter a valid full name and email address.');
  }
  const officialSeat = getOfficialAdminBySlot(slotId);
  if (officialSeat && !isNameAuthorizedForSlot(cleanName, slotId)) {
    throw new Error(
      `Only ${officialSeat.fullName} is authorized to hold the ${role} position.`
    );
  }

  try {
    const slotRef = doc(db, 'administrators', slotId);
    const snap = await getDoc(slotRef);
    const logId = makeUniqueId('log');
    const batch = writeBatch(db);

    if (!snap.exists()) {
      batch.set(slotRef, {
        slotId,
        role,
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        uid: '',
        status: 'INVITED',
        assignedBy: session.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data();
      batch.update(slotRef, {
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        uid: existingData.email === cleanEmail && cleanEmail ? existingData.uid : '',
        status: existingData.email === cleanEmail && cleanEmail ? existingData.status : 'INVITED',
        assignedBy: session.uid,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'audit_logs', logId), {
      logId,
      action: 'ADMIN_SEAT_UPDATED',
      actorUid: session.uid,
      actorName: session.fullName.slice(0, 120),
      actorRole: 'Project Manager',
      targetType: 'ADMINISTRATOR',
      targetId: slotId,
      summary: `Assigned ${role} seat to ${cleanName}`,
      details: cleanEmail ? `Authorized email: ${cleanEmail}` : `Phone: ${cleanPhone}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `administrators/${slotId}`);
  }
}

/**
 * Project Manager Action: Appoint any existing member directly into one of the
 * four executive admin seats (APM, Secretary, Dean of Finance, Financial Auditor).
 * Works for Google, Email/Password, and Phone Auth members.
 */
export async function appointMemberAsAdmin(
  session: ActiveSession,
  member: Member,
  slotId: AdminSlotId,
  role: AdminRole
): Promise<void> {
  if (session.accountType !== 'ADMIN' || session.adminRole !== 'Project Manager') {
    throw new Error('Only the Project Manager can appoint administrators.');
  }
  if (role === 'Project Manager' || slotId === 'slot_pm') {
    throw new Error('Cannot reassign the Project Manager seat from this action.');
  }
  const officialSeat = getOfficialAdminBySlot(slotId);
  if (officialSeat && !isNameAuthorizedForSlot(member.fullName, slotId)) {
    throw new Error(
      `${member.fullName} is not assigned to the ${role} position. Only ${officialSeat.fullName} is authorized for this role.`
    );
  }

  const cleanEmail = (member.email || '').trim().toLowerCase();
  const cleanPhone = (member.phone || '').trim().slice(0, 32);
  const cleanName = (officialSeat ? officialSeat.fullName : member.fullName).trim().slice(0, 120);
  const hasUid = Boolean(member.uid);

  try {
    await runTransaction(db, async (tx) => {
      const slotRef = doc(db, 'administrators', slotId);
      const slotSnap = await tx.get(slotRef);
      const adminIdxRef = hasUid ? doc(db, 'admin_uids', member.uid) : null;
      const adminIdxSnap = adminIdxRef ? await tx.get(adminIdxRef) : null;
      const userRef = hasUid ? doc(db, 'users', member.uid) : null;
      const userSnap = userRef ? await tx.get(userRef) : null;

      if (!slotSnap.exists()) {
        tx.set(slotRef, {
          slotId,
          role,
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          uid: hasUid ? member.uid : '',
          status: hasUid ? 'ACTIVE' : 'INVITED',
          assignedBy: session.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(slotRef, {
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          uid: hasUid ? member.uid : '',
          status: hasUid ? 'ACTIVE' : 'INVITED',
          assignedBy: session.uid,
          updatedAt: serverTimestamp(),
        });
      }

      if (hasUid && adminIdxRef && userRef) {
        if (!adminIdxSnap?.exists()) {
          tx.set(adminIdxRef, {
            uid: member.uid,
            slotId,
            role,
            email: cleanEmail,
            phone: cleanPhone,
            fullName: cleanName,
            status: 'ACTIVE',
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(adminIdxRef, {
            slotId,
            role,
            email: cleanEmail,
            phone: cleanPhone,
            fullName: cleanName,
            status: 'ACTIVE',
            updatedAt: serverTimestamp(),
          });
        }

        if (userSnap?.exists()) {
          tx.update(userRef, {
            fullName: cleanName,
            phone: cleanPhone,
            accountType: 'ADMIN',
            linkedAdminRole: role,
            status: 'ACTIVE',
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(userRef, {
            uid: member.uid,
            email: cleanEmail,
            phone: cleanPhone,
            fullName: cleanName,
            accountType: 'ADMIN',
            linkedMemberId: member.memberId,
            linkedMemberNumber: member.memberNumber,
            linkedAdminRole: role,
            status: 'ACTIVE',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const notifId = makeUniqueId('ntf');
        tx.set(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          recipientUid: member.uid,
          recipientMemberId: member.memberId,
          title: `Appointed as ${role}`,
          message: `${session.fullName} appointed you as ${role} of Class ${PROJECT_CLASS}. Sign out and back in to open the Administrator Dashboard.`,
          type: 'SYSTEM',
          relatedRequestId: '',
          read: false,
          createdAt: serverTimestamp(),
        });
      }

      const logId = makeUniqueId('log');
      tx.set(doc(db, 'audit_logs', logId), {
        logId,
        action: 'ADMIN_APPOINTED',
        actorUid: session.uid,
        actorName: session.fullName.slice(0, 120),
        actorRole: 'Project Manager',
        targetType: 'ADMINISTRATOR',
        targetId: slotId,
        summary: `Appointed ${cleanName} (${member.memberId}) as ${role}`,
        details: cleanEmail || cleanPhone || 'Member appointed from roster.',
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `administrators/${slotId}`);
  }
}

// ---------------------------------------------------------------------------
// Project Manager Setup: Register Single or Bulk Members (M01..M45)
// ---------------------------------------------------------------------------
export async function registerMember(
  session: ActiveSession,
  input: { memberNumber: number; fullName: string; email: string; phone?: string }
): Promise<void> {
  if (session.adminRole !== 'Project Manager') {
    throw new Error('Only the Project Manager can register S5MS2A members.');
  }
  const num = Math.floor(Number(input.memberNumber));
  if (num < 1 || num > MAX_MEMBERS) {
    throw new Error(`Member number must be between 1 and ${MAX_MEMBERS}.`);
  }
  const memberId = formatMemberId(num);
  if (!MEMBER_ID_REGEX.test(memberId)) {
    throw new Error('Invalid member slot identifier.');
  }
  const cleanName = input.fullName.trim().slice(0, 120);
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanPhone = (input.phone || '').trim().slice(0, 32);
  if (!cleanName || !EMAIL_REGEX.test(cleanEmail)) {
    throw new Error('Enter a valid full name and email address.');
  }

  try {
    const existingAll = await getDocs(query(collection(db, 'members'), limit(50)));
    const existingIds = new Set(existingAll.docs.map((d) => d.id));
    const isNew = !existingIds.has(memberId);
    const nextCount = isNew ? existingIds.size + 1 : existingIds.size;

    const memberRef = doc(db, 'members', memberId);
    const logId = makeUniqueId('log');
    const batch = writeBatch(db);

    if (isNew) {
      batch.set(memberRef, {
        memberId,
        memberNumber: num,
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        uid: '',
        accountStatus: 'INVITED',
        totalApprovedContributions: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'member_slots', memberId), {
        taken: true,
        memberNumber: num,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'project_settings', 'current'), {
        totalRegisteredMembers: Math.min(MAX_MEMBERS, nextCount),
        updatedAt: serverTimestamp(),
        updatedByUid: session.uid,
      });
      batch.set(doc(db, 'registration_status', 'current'), {
        registeredCount: Math.min(MAX_MEMBERS, nextCount),
        maxMembers: MAX_MEMBERS,
        isOpen: nextCount < MAX_MEMBERS,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(memberRef, {
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'audit_logs', logId), {
      logId,
      action: isNew ? 'MEMBER_REGISTERED' : 'MEMBER_UPDATED',
      actorUid: session.uid,
      actorName: session.fullName.slice(0, 120),
      actorRole: 'Project Manager',
      targetType: 'MEMBER',
      targetId: memberId,
      summary: `${isNew ? 'Registered' : 'Updated'} ${memberId}: ${cleanName}`,
      details: `Email: ${cleanEmail}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `members/${memberId}`);
  }
}

export async function bulkRegisterMembers(
  session: ActiveSession,
  rows: { memberNumber: number; fullName: string; email: string; phone?: string }[]
): Promise<number> {
  if (session.adminRole !== 'Project Manager') {
    throw new Error('Only the Project Manager can import members.');
  }
  const existingSnap = await getDocs(query(collection(db, 'members'), limit(50)));
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));

  let newCount = 0;
  const batch = writeBatch(db);
  for (const row of rows.slice(0, MAX_MEMBERS)) {
    const num = Math.floor(Number(row.memberNumber));
    if (num < 1 || num > MAX_MEMBERS) continue;
    const memberId = formatMemberId(num);
    const cleanName = row.fullName.trim().slice(0, 120);
    const cleanEmail = row.email.trim().toLowerCase();
    if (!cleanName || !EMAIL_REGEX.test(cleanEmail)) continue;

    if (!existingIds.has(memberId)) {
      batch.set(doc(db, 'members', memberId), {
        memberId,
        memberNumber: num,
        fullName: cleanName,
        email: cleanEmail,
        phone: (row.phone || '').trim().slice(0, 32),
        uid: '',
        accountStatus: 'INVITED',
        totalApprovedContributions: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'member_slots', memberId), {
        taken: true,
        memberNumber: num,
        updatedAt: serverTimestamp(),
      });
      existingIds.add(memberId);
      newCount += 1;
    } else {
      batch.update(doc(db, 'members', memberId), {
        fullName: cleanName,
        email: cleanEmail,
        phone: (row.phone || '').trim().slice(0, 32),
        updatedAt: serverTimestamp(),
      });
    }
  }

  const finalCount = Math.min(MAX_MEMBERS, existingIds.size);
  batch.update(doc(db, 'project_settings', 'current'), {
    totalRegisteredMembers: finalCount,
    updatedAt: serverTimestamp(),
    updatedByUid: session.uid,
  });
  batch.set(doc(db, 'registration_status', 'current'), {
    registeredCount: finalCount,
    maxMembers: MAX_MEMBERS,
    isOpen: finalCount < MAX_MEMBERS,
    updatedAt: serverTimestamp(),
  });

  const logId = makeUniqueId('log');
  batch.set(doc(db, 'audit_logs', logId), {
    logId,
    action: 'MEMBERS_BULK_IMPORTED',
    actorUid: session.uid,
    actorName: session.fullName.slice(0, 120),
    actorRole: 'Project Manager',
    targetType: 'ROSTER',
    targetId: 'S5MS2A',
    summary: `Imported ${rows.length} member records (${newCount} new)`,
    details: `Total active roster slots: ${finalCount} / 45.`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return rows.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'members');
  }
}

// ---------------------------------------------------------------------------
// Profile Images (Isolated /user_avatars/{uid} collection)
// ---------------------------------------------------------------------------
export async function fetchUserAvatar(uid: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, 'user_avatars', uid));
    if (!snap.exists()) return null;
    const url = snap.data().photoDataUrl;
    return typeof url === 'string' && url.length >= 32 ? url : null;
  } catch {
    return null;
  }
}

export async function fetchAllUserAvatars(): Promise<Record<string, string>> {
  try {
    const snap = await getDocs(query(collection(db, 'user_avatars'), limit(60)));
    const map: Record<string, string> = {};
    snap.docs.forEach((docSnap) => {
      const url = docSnap.data().photoDataUrl;
      if (typeof url === 'string' && url.length >= 32) {
        map[docSnap.id] = url;
      }
    });
    return map;
  } catch {
    return {};
  }
}

export async function saveUserAvatar(uid: string, photoDataUrl: string): Promise<void> {
  if (!uid) throw new Error('You must be signed in to update your profile image.');
  if (
    !photoDataUrl ||
    photoDataUrl.length < 32 ||
    photoDataUrl.length > 120000 ||
    !(
      photoDataUrl.startsWith('data:image/jpeg;base64,') ||
      photoDataUrl.startsWith('data:image/png;base64,') ||
      photoDataUrl.startsWith('data:image/webp;base64,')
    )
  ) {
    throw new Error('Invalid or oversized profile image. Please pick a smaller photo.');
  }

  try {
    await setDoc(doc(db, 'user_avatars', uid), {
      uid,
      photoDataUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `user_avatars/${uid}`);
  }
}

export async function deleteUserAvatar(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'user_avatars', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `user_avatars/${uid}`);
  }
}

// ---------------------------------------------------------------------------
// Member-to-Admin Requests (Inquiries, Corrections, Account Updates)
// ---------------------------------------------------------------------------
export async function fetchAdminRequests(memberUid?: string): Promise<AdminRequest[]> {
  try {
    const q = memberUid
      ? query(
          collection(db, 'admin_requests'),
          where('memberUid', '==', memberUid),
          limit(100)
        )
      : query(
          collection(db, 'admin_requests'),
          orderBy('createdAt', 'desc'),
          limit(200)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          ...(d as Omit<AdminRequest, 'handledAt' | 'createdAt' | 'updatedAt'>),
          handledAt: d.handledAt ? toIsoString(d.handledAt) : null,
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_requests');
  }
}

export async function submitAdminRequest(
  session: ActiveSession,
  input: {
    category: AdminRequestCategory;
    subject: string;
    message: string;
  }
): Promise<AdminRequest> {
  if (session.accountType !== 'MEMBER' || !session.memberId || !session.memberNumber) {
    throw new Error('Only registered members can send requests from this tab.');
  }
  const subject = input.subject.trim().slice(0, 120);
  const message = input.message.trim().slice(0, 800);
  if (subject.length < 2) {
    throw new Error('Please enter a short subject (at least 2 characters).');
  }
  if (message.length < 5) {
    throw new Error('Please describe your request (at least 5 characters).');
  }

  const requestId = makeUniqueId('arq');
  const notifId = makeUniqueId('ntf');
  const logId = makeUniqueId('log');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_requests', requestId), {
      requestId,
      memberId: session.memberId,
      memberNumber: session.memberNumber,
      memberName: session.fullName.slice(0, 120),
      memberUid: session.uid,
      category: input.category,
      subject,
      message,
      status: 'OPEN',
      adminReply: '',
      handledByUid: '',
      handledByName: '',
      handledByRole: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', notifId), {
      notificationId: notifId,
      recipientUid: 'ADMINS',
      recipientMemberId: session.memberId,
      title: `Member Request (${session.memberId}): ${subject}`.slice(0, 120),
      message: `${session.fullName}: ${message}`.slice(0, 400),
      type: 'SUBMISSION',
      relatedRequestId: requestId,
      read: false,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'audit_logs', logId), {
      logId,
      action: 'ADMIN_REQUEST_CREATED',
      actorUid: session.uid,
      actorName: session.fullName.slice(0, 120),
      actorRole: `Member (${session.memberId})`,
      targetType: 'ADMIN_REQUEST',
      targetId: requestId,
      summary: `Sent request: ${subject}`,
      details: `Category: ${input.category}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    const nowIso = new Date().toISOString();
    return {
      requestId,
      memberId: session.memberId,
      memberNumber: session.memberNumber,
      memberName: session.fullName,
      memberUid: session.uid,
      category: input.category,
      subject,
      message,
      status: 'OPEN',
      adminReply: '',
      handledByUid: '',
      handledByName: '',
      handledByRole: '',
      handledAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admin_requests/${requestId}`);
  }
}

export async function respondToAdminRequest(
  session: ActiveSession,
  requestId: string,
  status: AdminRequestStatus,
  adminReply: string
): Promise<void> {
  if (session.accountType !== 'ADMIN') {
    throw new Error('Only administrators can respond to member requests.');
  }
  const cleanReply = adminReply.trim().slice(0, 800);
  if ((status === 'RESOLVED' || status === 'DECLINED') && !cleanReply) {
    throw new Error('Please write a brief response before marking this request as resolved or declined.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'admin_requests', requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Member request not found.');
      const reqData = reqSnap.data();

      const handlerRole = (session.adminRole || 'Administrator').slice(0, 64);
      tx.update(reqRef, {
        status,
        adminReply: cleanReply,
        handledByUid: session.uid,
        handledByName: session.fullName.slice(0, 120),
        handledByRole: handlerRole,
        handledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const notifId = makeUniqueId('ntf');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        recipientUid: reqData.memberUid,
        recipientMemberId: reqData.memberId,
        title: `Admin Response: ${reqData.subject}`.slice(0, 120),
        message: (
          cleanReply
            ? `[${status.replace('_', ' ')}] ${cleanReply} — ${session.fullName} (${handlerRole})`
            : `Your request "${reqData.subject}" status is now ${status.replace('_', ' ')}.`
        ).slice(0, 400),
        type: 'SYSTEM',
        relatedRequestId: requestId,
        read: false,
        createdAt: serverTimestamp(),
      });

      const logId = makeUniqueId('log');
      tx.set(doc(db, 'audit_logs', logId), {
        logId,
        action: 'ADMIN_REQUEST_UPDATED',
        actorUid: session.uid,
        actorName: session.fullName.slice(0, 120),
        actorRole: handlerRole,
        targetType: 'ADMIN_REQUEST',
        targetId: requestId,
        summary: `Marked "${reqData.subject}" as ${status} (${reqData.memberId})`,
        details: cleanReply.slice(0, 600),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admin_requests/${requestId}`);
  }
}

