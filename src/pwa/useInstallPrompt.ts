import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

const DISMISS_KEY = 'phyzix.installBannerDismissed.v1';

export interface InstallPromptState {
  canInstall: boolean;
  isStandalone: boolean;
  isBannerDismissed: boolean;
  installOutcome: 'accepted' | 'dismissed' | null;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  dismissBanner: () => void;
}

export function useInstallPrompt(): InstallPromptState {
  const [deferredEvent, setDeferredEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const standaloneMedia =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    return standaloneMedia || iosStandalone;
  });
  const [isBannerDismissed, setIsBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [installOutcome, setInstallOutcome] = useState<'accepted' | 'dismissed' | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredEvent(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsStandalone(true);
      setDeferredEvent(null);
      setInstallOutcome('accepted');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!deferredEvent) return 'unavailable' as const;
    await deferredEvent.prompt();
    const { outcome } = await deferredEvent.userChoice;
    setInstallOutcome(outcome);
    if (outcome === 'accepted') {
      setDeferredEvent(null);
    }
    return outcome;
  }, [deferredEvent]);

  const dismissBanner = useCallback(() => {
    setIsBannerDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  }, []);

  return {
    canInstall: Boolean(deferredEvent) && !isStandalone,
    isStandalone,
    isBannerDismissed,
    installOutcome,
    triggerInstall,
    dismissBanner,
  };
}
