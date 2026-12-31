import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import { findOfficialRosterMatch } from './data/officialRoster';
import {
  appointMemberAsAdmin,
  approveContributionRequest,
  approveSignupRequest,
  bulkRegisterMembers,
  deleteUserAvatar,
  fetchAdminRequests,
  fetchAdministrators,
  fetchAllUserAvatars,
  fetchApprovedContributions,
  fetchAuditLogs,
  fetchContributionRequests,
  fetchMemberRecord,
  fetchMembers,
  fetchMonthlyMemberStatuses,
  fetchNotifications,
  fetchProjectSettings,
  fetchRegistrationStatus,
  fetchSignupRequests,
  fetchUserAvatar,
  markNotificationRead,
  registerMember,
  rejectContributionRequest,
  rejectSignupRequest,
  resolveAuthorizedSession,
  respondToAdminRequest,
  saveUserAvatar,
  selfRegisterAsMember,
  submitAdminRequest,
  submitContributionRequest,
  upsertAdministratorSlot,
} from './lib/firestoreService';
import {
  ActiveSession,
  Administrator,
  AdminRequest,
  AdminRequestCategory,
  AdminRequestStatus,
  AdminRole,
  AdminSlotId,
  AppNotification,
  ApprovedContribution,
  AuditLog,
  ContributionRequest,
  Member,
  MonthlyMemberStatus,
  PROJECT_START_MONTH,
  ProjectSettings,
  RegistrationStatus,
  SignupRequest,
} from './types/futurevault';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { MemberDashboard } from './components/MemberDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { SplashScreen } from './components/SplashScreen';
import { InstallAppModal, OfflineIndicator } from './components/InstallAppModal';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [splashMinDone, setSplashMinDone] = useState(false);
  const [splashFading, setSplashFading] = useState(false);
  const [splashHidden, setSplashHidden] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const manualSignInRef = useRef(false);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);

  const [session, setSession] = useState<ActiveSession | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>(PROJECT_START_MONTH);

  // Public registration capacity status (non-PII doc: registration_status/current)
  const [registrationStatus, setRegistrationStatus] = useState<RegistrationStatus | null>(null);

  // Phone OTP verification state
  const [phoneCodeSent, setPhoneCodeSent] = useState(false);
  const [pendingPhoneNumber, setPendingPhoneNumber] = useState<string | null>(null);

  // Firestore ledger state
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveSettings, setLiveSettings] = useState<ProjectSettings | null>(null);
  const [liveAdmins, setLiveAdmins] = useState<Administrator[]>([]);
  const [liveMembers, setLiveMembers] = useState<Member[]>([]);
  const [liveSignupRequests, setLiveSignupRequests] = useState<SignupRequest[]>([]);
  const [liveMemberRecord, setLiveMemberRecord] = useState<Member | null>(null);
  const [liveRequests, setLiveRequests] = useState<ContributionRequest[]>([]);
  const [liveApproved, setLiveApproved] = useState<ApprovedContribution[]>([]);
  const [liveMonthStatuses, setLiveMonthStatuses] = useState<MonthlyMemberStatus[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<AppNotification[]>([]);
  const [liveAuditLogs, setLiveAuditLogs] = useState<AuditLog[]>([]);
  const [liveAdminRequests, setLiveAdminRequests] = useState<AdminRequest[]>([]);
  const [liveUserAvatars, setLiveUserAvatars] = useState<Record<string, string>>({});

  const refreshRegistrationStatus = useCallback(async () => {
    try {
      const status = await fetchRegistrationStatus();
      setRegistrationStatus(status);
    } catch (err) {
      console.error('Failed to fetch registration status:', err);
    }
  }, []);

  const clearLedgerState = useCallback(() => {
    setLiveSettings(null);
    setLiveAdmins([]);
    setLiveMembers([]);
    setLiveSignupRequests([]);
    setLiveMemberRecord(null);
    setLiveRequests([]);
    setLiveApproved([]);
    setLiveMonthStatuses([]);
    setLiveNotifications([]);
    setLiveAuditLogs([]);
    setLiveAdminRequests([]);
    setLiveUserAvatars({});
  }, []);

  const loadLiveData = useCallback(
    async (activeSession: ActiveSession, monthKey: string) => {
      setLiveLoading(true);
      try {
        if (activeSession.accountType === 'ADMIN') {
          const [
            settings,
            admins,
            members,
            signupReqs,
            requests,
            adminReqs,
            approved,
            monthStatuses,
            logs,
            avatars,
          ] = await Promise.all([
            fetchProjectSettings(),
            fetchAdministrators(),
            fetchMembers(),
            fetchSignupRequests(),
            fetchContributionRequests(),
            fetchAdminRequests(),
            fetchApprovedContributions(),
            fetchMonthlyMemberStatuses(monthKey),
            fetchAuditLogs(),
            fetchAllUserAvatars(),
          ]);
          setLiveSettings(settings);
          setLiveAdmins(admins);
          setLiveMembers(members);
          setLiveSignupRequests(signupReqs);
          setLiveRequests(requests);
          setLiveAdminRequests(adminReqs);
          setLiveApproved(approved);
          setLiveMonthStatuses(monthStatuses);
          setLiveAuditLogs(logs);
          setLiveUserAvatars(avatars);
          const myPhoto = avatars[activeSession.uid];
          if (myPhoto) {
            setSession((prev) =>
              prev && prev.uid === activeSession.uid ? { ...prev, photoDataUrl: myPhoto } : prev
            );
          }
        } else if (activeSession.memberId) {
          const [settings, memberRecord, requests, adminReqs, approved, notifications, myPhoto] =
            await Promise.all([
              fetchProjectSettings(),
              fetchMemberRecord(activeSession.memberId),
              fetchContributionRequests(activeSession.uid),
              fetchAdminRequests(activeSession.uid),
              fetchApprovedContributions(activeSession.uid),
              fetchNotifications(activeSession.uid),
              fetchUserAvatar(activeSession.uid),
            ]);
          setLiveSettings(settings);
          setLiveMemberRecord(memberRecord);
          setLiveRequests(requests);
          setLiveAdminRequests(adminReqs);
          setLiveApproved(approved);
          setLiveNotifications(notifications);
          if (myPhoto) {
            setSession((prev) =>
              prev && prev.uid === activeSession.uid ? { ...prev, photoDataUrl: myPhoto } : prev
            );
          }
        }
      } catch (err) {
        console.error('Failed to load FUTUREVAULT data:', err);
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to load ledger records. Please verify your permissions and try again.'
        );
      } finally {
        setLiveLoading(false);
      }
    },
    []
  );

  const resetRecaptcha = useCallback(() => {
    try {
      recaptchaRef.current?.clear();
    } catch {
      // ignore cleanup error
    }
    recaptchaRef.current = null;
  }, []);

  // Ensure the branded splash screen displays for 3 seconds on initial load
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSplashMinDone(true);
    }, 2800);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!authReady || !splashMinDone) return;
    setSplashFading(true);
    const hideTimer = window.setTimeout(() => {
      setSplashHidden(true);
    }, 500);
    return () => window.clearTimeout(hideTimer);
  }, [authReady, splashMinDone]);

  // Load public registration slot status on mount
  useEffect(() => {
    void refreshRegistrationStatus();
  }, [refreshRegistrationStatus]);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (manualSignInRef.current) {
        setAuthReady(true);
        return;
      }
      if (!user) {
        setSession(null);
        setAuthReady(true);
        return;
      }
      const savedPortal =
        sessionStorage.getItem('fv_portal_mode') === 'ADMIN' ? 'ADMIN' : 'MEMBER';
      setAuthLoading(true);
      setAuthError(null);
      try {
        const res = await resolveAuthorizedSession(user, savedPortal);
        if (res.session) {
          setSession(res.session);
          await Promise.all([
            loadLiveData(res.session, selectedMonth),
            refreshRegistrationStatus(),
          ]);
        } else {
          await signOut(auth);
          setSession(null);
          setAuthError(res.error || 'No FUTUREVAULT account found for these credentials.');
        }
      } catch (err) {
        await signOut(auth);
        setSession(null);
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Authorization verification failed. Please try again.'
        );
      } finally {
        setAuthLoading(false);
        setAuthReady(true);
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload monthly monitoring statuses when admin changes selectedMonth
  useEffect(() => {
    if (session?.accountType === 'ADMIN') {
      void fetchMonthlyMemberStatuses(selectedMonth)
        .then(setLiveMonthStatuses)
        .catch(() => setLiveMonthStatuses([]));
    }
  }, [selectedMonth, session?.accountType]);

  // Helpers to map Firebase Auth errors to clear plain-language messages
  const formatAuthError = (err: unknown, fallback: string): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in popup was closed before completing authentication.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'This domain is not allowlisted in Firebase Authentication (Settings → Authorized domains).';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'This sign-in method is not yet enabled in the Firebase Console (Authentication → Sign-in method). Enable Email/Password or Phone there, or use Google.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Please switch to "Sign In" instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Please choose a stronger password (at least 6 characters).';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') {
      return 'Invalid email or password.';
    }
    if (code === 'auth/invalid-phone-number') {
      return 'Enter a valid phone number including country code (for example, +250788123456).';
    }
    if (code === 'auth/invalid-verification-code') {
      return 'Incorrect 6-digit verification code. Please check the SMS and try again.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    return err instanceof Error ? err.message : fallback;
  };

  // Sign-In Actions
  const handleGoogleSignIn = async (accountType: 'MEMBER' | 'ADMIN') => {
    manualSignInRef.current = true;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const res = await resolveAuthorizedSession(cred.user, accountType);
      if (res.session) {
        sessionStorage.setItem('fv_portal_mode', res.session.accountType);
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(res.session);
        await Promise.all([
          loadLiveData(res.session, PROJECT_START_MONTH),
          refreshRegistrationStatus(),
        ]);
        return;
      }
      await signOut(auth);
      setAuthError(res.error || 'No FUTUREVAULT account found for this Google email.');
    } catch (err) {
      setAuthError(formatAuthError(err, 'Google Sign-In failed.'));
    } finally {
      manualSignInRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleEmailSignIn = async (
    email: string,
    password: string,
    accountType: 'MEMBER' | 'ADMIN'
  ) => {
    manualSignInRef.current = true;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const res = await resolveAuthorizedSession(cred.user, accountType);
      if (res.session) {
        sessionStorage.setItem('fv_portal_mode', res.session.accountType);
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(res.session);
        await Promise.all([
          loadLiveData(res.session, PROJECT_START_MONTH),
          refreshRegistrationStatus(),
        ]);
        return;
      }
      await signOut(auth);
      setAuthError(res.error || 'No FUTUREVAULT account found for this email.');
    } catch (err) {
      setAuthError(formatAuthError(err, 'Sign-in failed.'));
    } finally {
      manualSignInRef.current = false;
      setAuthLoading(false);
    }
  };

  const handlePasswordReset = async (email: string) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      setAuthError(formatAuthError(err, 'Could not send password recovery email.'));
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  // Official Roster Self-Registration Actions (strictly matched against 45-member S5MS2A list)
  const handleGoogleSignUp = async (fullName: string) => {
    const match = findOfficialRosterMatch(fullName);
    if (!match) {
      setAuthError(
        'Please enter your exact full name as it appears on the official Class S5MS2A 45-member list before continuing with Google.'
      );
      return;
    }
    manualSignInRef.current = true;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const existing = await resolveAuthorizedSession(cred.user, 'MEMBER');
      if (existing.session) {
        sessionStorage.setItem('fv_portal_mode', existing.session.accountType);
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(existing.session);
        await loadLiveData(existing.session, PROJECT_START_MONTH);
        return;
      }
      try {
        const newSession = await selfRegisterAsMember(cred.user, {
          fullName: match.fullName,
        });
        sessionStorage.setItem('fv_portal_mode', 'MEMBER');
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(newSession);
        await Promise.all([
          loadLiveData(newSession, PROJECT_START_MONTH),
          refreshRegistrationStatus(),
        ]);
      } catch (regErr) {
        await signOut(auth).catch(() => {});
        throw regErr;
      }
    } catch (err) {
      setAuthError(formatAuthError(err, 'Google Sign-Up failed.'));
    } finally {
      manualSignInRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleEmailSignUp = async (data: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
  }) => {
    const match = findOfficialRosterMatch(data.fullName);
    if (!match) {
      setAuthError(
        'Your full name does not match any entry on the official Class S5MS2A 45-member list. Please check spelling and try again (name order may vary).'
      );
      return;
    }
    manualSignInRef.current = true;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, data.email.trim(), data.password);
      await updateProfile(cred.user, { displayName: match.fullName }).catch(() => {});
      void sendEmailVerification(cred.user).catch(() => {});

      try {
        const newSession = await selfRegisterAsMember(cred.user, {
          fullName: match.fullName,
          phone: data.phone.trim(),
        });
        sessionStorage.setItem('fv_portal_mode', 'MEMBER');
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(newSession);
        await Promise.all([
          loadLiveData(newSession, PROJECT_START_MONTH),
          refreshRegistrationStatus(),
        ]);
      } catch (regErr) {
        await signOut(auth).catch(() => {});
        throw regErr;
      }
    } catch (err) {
      setAuthError(formatAuthError(err, 'Could not create your member account.'));
    } finally {
      manualSignInRef.current = false;
      setAuthLoading(false);
    }
  };

  // Phone Number Authentication (SMS OTP via Firebase Phone Auth)
  const handleSendPhoneCode = async (rawPhone: string, mode: 'SIGN_IN' | 'SIGN_UP', fullName?: string) => {
    if (mode === 'SIGN_UP') {
      const match = findOfficialRosterMatch(fullName || '');
      if (!match) {
        setAuthError(
          'Your full name does not match any entry on the official Class S5MS2A 45-member list. Please enter your exact registered name before requesting an SMS code.'
        );
        return;
      }
    }
    const cleaned = rawPhone.trim().replace(/\s+/g, '');
    if (!cleaned.startsWith('+') || cleaned.length < 10) {
      setAuthError('Include your country code with a leading "+" (for example, +250788123456).');
      return;
    }
    setAuthError(null);
    setAuthLoading(true);
    try {
      resetRecaptcha();
      const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;
      const result = await signInWithPhoneNumber(auth, cleaned, verifier);
      confirmationRef.current = result;
      setPendingPhoneNumber(cleaned);
      setPhoneCodeSent(true);
    } catch (err) {
      resetRecaptcha();
      setAuthError(formatAuthError(err, 'Could not send SMS verification code.'));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyPhoneCode = async (data: {
    code: string;
    mode: 'SIGN_IN' | 'SIGN_UP';
    accountType: 'MEMBER' | 'ADMIN';
    fullName?: string;
  }) => {
    if (!confirmationRef.current) {
      setAuthError('Verification session expired. Please request a new SMS code.');
      return;
    }
    manualSignInRef.current = true;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await confirmationRef.current.confirm(data.code.trim());
      confirmationRef.current = null;
      setPhoneCodeSent(false);
      setPendingPhoneNumber(null);
      resetRecaptcha();

      const existing = await resolveAuthorizedSession(
        cred.user,
        data.mode === 'SIGN_IN' ? data.accountType : 'MEMBER'
      );
      if (existing.session) {
        sessionStorage.setItem('fv_portal_mode', existing.session.accountType);
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(existing.session);
        await Promise.all([
          loadLiveData(existing.session, PROJECT_START_MONTH),
          refreshRegistrationStatus(),
        ]);
        return;
      }

      if (data.mode === 'SIGN_UP') {
        try {
          const newSession = await selfRegisterAsMember(cred.user, {
            fullName: data.fullName?.trim() || '',
            phone: cred.user.phoneNumber || undefined,
          });
          sessionStorage.setItem('fv_portal_mode', 'MEMBER');
          setSelectedMonth(PROJECT_START_MONTH);
          setSession(newSession);
          await Promise.all([
            loadLiveData(newSession, PROJECT_START_MONTH),
            refreshRegistrationStatus(),
          ]);
          return;
        } catch (regErr) {
          await signOut(auth).catch(() => {});
          throw regErr;
        }
      }

      await signOut(auth);
      setAuthError(
        existing.error ||
          'No FUTUREVAULT account is linked to this phone number yet. Please switch to "Sign Up" and enter your official Class S5MS2A full name.'
      );
    } catch (err) {
      setAuthError(formatAuthError(err, 'Verification failed.'));
    } finally {
      manualSignInRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleCancelPhoneFlow = () => {
    confirmationRef.current = null;
    setPhoneCodeSent(false);
    setPendingPhoneNumber(null);
    resetRecaptcha();
  };

  const handleSignOut = async () => {
    sessionStorage.removeItem('fv_portal_mode');
    handleCancelPhoneFlow();
    await signOut(auth);
    setSession(null);
    clearLedgerState();
    await refreshRegistrationStatus();
  };

  // Ledger Action Handlers
  const handleSubmitContribution = async (data: {
    amountRwf: number;
    contributionMonth: string;
    handoverDate: string;
    reference: string;
    description: string;
  }) => {
    if (!session) return;
    await submitContributionRequest(session, data);
    await loadLiveData(session, selectedMonth);
  };

  const handleApproveRequest = async (requestId: string) => {
    if (!session || session.adminRole !== 'Project Manager') {
      throw new Error('Only the Project Manager can approve contribution requests.');
    }
    await approveContributionRequest(session, requestId);
    await loadLiveData(session, selectedMonth);
  };

  const handleRejectRequest = async (requestId: string, reason: string) => {
    if (!session || session.adminRole !== 'Project Manager') {
      throw new Error('Only the Project Manager can reject contribution requests.');
    }
    await rejectContributionRequest(session, requestId, reason);
    await loadLiveData(session, selectedMonth);
  };

  const handleApproveSignup = async (applicantUid: string) => {
    if (!session || session.adminRole !== 'Project Manager') {
      throw new Error('Only the Project Manager can approve member sign-up requests.');
    }
    const result = await approveSignupRequest(session, applicantUid);
    await Promise.all([
      loadLiveData(session, selectedMonth),
      refreshRegistrationStatus(),
    ]);
    return result;
  };

  const handleRejectSignup = async (applicantUid: string, reason: string) => {
    if (!session || session.adminRole !== 'Project Manager') {
      throw new Error('Only the Project Manager can reject member sign-up requests.');
    }
    await rejectSignupRequest(session, applicantUid, reason);
    await loadLiveData(session, selectedMonth);
  };

  const handleSaveAdminSlot = async (
    slotId: AdminSlotId,
    role: AdminRole,
    fullName: string,
    email: string,
    phone?: string
  ) => {
    if (!session) return;
    await upsertAdministratorSlot(session, slotId, role, fullName, email, phone);
    await loadLiveData(session, selectedMonth);
  };

  const handleAppointMemberAsAdmin = async (
    member: Member,
    slotId: AdminSlotId,
    role: AdminRole
  ) => {
    if (!session || session.adminRole !== 'Project Manager') {
      throw new Error('Only the Project Manager can appoint administrators.');
    }
    await appointMemberAsAdmin(session, member, slotId, role);
    await loadLiveData(session, selectedMonth);
  };

  const handleRegisterMember = async (data: {
    memberNumber: number;
    fullName: string;
    email: string;
    phone?: string;
  }) => {
    if (!session) return;
    await registerMember(session, data);
    await Promise.all([
      loadLiveData(session, selectedMonth),
      refreshRegistrationStatus(),
    ]);
  };

  const handleBulkImportMembers = async (
    rows: { memberNumber: number; fullName: string; email: string; phone?: string }[]
  ): Promise<number> => {
    if (!session) return 0;
    const count = await bulkRegisterMembers(session, rows);
    await Promise.all([
      loadLiveData(session, selectedMonth),
      refreshRegistrationStatus(),
    ]);
    return count;
  };

  const handleMarkNotificationRead = async (id: string) => {
    await markNotificationRead(id);
    setLiveNotifications((prev) =>
      prev.map((n) => (n.notificationId === id ? { ...n, read: true } : n))
    );
  };

  const handleUpdateAvatar = async (photoDataUrl: string) => {
    if (!session) return;
    await saveUserAvatar(session.uid, photoDataUrl);
    setSession((prev) => (prev ? { ...prev, photoDataUrl } : prev));
    setLiveUserAvatars((prev) => ({ ...prev, [session.uid]: photoDataUrl }));
  };

  const handleRemoveAvatar = async () => {
    if (!session) return;
    await deleteUserAvatar(session.uid);
    setSession((prev) => (prev ? { ...prev, photoDataUrl: undefined } : prev));
    setLiveUserAvatars((prev) => {
      const next = { ...prev };
      delete next[session.uid];
      return next;
    });
  };

  const handleSubmitAdminRequest = async (data: {
    category: AdminRequestCategory;
    subject: string;
    message: string;
  }) => {
    if (!session) return;
    await submitAdminRequest(session, data);
    await loadLiveData(session, selectedMonth);
  };

  const handleRespondAdminRequest = async (
    requestId: string,
    status: AdminRequestStatus,
    reply: string
  ) => {
    if (!session || session.accountType !== 'ADMIN') {
      throw new Error('Only administrators can respond to member requests.');
    }
    await respondToAdminRequest(session, requestId, status, reply);
    await loadLiveData(session, selectedMonth);
  };

  return (
    <ErrorBoundary>
      {!splashHidden && <SplashScreen fadingOut={splashFading} />}
      {!authReady ? (
        <div className="min-h-screen bg-[#182b4d]" />
      ) : !session ? (
        <LoginView
          registrationStatus={registrationStatus}
          onGoogleSignIn={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onPasswordReset={handlePasswordReset}
          onGoogleSignUp={handleGoogleSignUp}
          onEmailSignUp={handleEmailSignUp}
          onSendPhoneCode={handleSendPhoneCode}
          onVerifyPhoneCode={handleVerifyPhoneCode}
          onCancelPhoneFlow={handleCancelPhoneFlow}
          phoneCodeSent={phoneCodeSent}
          pendingPhoneNumber={pendingPhoneNumber}
          authLoading={authLoading}
          authError={authError}
          clearError={() => setAuthError(null)}
          onOpenInstallModal={() => setInstallModalOpen(true)}
        />
      ) : session.accountType === 'MEMBER' ? (
        <MemberDashboard
          session={session}
          settings={liveSettings}
          memberRecord={liveMemberRecord}
          requests={liveRequests}
          adminRequests={liveAdminRequests}
          approvedContributions={liveApproved}
          notifications={liveNotifications}
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
          onSubmitContribution={handleSubmitContribution}
          onSubmitAdminRequest={handleSubmitAdminRequest}
          onUpdateAvatar={handleUpdateAvatar}
          onRemoveAvatar={handleRemoveAvatar}
          onOpenInstallModal={() => setInstallModalOpen(true)}
          onMarkNotificationRead={handleMarkNotificationRead}
          onSignOut={handleSignOut}
          loading={liveLoading}
        />
      ) : (
        <AdminDashboard
          session={session}
          settings={liveSettings}
          administrators={liveAdmins}
          members={liveMembers}
          userAvatars={liveUserAvatars}
          signupRequests={liveSignupRequests}
          requests={liveRequests}
          adminRequests={liveAdminRequests}
          approvedContributions={liveApproved}
          monthStatuses={liveMonthStatuses}
          auditLogs={liveAuditLogs}
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
          onApproveRequest={handleApproveRequest}
          onRejectRequest={handleRejectRequest}
          onRespondAdminRequest={handleRespondAdminRequest}
          onApproveSignup={handleApproveSignup}
          onRejectSignup={handleRejectSignup}
          onSaveAdminSlot={handleSaveAdminSlot}
          onAppointMemberAsAdmin={handleAppointMemberAsAdmin}
          onRegisterMember={handleRegisterMember}
          onBulkImportMembers={handleBulkImportMembers}
          onUpdateAvatar={handleUpdateAvatar}
          onRemoveAvatar={handleRemoveAvatar}
          onOpenInstallModal={() => setInstallModalOpen(true)}
          onSignOut={handleSignOut}
          loading={liveLoading}
        />
      )}
      <InstallAppModal
        readyToShow={splashHidden}
        externalOpen={installModalOpen}
        onExternalClose={() => setInstallModalOpen(false)}
      />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
