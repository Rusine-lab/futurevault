import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  KeyRound,
  Lock,
  ShieldCheck,
  Users,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  Clock,
  XCircle,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import {
  MAX_MEMBERS,
  PROJECT_CLASS,
  PROJECT_NAME,
  PROJECT_TAGLINE,
  RegistrationStatus,
  SignupRequest,
  formatDateTime,
} from '../types/futurevault';

interface LoginViewProps {
  registrationStatus: RegistrationStatus | null;
  pendingSignup: SignupRequest | null;
  signupAuthUser: User | null;
  onGoogleSignIn: (accountType: 'MEMBER' | 'ADMIN') => Promise<void>;
  onEmailSignIn: (email: string, password: string, accountType: 'MEMBER' | 'ADMIN') => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onStartSignupWithGoogle: () => Promise<void>;
  onSubmitSignupRequest: (data: { fullName: string; phone: string; note: string }) => Promise<void>;
  onCancelSignupAuth: () => Promise<void>;
  onRefreshPendingStatus: () => Promise<void>;
  onSignOutPending: () => Promise<void>;
  authLoading: boolean;
  authError: string | null;
  clearError: () => void;
}

const HERO_IMAGE = '/src/assets/images/futurevault_hero_panel_1798449248790.jpg';

export function LoginView({
  registrationStatus,
  pendingSignup,
  signupAuthUser,
  onGoogleSignIn,
  onEmailSignIn,
  onPasswordReset,
  onStartSignupWithGoogle,
  onSubmitSignupRequest,
  onCancelSignupAuth,
  onRefreshPendingStatus,
  onSignOutPending,
  authLoading,
  authError,
  clearError,
}: LoginViewProps) {
  const [viewMode, setViewMode] = useState<'SIGN_IN' | 'SIGN_UP'>('SIGN_IN');
  const [accountType, setAccountType] = useState<'MEMBER' | 'ADMIN'>('MEMBER');
  const [authMethod, setAuthMethod] = useState<'GOOGLE' | 'EMAIL' | 'RESET'>('GOOGLE');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [imageError, setImageError] = useState(false);

  // Sign-Up form fields
  const [signupFullName, setSignupFullName] = useState(signupAuthUser?.displayName || '');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupNote, setSignupNote] = useState('');
  const [signupSubmitting, setSignupSubmitting] = useState(false);

  const isRegFull =
    registrationStatus !== null &&
    registrationStatus.registeredCount >= MAX_MEMBERS;
  const isRegInitialized =
    registrationStatus !== null && Boolean(registrationStatus.updatedAt);
  const isRegOpen = Boolean(registrationStatus?.isOpen) && !isRegFull;
  const remainingSlots = registrationStatus
    ? Math.max(0, MAX_MEMBERS - registrationStatus.registeredCount)
    : MAX_MEMBERS;

  const switchAccountType = (type: 'MEMBER' | 'ADMIN') => {
    setAccountType(type);
    setResetSent(false);
    clearError();
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onEmailSignIn(email, password, accountType);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetSent(false);
    try {
      await onPasswordReset(email);
      setResetSent(true);
    } catch {
      // handled upstream
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupSubmitting(true);
    try {
      await onSubmitSignupRequest({
        fullName: signupFullName,
        phone: signupPhone,
        note: signupNote,
      });
    } finally {
      setSignupSubmitting(false);
    }
  };

  // Sync display name when Google user authenticates for Sign-Up
  React.useEffect(() => {
    if (signupAuthUser?.displayName && !signupFullName) {
      setSignupFullName(signupAuthUser.displayName);
    }
  }, [signupAuthUser, signupFullName]);

  const showSignupForm = viewMode === 'SIGN_UP' || Boolean(signupAuthUser);

  return (
    <div className="min-h-screen w-full bg-slate-50 grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Architectural Navy Hero Panel */}
      <aside className="relative lg:col-span-5 xl:col-span-6 bg-navy-950 text-white flex flex-col justify-between overflow-hidden min-h-[280px] lg:min-h-screen">
        {!imageError ? (
          <img
            src={HERO_IMAGE}
            alt="Modern dark navy glass and brass architectural facade representing FUTUREVAULT"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-navy-950 via-navy-850 to-teal-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/70 to-navy-950/40" />

        {/* Official Brand Logo */}
        <div className="relative z-10 px-8 pt-8 lg:px-12 lg:pt-12">
          <img
            src="/assets/aistudio/Old_Money_Elegant_Monogram_Letter_Crown_Logo_06fb5dda.png"
            alt="FUTUREVAULT official logo"
            className="w-36 h-36 sm:w-44 sm:h-44 lg:w-52 lg:h-52 object-contain rounded-2xl border border-white/10 shadow-2xl bg-[#182b4d]"
          />
        </div>

        {/* Hero Copy */}
        <div className="relative z-10 px-8 py-10 lg:px-12 lg:pb-12 max-w-xl">
          <p className="text-xs font-medium tracking-wider text-gold-400 mb-3">
            Class {PROJECT_CLASS} · January 2027 – December 2028
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-bold tracking-tight text-white leading-[1.12] mb-4 [text-wrap:balance]">
            {PROJECT_TAGLINE}
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-8">
            Dedicated financial record-keeping and monthly contribution monitoring for 45 authorized members and five executive administrators.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-6 border-t border-white/15">
            <div>
              <div className="font-display text-sm font-semibold text-white">24-Month Horizon</div>
              <div className="text-xs text-slate-300 mt-1">Jan 2027 – Dec 2028 cycle</div>
            </div>
            <div>
              <div className="font-display text-sm font-semibold text-white">Verified Approvals</div>
              <div className="text-xs text-slate-300 mt-1">Confirmed outside the app</div>
            </div>
            <div>
              <div className="font-display text-sm font-semibold text-gold-400">Full Audit Trail</div>
              <div className="text-xs text-slate-300 mt-1">Locked ledger & PDF/Excel</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Authentication & Sign-Up Panel */}
      <main className="lg:col-span-7 xl:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-16 bg-slate-50">
        <div className="w-full max-w-[460px]">
          {/* State 1: Signed-in user whose Sign-Up Request is PENDING or REJECTED */}
          {pendingSignup ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
              <div className="flex items-start gap-3 mb-5">
                {pendingSignup.status === 'PENDING' ? (
                  <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <h2 className="font-display text-xl font-bold text-navy-900">
                    {pendingSignup.status === 'PENDING'
                      ? 'Account Pending Approval'
                      : 'Sign-Up Request Declined'}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {pendingSignup.status === 'PENDING'
                      ? 'Your registration has been received. A Project Manager must verify and approve your membership before you can access the dashboard.'
                      : 'Your request to join Class S5MS2A could not be approved by the Project Manager.'}
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs mb-5">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Full Name</span>
                  <span className="font-medium text-navy-900 text-right">{pendingSignup.fullName}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Email</span>
                  <span className="font-mono text-navy-900 text-right truncate">{pendingSignup.email}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Submitted</span>
                  <span className="font-mono text-slate-700 text-right tabular-nums">
                    {formatDateTime(pendingSignup.createdAt)}
                  </span>
                </div>
                {pendingSignup.status === 'REJECTED' && pendingSignup.rejectionReason && (
                  <div className="pt-2 border-t border-slate-200 text-red-700">
                    <strong>Reason:</strong> {pendingSignup.rejectionReason}
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                {pendingSignup.status === 'PENDING' && (
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={onRefreshPendingStatus}
                    className="flex-1 inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Check Approval Status
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOutPending}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h2 className="font-display text-2xl font-bold text-navy-900 tracking-tight">
                  {showSignupForm ? `Join ${PROJECT_NAME}` : `Sign in to ${PROJECT_NAME}`}
                </h2>
                <p className="text-sm text-slate-600 mt-1.5">
                  {showSignupForm
                    ? `Request membership for Class ${PROJECT_CLASS}. All accounts require administrator approval.`
                    : `Access is restricted strictly to approved Class ${PROJECT_CLASS} members and authorized administrators.`}
                </p>
              </div>

              {/* Primary Mode Switch: Sign In / Sign Up */}
              {!signupAuthUser && (
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 gap-1 p-1 bg-slate-200/75 rounded-lg mb-5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!showSignupForm}
                    onClick={() => {
                      clearError();
                      setViewMode('SIGN_IN');
                    }}
                    className={`py-2 px-3 text-sm font-medium rounded-md transition-all whitespace-nowrap ${
                      !showSignupForm
                        ? 'bg-white text-navy-900 shadow-sm'
                        : 'text-slate-600 hover:text-navy-900'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={showSignupForm}
                    onClick={() => {
                      clearError();
                      setViewMode('SIGN_UP');
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-sm font-medium rounded-md transition-all whitespace-nowrap ${
                      showSignupForm
                        ? 'bg-white text-navy-900 shadow-sm'
                        : 'text-slate-600 hover:text-navy-900'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    Sign Up
                  </button>
                </div>
              )}

              {/* SIGN-IN PANEL */}
              {!showSignupForm && (
                <>
                  {/* Account Type Segmented Selector */}
                  <div
                    role="tablist"
                    aria-label="Account type"
                    className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg mb-5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={accountType === 'MEMBER'}
                      onClick={() => switchAccountType('MEMBER')}
                      className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-md transition-all whitespace-nowrap shrink-0 ${
                        accountType === 'MEMBER'
                          ? 'bg-navy-900 text-white'
                          : 'text-slate-600 hover:text-navy-900'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      Member Account
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={accountType === 'ADMIN'}
                      onClick={() => switchAccountType('ADMIN')}
                      className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-md transition-all whitespace-nowrap shrink-0 ${
                        accountType === 'ADMIN'
                          ? 'bg-navy-900 text-white'
                          : 'text-slate-600 hover:text-navy-900'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      Administrator
                    </button>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7">
                    <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-slate-100">
                      <div>
                        <h3 className="font-display text-base font-semibold text-navy-900">
                          {accountType === 'MEMBER' ? 'Member Access Portal' : 'Administrator Console'}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                          {accountType === 'MEMBER'
                            ? 'View your personal contributions, monthly status, and submit contribution requests.'
                            : 'Strictly for the 5 assigned roles. Members cannot create administrator accounts.'}
                        </p>
                      </div>
                      <Lock className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
                    </div>

                    {authError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 p-3.5 mb-5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed"
                      >
                        <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                        <span>{authError}</span>
                      </div>
                    )}

                    {resetSent && (
                      <div className="flex items-start gap-2.5 p-3.5 mb-5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900 leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                        <span>Password recovery email sent if that address has an active email/password login.</span>
                      </div>
                    )}

                    {authMethod === 'GOOGLE' && (
                      <div className="space-y-4">
                        <button
                          type="button"
                          disabled={authLoading}
                          onClick={() => onGoogleSignIn(accountType)}
                          className="w-full h-11 inline-flex items-center justify-center gap-3 px-4 rounded-lg bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-60 transition-colors"
                        >
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              fill="#FFFFFF"
                              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            />
                            <path
                              fill="#CBD5E1"
                              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            />
                            <path
                              fill="#E2E8F0"
                              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            />
                            <path
                              fill="#D1A34A"
                              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            />
                          </svg>
                          {authLoading ? 'Verifying authorization...' : `Continue with Google (${accountType === 'MEMBER' ? 'Member' : 'Admin'})`}
                        </button>

                        <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
                          <button
                            type="button"
                            onClick={() => {
                              clearError();
                              setAuthMethod('EMAIL');
                            }}
                            className="hover:text-teal-700 font-medium transition-colors"
                          >
                            Use email & password
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              clearError();
                              setAuthMethod('RESET');
                            }}
                            className="hover:text-teal-700 font-medium transition-colors"
                          >
                            Recover password
                          </button>
                        </div>
                      </div>
                    )}

                    {authMethod === 'EMAIL' && (
                      <form onSubmit={handleEmailSubmit} className="space-y-4">
                        <div>
                          <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                            Authorized Email Address
                          </label>
                          <input
                            id="login-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                          />
                        </div>
                        <div>
                          <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                            Password
                          </label>
                          <input
                            id="login-password"
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          Passwords are verified strictly by Firebase Authentication and are never stored in the database.
                        </p>
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-60 transition-colors"
                        >
                          <KeyRound className="w-4 h-4" />
                          {authLoading ? 'Signing in...' : 'Sign In'}
                        </button>
                        <div className="flex items-center justify-between pt-1 text-xs text-slate-600">
                          <button
                            type="button"
                            onClick={() => {
                              clearError();
                              setAuthMethod('GOOGLE');
                            }}
                            className="hover:text-navy-900 font-medium"
                          >
                            Back to Google Sign-In
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              clearError();
                              setAuthMethod('RESET');
                            }}
                            className="hover:text-teal-700 font-medium"
                          >
                            Forgot password?
                          </button>
                        </div>
                      </form>
                    )}

                    {authMethod === 'RESET' && (
                      <form onSubmit={handleResetSubmit} className="space-y-4">
                        <div>
                          <label htmlFor="reset-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                            Registered Email Address
                          </label>
                          <input
                            id="reset-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60 transition-colors"
                        >
                          Send Recovery Link
                        </button>
                        <div className="pt-1 text-xs text-slate-600">
                          <button
                            type="button"
                            onClick={() => {
                              clearError();
                              setResetSent(false);
                              setAuthMethod('GOOGLE');
                            }}
                            className="hover:text-navy-900 font-medium"
                          >
                            Back to Sign In
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Live Member Capacity Summary Footer */}
                  <div className="mt-5 flex items-center justify-between text-xs text-slate-600 px-1">
                    <span>
                      {isRegFull
                        ? 'Registration Closed · 45 / 45 full'
                        : isRegOpen
                          ? `Member sign-up open · ${remainingSlots} of ${MAX_MEMBERS} slots left`
                          : `Member roster capacity: ${MAX_MEMBERS} seats`}
                    </span>
                    {!isRegFull && (
                      <button
                        type="button"
                        onClick={() => {
                          clearError();
                          setViewMode('SIGN_UP');
                        }}
                        className="font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        Request Access
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* SIGN-UP PANEL (Strictly Member Requests, Capped at 45) */}
              {showSignupForm && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7">
                  <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-slate-100">
                    <div>
                      <h3 className="font-display text-base font-semibold text-navy-900">
                        Member Sign-Up Request
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        {isRegFull
                          ? 'All 45 Class S5MS2A member slots have been filled.'
                          : 'Member accounts only. Approved solely by the Project Manager.'}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-navy-900 tabular-nums shrink-0">
                      {registrationStatus?.registeredCount ?? 0} / {MAX_MEMBERS}
                    </span>
                  </div>

                  {authError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3.5 mb-5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      <span>{authError}</span>
                    </div>
                  )}

                  {isRegFull ? (
                    <div className="text-center py-6 space-y-3">
                      <Lock className="w-8 h-8 text-red-600 mx-auto" />
                      <div className="font-display text-base font-bold text-navy-900">
                        Registration Closed
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed max-w-xs mx-auto">
                        All <strong>{MAX_MEMBERS}</strong> Class {PROJECT_CLASS} member accounts are filled. New sign-ups are closed permanently.
                      </p>
                      <button
                        type="button"
                        onClick={() => setViewMode('SIGN_IN')}
                        className="mt-2 h-9 px-4 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800"
                      >
                        Return to Sign In
                      </button>
                    </div>
                  ) : !isRegInitialized ? (
                    <div className="text-center py-6 space-y-3">
                      <Clock className="w-8 h-8 text-amber-600 mx-auto" />
                      <div className="font-display text-base font-bold text-navy-900">
                        Sign-Up Opening Soon
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed max-w-xs mx-auto">
                        The Project Manager must sign in once to initialize the Class {PROJECT_CLASS} ledger before new member sign-ups open.
                      </p>
                      <button
                        type="button"
                        onClick={() => setViewMode('SIGN_IN')}
                        className="mt-2 h-9 px-4 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        Back to Sign In
                      </button>
                    </div>
                  ) : !signupAuthUser ? (
                    <div className="space-y-4">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        <strong>Step 1 of 2:</strong> Verify your email address with Google. Only verified emails can submit a membership request ({remainingSlots} slots remaining).
                      </p>
                      <button
                        type="button"
                        disabled={authLoading}
                        onClick={onStartSignupWithGoogle}
                        className="w-full h-11 inline-flex items-center justify-center gap-3 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors"
                      >
                        <UserPlus className="w-4 h-4 shrink-0" />
                        {authLoading ? 'Verifying email...' : 'Verify Email & Continue Sign Up'}
                      </button>
                      <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                        Administrator accounts cannot be requested through Sign Up.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleSignupSubmit} className="space-y-4">
                      <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 text-xs text-teal-900">
                        Verified email: <strong className="font-mono">{signupAuthUser.email}</strong>
                      </div>
                      <div>
                        <label htmlFor="signup-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                          Full Name
                        </label>
                        <input
                          id="signup-name"
                          type="text"
                          required
                          maxLength={120}
                          value={signupFullName}
                          onChange={(e) => setSignupFullName(e.target.value)}
                          placeholder="Your real full name"
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div>
                        <label htmlFor="signup-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                          Phone Number (Optional)
                        </label>
                        <input
                          id="signup-phone"
                          type="text"
                          maxLength={32}
                          value={signupPhone}
                          onChange={(e) => setSignupPhone(e.target.value)}
                          placeholder="+250 ..."
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div>
                        <label htmlFor="signup-note" className="block text-xs font-medium text-slate-700 mb-1.5">
                          Note for Administrator (Optional)
                        </label>
                        <textarea
                          id="signup-note"
                          rows={2}
                          maxLength={300}
                          value={signupNote}
                          onChange={(e) => setSignupNote(e.target.value)}
                          placeholder="Confirming Class S5MS2A membership..."
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-none"
                        />
                      </div>
                      <div className="flex items-center gap-2.5 pt-1">
                        <button
                          type="submit"
                          disabled={signupSubmitting}
                          className="flex-1 h-10 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors"
                        >
                          {signupSubmitting ? 'Submitting...' : 'Submit for Approval'}
                        </button>
                        <button
                          type="button"
                          onClick={onCancelSignupAuth}
                          className="h-10 px-3.5 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed mt-6 text-center">
            {PROJECT_NAME} is strictly a financial record-keeping ledger. It does not process, collect, transfer, or hold actual money.
          </p>
        </div>
      </main>
    </div>
  );
}
