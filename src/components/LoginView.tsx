import React, { useState } from 'react';
import {
  KeyRound,
  Lock,
  ShieldCheck,
  Users,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  Phone,
  Mail,
  Download,
} from 'lucide-react';
import {
  MAX_MEMBERS,
  PROJECT_CLASS,
  PROJECT_NAME,
  PROJECT_TAGLINE,
  RegistrationStatus,
} from '../types/futurevault';
import { findOfficialRosterMatch } from '../data/officialRoster';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface LoginViewProps {
  registrationStatus: RegistrationStatus | null;
  onGoogleSignIn: (accountType: 'MEMBER' | 'ADMIN') => Promise<void>;
  onEmailSignIn: (email: string, password: string, accountType: 'MEMBER' | 'ADMIN') => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onGoogleSignUp: (fullName: string) => Promise<void>;
  onEmailSignUp: (data: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
  }) => Promise<void>;
  onSendPhoneCode: (phoneNumber: string, mode: 'SIGN_IN' | 'SIGN_UP', fullName?: string) => Promise<void>;
  onVerifyPhoneCode: (data: {
    code: string;
    mode: 'SIGN_IN' | 'SIGN_UP';
    accountType: 'MEMBER' | 'ADMIN';
    fullName?: string;
  }) => Promise<void>;
  onCancelPhoneFlow: () => void;
  phoneCodeSent: boolean;
  pendingPhoneNumber: string | null;
  authLoading: boolean;
  authError: string | null;
  clearError: () => void;
  onOpenInstallModal?: () => void;
}

const HERO_IMAGE = '/src/assets/images/futurevault_hero_panel_1798449248790.jpg';

