import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Monitor,
  Share,
  Smartphone,
  Tablet,
  WifiOff,
  X,
} from 'lucide-react';
import { PROJECT_CLASS, PROJECT_NAME } from '../types/futurevault';
import {
  triggerDesktopLauncherDownload,
  useOnlineStatus,
  usePWAInstall,
} from '../hooks/usePWAInstall';

const DISMISS_KEY = 'fv_install_prompt_dismissed_at';
const DISMISS_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface InstallAppModalProps {
  readyToShow: boolean;
  externalOpen?: boolean;
  onExternalClose?: () => void;
}

export function InstallAppModal({
  readyToShow,
  externalOpen = false,
  onExternalClose,
}: InstallAppModalProps) {
  const { canPromptNative, isInstalled, isIOS, isAndroid, os, browser, install } = usePWAInstall();
  const [autoOpen, setAutoOpen] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = !isInstalled && (externalOpen || autoOpen);

  useEffect(() => {
    if (!readyToShow || isInstalled) return;
    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_TTL_MS) {
        return;
      }
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => {
      setAutoOpen(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [readyToShow, isInstalled]);

  const handleClose = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    setAutoOpen(false);
    setShowInstructions(false);
    setStatusMessage(null);
    onExternalClose?.();
  };

  const handleDownloadClick = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      // 1. Native 1-click PWA install prompt (Android Chrome, Edge, Samsung, Windows/Mac/Linux/ChromeOS Chromium)
      if (canPromptNative) {
        const result = await install();
        if (result === 'accepted') {
          setStatusMessage(`${PROJECT_NAME} is being installed on your device.`);
          window.setTimeout(handleClose, 1600);
          return;
        }
        if (result === 'dismissed') {
          return;
        }
      }

      // 2. iOS / iPadOS (WebKit blocks programmatic install dialogs)
      if (isIOS) {
        setShowInstructions(true);
        return;
      }

      // 3. Desktop OS shortcut direct download + quick native install guidance
      if (os === 'windows' || os === 'macos' || os === 'linux') {
        const downloaded = triggerDesktopLauncherDownload(os);
        setShowInstructions(true);
        setStatusMessage(
          `Download started: ${downloaded.fileName}. You can also install directly from your browser menu below for standalone app mode.`
        );
        return;
      }

      // 4. Android / other mobile browsers where beforeinstallprompt has not fired yet
      setShowInstructions(true);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  const osLabel =
    os === 'ios'
      ? 'iPhone / iPad'
      : os === 'android'
        ? 'Android'
        : os === 'windows'
          ? 'Windows'
          : os === 'macos'
            ? 'macOS'
            : os === 'linux'
              ? 'Linux'
              : os === 'chromeos'
                ? 'ChromeOS'
                : 'Your Device';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4 bg-navy-950/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-app-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-[fadeIn_0.2s_ease-out]">
        {/* Top Navy Header */}
        <div className="bg-navy-900 px-6 py-5 text-white relative">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close download prompt"
            className="absolute top-4 right-4 p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3.5 pr-8">
            <img
              src="/pwa-192x192.png"
              alt={`${PROJECT_NAME} app icon`}
              className="w-14 h-14 rounded-2xl border border-gold-400/50 shadow-md shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-gold-400 tracking-wide uppercase">
                Class {PROJECT_CLASS} Official App
              </div>
              <h2 id="install-app-title" className="font-display text-lg font-bold leading-tight mt-0.5">
                Download {PROJECT_NAME}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Ready for {osLabel} · Fast & Offline-Friendly
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {!showInstructions ? (
            <>
              <p className="text-sm text-slate-600 leading-relaxed">
                Install <strong>{PROJECT_NAME}</strong> directly on your home screen or desktop for instant one-tap access, full-screen layout, and offline ledger viewing.
              </p>

              <div className="grid grid-cols-3 gap-2 text-center py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] font-medium text-slate-700">
                <div className="flex flex-col items-center gap-1">
                  <Smartphone className="w-4 h-4 text-teal-700" />
                  <span>Phones</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <Tablet className="w-4 h-4 text-teal-700" />
                  <span>Tablets</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <Monitor className="w-4 h-4 text-teal-700" />
                  <span>Computers</span>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {statusMessage && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">
                  <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {isIOS ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs text-slate-700 leading-relaxed">
                  <div className="font-semibold text-navy-900 text-sm">
                    Install on iPhone or iPad
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-navy-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Tap the <strong className="inline-flex items-center gap-0.5"><Share className="w-3.5 h-3.5 inline" /> Share</strong> button in Safari&apos;s toolbar.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-navy-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                    </span>
                  </div>
                </div>
              ) : isAndroid ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs text-slate-700 leading-relaxed">
                  <div className="font-semibold text-navy-900 text-sm">
                    Install on Android
                  </div>
                  <p>
                    1. Tap the browser menu (<strong>⋮</strong>) in the top-right corner.
                    <br />
                    2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </p>
                </div>
              ) : os === 'macos' && browser === 'safari' ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700 leading-relaxed">
                  <div className="font-semibold text-navy-900 text-sm">
                    Install on macOS Safari
                  </div>
                  <p>
                    Open <strong>File</strong> in the top menu bar and click <strong>Add to Dock…</strong> to run {PROJECT_NAME} as a standalone Mac app.
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700 leading-relaxed">
                  <div className="font-semibold text-navy-900 text-sm">
                    Install in Standalone Mode ({osLabel})
                  </div>
                  <p>
                    {browser === 'firefox'
                      ? `Keep the downloaded ${PROJECT_NAME} launcher on your desktop for instant access, or open this site in Chrome/Edge to install as a full standalone app.`
                      : `Click the Install icon in your browser's address bar (or open Menu → Save and share / Apps → Install ${PROJECT_NAME}) to run it as a standalone app.`}
                  </p>
                </div>
              )}
            </div>
          )}

          {statusMessage && !showInstructions && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <span>{statusMessage}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadClick}
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-2 h-11 px-5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl shadow-sm transition-colors disabled:opacity-60"
            >
              <Download className="w-4 h-4 shrink-0" />
              {busy
                ? 'Starting Download...'
                : showInstructions && !canPromptNative && !isIOS
                  ? 'Download Shortcut Again'
                  : 'Download App'}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="h-11 px-4 text-xs font-medium text-slate-600 hover:text-navy-900 border border-slate-200 bg-white hover:bg-slate-50 rounded-xl transition-colors"
            >
              {showInstructions ? 'Done' : 'Not Now'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-[65] inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Showing cached app resources.</span>
    </div>
  );
}
