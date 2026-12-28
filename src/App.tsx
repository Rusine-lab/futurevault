import { useCallback, useEffect, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import {
  approveContributionRequest,
  approveSignupRequest,
  bulkRegisterMembers,
  fetchAdministrators,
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
  markNotificationRead,
  registerMember,
  rejectContributionRequest,
  rejectSignupRequest,
  resolveAuthorizedSession,
  submitContributionRequest,
  submitSignupRequest,
  upsertAdministratorSlot,
} from './lib/firestoreService';
import {
  ActiveSession,
  Administrator,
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

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [splashMinDone, setSplashMinDone] = useState(false);
  const [splashFading, setSplashFading] = useState(false);
  const [splashHidden, setSplashHidden] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const manualSignInRef = useRef(false);
  const signupFlowRef = useRef(false);

  const [session, setSession] = useState<ActiveSession | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>(PROJECT_START_MONTH);

  // Public registration capacity status (non-PII doc: registration_status/current)
  const [registrationStatus, setRegistrationStatus] = useState<RegistrationStatus | null>(null);

  // Self-registration flow state
  const [signupAuthUser, setSignupAuthUser] = useState<User | null>(null);
  const [pendingSignup, setPendingSignup] = useState<SignupRequest | null>(null);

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
            approved,
            monthStatuses,
            logs,
          ] = await Promise.all([
            fetchProjectSettings(),
            fetchAdministrators(),
            fetchMembers(),
            fetchSignupRequests(),
            fetchContributionRequests(),
            fetchApprovedContributions(),
            fetchMonthlyMemberStatuses(monthKey),
            fetchAuditLogs(),
          ]);
          setLiveSettings(settings);
          setLiveAdmins(admins);
          setLiveMembers(members);
          setLiveSignupRequests(signupReqs);
          setLiveRequests(requests);
          setLiveApproved(approved);
          setLiveMonthStatuses(monthStatuses);
          setLiveAuditLogs(logs);
        } else if (activeSession.memberId) {
          const [settings, memberRecord, requests, approved, notifications] =
            await Promise.all([
              fetchProjectSettings(),
              fetchMemberRecord(activeSession.memberId),
              fetchContributionRequests(activeSession.uid),
              fetchApprovedContributions(activeSession.uid),
              fetchNotifications(activeSession.uid),
            ]);
          setLiveSettings(settings);
          setLiveMemberRecord(memberRecord);
          setLiveRequests(requests);
          setLiveApproved(approved);
          setLiveNotifications(notifications);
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
      if (manualSignInRef.current || signupFlowRef.current) {
        setAuthReady(true);
        return;
      }
      if (!user) {
        setSession(null);
        setPendingSignup(null);
        setSignupAuthUser(null);
        setAuthReady(true);
        return;
      }
      setAuthLoading(true);
      setAuthError(null);
      try {
        const res = await resolveAuthorizedSession(user, 'MEMBER');
        if (res.session) {
          setPendingSignup(null);
          setSignupAuthUser(null);
          setSession(res.session);
          await Promise.all([
            loadLiveData(res.session, selectedMonth),
            refreshRegistrationStatus(),
          ]);
        } else if (res.pendingSignup) {
          setSession(null);
          setSignupAuthUser(null);
          setPendingSignup(res.pendingSignup);
        } else {
          await signOut(auth);
          setSession(null);
          setPendingSignup(null);
          setAuthError(res.error || 'Account is not authorized for Class S5MS2A.');
        }
      } catch (err) {
        await signOut(auth);
        setSession(null);
        setPendingSignup(null);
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

  // Auth Actions
  const handleGoogleSignIn = async (accountType: 'MEMBER' | 'ADMIN') => {
    manualSignInRef.current = true;
    signupFlowRef.current = false;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const res = await resolveAuthorizedSession(cred.user, accountType);
      if (res.session) {
        setPendingSignup(null);
        setSignupAuthUser(null);
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(res.session);
        await Promise.all([
          loadLiveData(res.session, PROJECT_START_MONTH),
          refreshRegistrationStatus(),
        ]);
        return;
      }
      if (res.pendingSignup) {
        setSession(null);
        setSignupAuthUser(null);
        setPendingSignup(res.pendingSignup);
        return;
      }
      await signOut(auth);
      setAuthError(res.error || 'This account is not authorized to access FUTUREVAULT.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing authentication.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('This domain is not allowlisted in Firebase Authentication.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      }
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
    signupFlowRef.current = false;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const res = await resolveAuthorizedSession(cred.user, accountType);
      if (res.session) {
        setPendingSignup(null);
        setSignupAuthUser(null);
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(res.session);
        await Promise.all([
          loadLiveData(res.session, PROJECT_START_MONTH),
          refreshRegistrationStatus(),
        ]);
        return;
      }
      if (res.pendingSignup) {
        setSession(null);
        setSignupAuthUser(null);
        setPendingSignup(res.pendingSignup);
        return;
      }
      await signOut(auth);
      setAuthError(res.error || 'This email is not authorized to access FUTUREVAULT.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Email/Password sign-in is not yet enabled in the Firebase Console (Authentication → Sign-in method). Use Google Sign-In, or enable Email/Password for the 50 accounts.'
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/user-not-found') {
        setAuthError('Invalid email or password.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
      }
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
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Password recovery requires Email/Password sign-in to be enabled in the Firebase Console.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Could not send password recovery email.');
      }
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  // Self-Registration Sign-Up Actions (Admin Approval Required, max 45 members)
  const handleStartSignupWithGoogle = async () => {
    manualSignInRef.current = true;
    signupFlowRef.current = true;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const status = await fetchRegistrationStatus();
      setRegistrationStatus(status);
      if (!status.isOpen || status.registeredCount >= status.maxMembers) {
        signupFlowRef.current = false;
        setAuthError(
          status.registeredCount >= status.maxMembers
            ? 'Registration is closed because all 45 Class S5MS2A member slots are full.'
            : 'Member self-registration is currently closed.'
        );
        return;
      }

      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred.user.emailVerified) {
        signupFlowRef.current = false;
        await signOut(auth);
        setAuthError('Please use a verified email account to request membership.');
        return;
      }

      const res = await resolveAuthorizedSession(cred.user, 'MEMBER');
      if (res.session) {
        signupFlowRef.current = false;
        setPendingSignup(null);
        setSignupAuthUser(null);
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(res.session);
        await loadLiveData(res.session, PROJECT_START_MONTH);
        return;
      }
      if (res.pendingSignup) {
        signupFlowRef.current = false;
        setSignupAuthUser(null);
        setPendingSignup(res.pendingSignup);
        return;
      }

      // Authenticated and eligible to complete Step 2 of Sign-Up form
      setSignupAuthUser(cred.user);
    } catch (err) {
      signupFlowRef.current = false;
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Email verification popup was closed before completing sign-up.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('This domain is not allowlisted in Firebase Authentication.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Could not verify email for sign-up.');
      }
    } finally {
      manualSignInRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleSubmitSignupRequest = async (data: {
    fullName: string;
    phone: string;
    note: string;
  }) => {
    if (!signupAuthUser) {
      setAuthError('Please verify your email first before submitting a sign-up request.');
      return;
    }
    setAuthError(null);
    setAuthLoading(true);
    try {
      const created = await submitSignupRequest(signupAuthUser, data);
      setPendingSignup(created);
      setSignupAuthUser(null);
      signupFlowRef.current = false;
      await refreshRegistrationStatus();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to submit your sign-up request.'
      );
      await refreshRegistrationStatus();
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCancelSignupAuth = async () => {
    signupFlowRef.current = false;
    setSignupAuthUser(null);
    setAuthError(null);
    try {
      await signOut(auth);
    } catch {
      // ignore sign-out errors
    }
  };

  const handleRefreshPendingStatus = async () => {
    if (!auth.currentUser) {
      setPendingSignup(null);
      return;
    }
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await resolveAuthorizedSession(auth.currentUser, 'MEMBER');
      if (res.session) {
        setPendingSignup(null);
        setSignupAuthUser(null);
        setSelectedMonth(PROJECT_START_MONTH);
        setSession(res.session);
        await Promise.all([
          loadLiveData(res.session, PROJECT_START_MONTH),
          refreshRegistrationStatus(),
        ]);
      } else if (res.pendingSignup) {
        setPendingSignup(res.pendingSignup);
        await refreshRegistrationStatus();
      } else {
        setPendingSignup(null);
        await signOut(auth);
        setAuthError(res.error || 'No active sign-up request was found.');
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to refresh approval status.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOutPending = async () => {
    signupFlowRef.current = false;
    setPendingSignup(null);
    setSignupAuthUser(null);
    setAuthError(null);
    await signOut(auth);
    await refreshRegistrationStatus();
  };

  const handleSignOut = async () => {
    signupFlowRef.current = false;
    await signOut(auth);
    setSession(null);
    setPendingSignup(null);
    setSignupAuthUser(null);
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
    email: string
  ) => {
    if (!session) return;
    await upsertAdministratorSlot(session, slotId, role, fullName, email);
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

  return (
    <ErrorBoundary>
      {!splashHidden && <SplashScreen fadingOut={splashFading} />}
      {!authReady ? (
        <div className="min-h-screen bg-[#182b4d]" />
      ) : !session ? (
        <LoginView
          registrationStatus={registrationStatus}
          pendingSignup={pendingSignup}
          signupAuthUser={signupAuthUser}
          onGoogleSignIn={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onPasswordReset={handlePasswordReset}
          onStartSignupWithGoogle={handleStartSignupWithGoogle}
          onSubmitSignupRequest={handleSubmitSignupRequest}
          onCancelSignupAuth={handleCancelSignupAuth}
          onRefreshPendingStatus={handleRefreshPendingStatus}
          onSignOutPending={handleSignOutPending}
          authLoading={authLoading}
          authError={authError}
          clearError={() => setAuthError(null)}
        />
      ) : session.accountType === 'MEMBER' ? (
        <MemberDashboard
          session={session}
          settings={liveSettings}
          memberRecord={liveMemberRecord}
          requests={liveRequests}
          approvedContributions={liveApproved}
          notifications={liveNotifications}
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
          onSubmitContribution={handleSubmitContribution}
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
          signupRequests={liveSignupRequests}
          requests={liveRequests}
          approvedContributions={liveApproved}
          monthStatuses={liveMonthStatuses}
          auditLogs={liveAuditLogs}
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
          onApproveRequest={handleApproveRequest}
          onRejectRequest={handleRejectRequest}
          onApproveSignup={handleApproveSignup}
          onRejectSignup={handleRejectSignup}
          onSaveAdminSlot={handleSaveAdminSlot}
          onRegisterMember={handleRegisterMember}
          onBulkImportMembers={handleBulkImportMembers}
          onSignOut={handleSignOut}
          loading={liveLoading}
        />
      )}
    </ErrorBoundary>
  );
}