export function LoginView({
  registrationStatus,
  onGoogleSignIn,
  onEmailSignIn,
  onPasswordReset,
  onGoogleSignUp,
  onEmailSignUp,
  onSendPhoneCode,
  onVerifyPhoneCode,
  onCancelPhoneFlow,
  phoneCodeSent,
  pendingPhoneNumber,
  authLoading,
  authError,
  clearError,
  onOpenInstallModal,
}: LoginViewProps) {
  const { isInstalled } = usePWAInstall();
  const [viewMode, setViewMode] = useState<'SIGN_IN' | 'SIGN_UP'>('SIGN_IN');
  const [accountType, setAccountType] = useState<'MEMBER' | 'ADMIN'>('MEMBER');
  const [authMethod, setAuthMethod] = useState<'EMAIL' | 'PHONE' | 'GOOGLE' | 'RESET'>('EMAIL');

  // Email / Password fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Sign-Up fields
  const [signupMethod, setSignupMethod] = useState<'EMAIL' | 'PHONE' | 'GOOGLE'>('EMAIL');
  const [signupFullName, setSignupFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupPhone, setSignupPhone] = useState('');

  // Phone OTP fields
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');

  const [imageError, setImageError] = useState(false);

  const isRegFull =
    registrationStatus !== null &&
    registrationStatus.registeredCount >= MAX_MEMBERS;
  const remainingSlots = registrationStatus
    ? Math.max(0, MAX_MEMBERS - registrationStatus.registeredCount)
    : MAX_MEMBERS;

  const resetPhoneState = () => {
    setOtpCode('');
    onCancelPhoneFlow();
  };

  const switchMode = (mode: 'SIGN_IN' | 'SIGN_UP') => {
    clearError();
    setResetSent(false);
    resetPhoneState();
    setViewMode(mode);
  };

  const switchAccountType = (type: 'MEMBER' | 'ADMIN') => {
    setAccountType(type);
    setAuthMethod(type === 'ADMIN' ? 'GOOGLE' : 'EMAIL');
    setResetSent(false);
    resetPhoneState();
    clearError();
  };

  const handleEmailSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onEmailSignIn(email, password, accountType);
  };

  const handleEmailSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onEmailSignUp({
      fullName: signupFullName,
      email: signupEmail,
      password: signupPassword,
      phone: signupPhone,
    });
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

  const rosterMatch = signupFullName.trim().length > 2 ? findOfficialRosterMatch(signupFullName) : null;

  const handleSendPhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = viewMode === 'SIGN_UP' ? signupPhone : phoneInput;
    await onSendPhoneCode(target, viewMode, viewMode === 'SIGN_UP' ? signupFullName : undefined);
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onVerifyPhoneCode({
      code: otpCode,
      mode: viewMode,
      accountType,
      fullName: viewMode === 'SIGN_UP' ? signupFullName : undefined,
    });
  };

  const isSignup = viewMode === 'SIGN_UP';

  return (
    <div className="min-h-screen w-full bg-slate-50 grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Hidden container for Firebase invisible reCAPTCHA */}
      <div id="recaptcha-container" className="hidden" />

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

      {/* Right Authentication & Open Sign-Up Panel */}
      <main className="lg:col-span-7 xl:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-16 bg-slate-50">
        <div className="w-full max-w-[460px]">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-navy-900 tracking-tight">
              {isSignup ? `Create your ${PROJECT_NAME} account` : `Sign in to ${PROJECT_NAME}`}
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              {isSignup
                ? `Open registration for Class ${PROJECT_CLASS}. Everyone joins as a member — only the Project Manager appoints administrators.`
                : `Sign in with email & password, phone number, or Google.`}
            </p>
          </div>

          {/* Primary Mode Switch: Sign In / Sign Up */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-200/75 rounded-lg mb-5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isSignup}
              onClick={() => switchMode('SIGN_IN')}
              className={`py-2 px-3 text-sm font-medium rounded-md transition-all whitespace-nowrap ${
                !isSignup
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignup}
              onClick={() => switchMode('SIGN_UP')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-sm font-medium rounded-md transition-all whitespace-nowrap ${
                isSignup
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              Sign Up
            </button>
          </div>

          {/* SIGN-IN PANEL */}
          {!isSignup && (
            <>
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
                      {accountType === 'MEMBER' ? 'Member Sign In' : 'Administrator Sign In'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      {accountType === 'MEMBER'
                        ? 'Access your personal contributions, monthly status, and requests.'
                        : 'For the Project Manager and administrators appointed from the members list.'}
                    </p>
                  </div>
                  <Lock className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
                </div>

                {/* Method Picker */}
                {authMethod !== 'RESET' && !phoneCodeSent && (
                  <div className="grid grid-cols-3 gap-1.5 mb-5">
                    <button
                      type="button"
                      onClick={() => {
                        clearError();
                        resetPhoneState();
                        setAuthMethod('EMAIL');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-medium border transition-colors ${
                        authMethod === 'EMAIL'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Email
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearError();
                        resetPhoneState();
                        setAuthMethod('PHONE');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-medium border transition-colors ${
                        authMethod === 'PHONE'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Phone
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearError();
                        resetPhoneState();
                        setAuthMethod('GOOGLE');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-medium border transition-colors ${
                        authMethod === 'GOOGLE'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Google
                    </button>
                  </div>
                )}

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
                    <span>Password recovery email sent if that address has an email/password login.</span>
                  </div>
                )}

                {authMethod === 'EMAIL' && (
                  <form onSubmit={handleEmailSignInSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Email Address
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
                        onClick={() => switchMode('SIGN_UP')}
                        className="hover:text-teal-700 font-medium"
                      >
                        Create member account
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

                {authMethod === 'PHONE' && !phoneCodeSent && (
                  <form onSubmit={handleSendPhoneSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="login-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Phone Number (with country code)
                      </label>
                      <input
                        id="login-phone"
                        type="tel"
                        required
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+250788123456"
                        className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      We will send a 6-digit SMS verification code to confirm your phone number.
                    </p>
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-60 transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                      {authLoading ? 'Sending code...' : 'Send Verification Code'}
                    </button>
                  </form>
                )}

                {authMethod === 'PHONE' && phoneCodeSent && (
                  <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
                    <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 text-xs text-teal-900">
                      Code sent to <strong className="font-mono">{pendingPhoneNumber}</strong>
                    </div>
                    <div>
                      <label htmlFor="login-otp" className="block text-xs font-medium text-slate-700 mb-1.5">
                        6-Digit Verification Code
                      </label>
                      <input
                        id="login-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        className="w-full h-11 px-3 text-center tracking-[0.35em] text-base font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={authLoading || otpCode.length < 6}
                        className="flex-1 h-10 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60"
                      >
                        {authLoading ? 'Verifying...' : 'Verify & Sign In'}
                      </button>
                      <button
                        type="button"
                        onClick={resetPhoneState}
                        className="h-10 px-3 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        Change
                      </button>
                    </div>
                  </form>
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
                      {authLoading
                        ? 'Signing in...'
                        : `Continue with Google (${accountType === 'MEMBER' ? 'Member' : 'Admin'})`}
                    </button>
                    <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                      Passwords are never stored in the database; all credentials are managed securely by Firebase Authentication.
                    </p>
                  </div>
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
                          setAuthMethod('EMAIL');
                        }}
                        className="hover:text-navy-900 font-medium"
                      >
                        Back to Sign In
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between text-xs text-slate-600 px-1">
                <span>
                  {isRegFull
                    ? 'Roster full · 45 / 45 members'
                    : `Open registration · ${remainingSlots} of ${MAX_MEMBERS} slots available`}
                </span>
                {!isRegFull && (
                  <button
                    type="button"
                    onClick={() => switchMode('SIGN_UP')}
                    className="font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap"
                  >
                    Create Account
                  </button>
                )}
              </div>
            </>
          )}

          {/* OPEN MEMBER SIGN-UP PANEL */}
          {isSignup && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-base font-semibold text-navy-900">
                    Member Sign Up
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Create your own credentials and access your dashboard immediately.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums shrink-0">
                  {registrationStatus?.registeredCount ?? 0} / {MAX_MEMBERS}
                </span>
              </div>

              {isRegFull ? (
                <div className="text-center py-6 space-y-3">
                  <Lock className="w-8 h-8 text-red-600 mx-auto" />
                  <div className="font-display text-base font-bold text-navy-900">
                    All 45 Member Slots Are Filled
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed max-w-xs mx-auto">
                    Class {PROJECT_CLASS} has reached its {MAX_MEMBERS}-member capacity. Existing members can sign in below.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchMode('SIGN_IN')}
                    className="mt-2 h-9 px-4 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800"
                  >
                    Go to Sign In
                  </button>
                </div>
              ) : (
                <>
                  {/* Sign-Up Method Picker */}
                  {!phoneCodeSent && (
                    <div className="grid grid-cols-3 gap-1.5 mb-5">
                      <button
                        type="button"
                        onClick={() => {
                          clearError();
                          resetPhoneState();
                          setSignupMethod('EMAIL');
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-medium border transition-colors ${
                          signupMethod === 'EMAIL'
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Email
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearError();
                          resetPhoneState();
                          setSignupMethod('PHONE');
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-medium border transition-colors ${
                          signupMethod === 'PHONE'
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Phone
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearError();
                          resetPhoneState();
                          setSignupMethod('GOOGLE');
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-medium border transition-colors ${
                          signupMethod === 'GOOGLE'
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Google
                      </button>
                    </div>
                  )}

                  {authError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3.5 mb-5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      <span>{authError}</span>
                    </div>
                  )}

                  {signupMethod === 'EMAIL' && (
                    <form onSubmit={handleEmailSignUpSubmit} className="space-y-3.5">
                      <div>
                        <label htmlFor="signup-name" className="block text-xs font-medium text-slate-700 mb-1">
                          Official Full Name (from Class {PROJECT_CLASS} list)
                        </label>
                        <input
                          id="signup-name"
                          type="text"
                          required
                          maxLength={120}
                          value={signupFullName}
                          onChange={(e) => setSignupFullName(e.target.value)}
                          placeholder="Enter your exact registered name"
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                        {signupFullName.trim().length > 2 && (
                          <p
                            className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${
                              rosterMatch ? 'text-teal-700' : 'text-amber-700'
                            }`}
                          >
                            {rosterMatch ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Verified on roster: #{String(rosterMatch.memberNumber).padStart(2, '0')} · {rosterMatch.fullName}
                              </>
                            ) : (
                              'Name not yet matched on the official 45-member list.'
                            )}
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="signup-email" className="block text-xs font-medium text-slate-700 mb-1">
                          Email Address
                        </label>
                        <input
                          id="signup-email"
                          type="email"
                          required
                          value={signupEmail}
                          onChange={(e) => setSignupEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div>
                        <label htmlFor="signup-phone-opt" className="block text-xs font-medium text-slate-700 mb-1">
                          Phone Number (Optional)
                        </label>
                        <input
                          id="signup-phone-opt"
                          type="tel"
                          maxLength={32}
                          value={signupPhone}
                          onChange={(e) => setSignupPhone(e.target.value)}
                          placeholder="+250788123456"
                          className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div>
                        <label htmlFor="signup-password" className="block text-xs font-medium text-slate-700 mb-1">
                          Create Password
                        </label>
                        <input
                          id="signup-password"
                          type="password"
                          required
                          minLength={6}
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="At least 6 characters"
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors"
                      >
                        <UserPlus className="w-4 h-4" />
                        {authLoading ? 'Creating account...' : 'Create Member Account'}
                      </button>
                      <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                        All new sign-ups start as members. Only the Project Manager can appoint administrators.
                      </p>
                    </form>
                  )}

                  {signupMethod === 'PHONE' && !phoneCodeSent && (
                    <form onSubmit={handleSendPhoneSubmit} className="space-y-3.5">
                      <div>
                        <label htmlFor="signup-phone-name" className="block text-xs font-medium text-slate-700 mb-1">
                          Official Full Name (from Class {PROJECT_CLASS} list)
                        </label>
                        <input
                          id="signup-phone-name"
                          type="text"
                          required
                          maxLength={120}
                          value={signupFullName}
                          onChange={(e) => setSignupFullName(e.target.value)}
                          placeholder="Enter your exact registered name"
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                        {signupFullName.trim().length > 2 && (
                          <p
                            className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${
                              rosterMatch ? 'text-teal-700' : 'text-amber-700'
                            }`}
                          >
                            {rosterMatch ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Verified on roster: #{String(rosterMatch.memberNumber).padStart(2, '0')} · {rosterMatch.fullName}
                              </>
                            ) : (
                              'Name not yet matched on the official 45-member list.'
                            )}
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="signup-phone-num" className="block text-xs font-medium text-slate-700 mb-1">
                          Phone Number (with country code)
                        </label>
                        <input
                          id="signup-phone-num"
                          type="tel"
                          required
                          maxLength={32}
                          value={signupPhone}
                          onChange={(e) => setSignupPhone(e.target.value)}
                          placeholder="+250788123456"
                          className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        We will send a 6-digit SMS verification code to verify your phone number and create your member account.
                      </p>
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors"
                      >
                        <Phone className="w-4 h-4" />
                        {authLoading ? 'Sending SMS code...' : 'Send Verification Code'}
                      </button>
                    </form>
                  )}

                  {signupMethod === 'PHONE' && phoneCodeSent && (
                    <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
                      <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 text-xs text-teal-900">
                        Enter the code sent to <strong className="font-mono">{pendingPhoneNumber}</strong>
                      </div>
                      <div>
                        <label htmlFor="signup-otp" className="block text-xs font-medium text-slate-700 mb-1.5">
                          6-Digit SMS Code
                        </label>
                        <input
                          id="signup-otp"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="123456"
                          className="w-full h-11 px-3 text-center tracking-[0.35em] text-base font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={authLoading || otpCode.length < 6}
                          className="flex-1 h-10 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60"
                        >
                          {authLoading ? 'Creating account...' : 'Verify & Join'}
                        </button>
                        <button
                          type="button"
                          onClick={resetPhoneState}
                          className="h-10 px-3 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                          Change
                        </button>
                      </div>
                    </form>
                  )}

                  {signupMethod === 'GOOGLE' && (
                    <div className="space-y-4">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Enter your exact full name from the official Class {PROJECT_CLASS} 45-member list, then sign up with Google.
                      </p>
                      <div>
                        <label htmlFor="signup-google-name" className="block text-xs font-medium text-slate-700 mb-1">
                          Official Full Name (from Class {PROJECT_CLASS} list)
                        </label>
                        <input
                          id="signup-google-name"
                          type="text"
                          required
                          maxLength={120}
                          value={signupFullName}
                          onChange={(e) => setSignupFullName(e.target.value)}
                          placeholder="Enter your exact registered name"
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                        {signupFullName.trim().length > 2 && (
                          <p
                            className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${
                              rosterMatch ? 'text-teal-700' : 'text-amber-700'
                            }`}
                          >
                            {rosterMatch ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Verified on roster: #{String(rosterMatch.memberNumber).padStart(2, '0')} · {rosterMatch.fullName}
                              </>
                            ) : (
                              'Name not yet matched on the official 45-member list.'
                            )}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={authLoading || !rosterMatch}
                        onClick={() => onGoogleSignUp(signupFullName)}
                        className="w-full h-11 inline-flex items-center justify-center gap-3 px-4 rounded-lg bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 disabled:opacity-50 transition-colors"
                      >
                        <UserPlus className="w-4 h-4 shrink-0" />
                        {authLoading ? 'Creating account...' : 'Sign Up with Google'}
                      </button>
                      <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                        Only names on the official 45-member roster can register. Each name can only be claimed once.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {!isInstalled && onOpenInstallModal && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={onOpenInstallModal}
                className="inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                Download {PROJECT_NAME} App (Phone, Tablet & PC)
              </button>
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed mt-5 text-center">
            {PROJECT_NAME} is strictly a financial record-keeping ledger. It does not process, collect, transfer, or hold actual money.
          </p>
        </div>
      </main>
    </div>
  );
}
