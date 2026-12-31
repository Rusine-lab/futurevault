import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type DeviceOS = 'ios' | 'android' | 'windows' | 'macos' | 'linux' | 'chromeos' | 'other';
export type BrowserFamily = 'safari' | 'firefox' | 'chromium' | 'other';

function detectDeviceOS(): DeviceOS {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent.toLowerCase();
  const platform = ((navigator as { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || '').toLowerCase();

  // iPadOS 13+ reports as MacIntel with touch points
  const isIPadOS = platform.includes('mac') && navigator.maxTouchPoints > 1;
  if (/iphone|ipad|ipod/.test(ua) || isIPadOS) return 'ios';
  if (/android/.test(ua)) return 'android';
  if (/cros/.test(ua)) return 'chromeos';
  if (/win/.test(ua) || platform.includes('win')) return 'windows';
  if (/mac/.test(ua) || platform.includes('mac')) return 'macos';
  if (/linux/.test(ua) || platform.includes('linux')) return 'linux';
  return 'other';
}

function detectBrowserFamily(): BrowserFamily {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent.toLowerCase();
  if (/firefox|fxios/.test(ua)) return 'firefox';
  if (/edg|chrome|crios|chromium|opr|opera|brave|samsungbrowser/.test(ua)) return 'chromium';
  if (/safari/.test(ua)) return 'safari';
  return 'other';
}

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function triggerDesktopLauncherDownload(os: DeviceOS): { fileName: string; label: string } {
  const url = window.location.origin;
  let content = '';
  let fileName = 'FUTUREVAULT.url';
  let mime = 'application/internet-shortcut';
  let label = 'Windows App Shortcut';

  if (os === 'macos') {
    content = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>URL</key>
  <string>${url}</string>
</dict>
</plist>
`;
    fileName = 'FUTUREVAULT.webloc';
    mime = 'application/x-plist';
    label = 'macOS App Shortcut';
  } else if (os === 'linux') {
    content = `[Desktop Entry]
Type=Application
Name=FUTUREVAULT
Comment=Class S5MS2A Financial Ledger
Exec=xdg-open ${url}
Terminal=false
Categories=Finance;Office;
`;
    fileName = 'FUTUREVAULT.desktop';
    mime = 'application/x-desktop';
    label = 'Linux App Launcher';
  } else {
    content = `[InternetShortcut]\r\nURL=${url}\r\n`;
    fileName = 'FUTUREVAULT.url';
    mime = 'application/octet-stream';
    label = 'App Shortcut';
  }

  const blob = new Blob([content], { type: mime });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

  return { fileName, label };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkStandalone());
  const [os] = useState<DeviceOS>(() => detectDeviceOS());
  const [browser] = useState<BrowserFamily>(() => detectBrowserFamily());

  useEffect(() => {
    setIsInstalled(checkStandalone());

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const mq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mq.addEventListener('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mq.removeEventListener('change', handleDisplayChange);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  return {
    canPromptNative: Boolean(deferredPrompt),
    isInstalled,
    isIOS: os === 'ios',
    isAndroid: os === 'android',
    isMobile: os === 'ios' || os === 'android',
    os,
    browser,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
