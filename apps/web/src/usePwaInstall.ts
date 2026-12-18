import { useEffect, useState } from 'react';

/** Minimal shape of the (non-standard) BeforeInstallPromptEvent. */
interface BeforeInstallPromptEventLike extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const isStandalone = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  // iOS Safari exposes navigator.standalone instead of the media query.
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
};

/**
 * PWA install state: `canInstall` is true while the app is not yet
 * installed (not running standalone); `install()` fires the deferred
 * `beforeinstallprompt` when the browser provided one and resolves
 * whether the prompt was shown. Browsers without the prompt event
 * (e.g. iOS Safari) resolve `false` — the caller can explain the
 * manual flow instead.
 */
const usePwaInstall = (): { canInstall: boolean; install: () => Promise<boolean> } => {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEventLike | null>(null);
  const [installed, setInstalled] = useState(isStandalone);

  useEffect(() => {
    const onBeforeInstall = (event: Event): void => {
      // Prevent the mini-infobar; the Install app tile triggers it.
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEventLike);
    };
    const onInstalled = (): void => {
      setInstalled(true);
      setDeferred(null);
    };
    const onDisplayModeChange = (): void => setInstalled(isStandalone());
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    const query = window.matchMedia('(display-mode: standalone)');
    query.addEventListener?.('change', onDisplayModeChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      query.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (deferred === null) return false;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    if (choice.outcome === 'accepted') setInstalled(true);
    return true;
  };

  return { canInstall: !installed, install };
};

export default usePwaInstall;
