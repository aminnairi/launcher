import { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import SystemUpdate from '@mui/icons-material/SystemUpdate';
import Update from '@mui/icons-material/Update';
import Cancel from '@mui/icons-material/Cancel';

/**
 * Registers the service worker and, when a new version is waiting
 * (`needRefresh`), shows a dialog that cannot be dismissed by clicking
 * outside or pressing Escape — only the Update/Cancel buttons close it
 * (on desktop, `U` updates / skip-waits and `C` cancels).
 *
 * Whenever the dialog pops up, `onUpdateAvailable` fires so the app
 * can close every drawer/dialog underneath it (the update dialog is
 * modal and non-dismissable, so nothing may remain open below it).
 */
const PwaUpdateDialog = ({
  onUpdateAvailable,
}: {
  onUpdateAvailable?: () => void;
} = {}) => {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.error('Service worker registration failed:', error);
    },
  });
  const [dismissed, setDismissed] = useState(false);

  // Show the dialog again whenever a (new) update becomes available
  // (adjust-state-during-render pattern).
  const [previousNeedRefresh, setPreviousNeedRefresh] = useState(false);
  if (needRefresh !== previousNeedRefresh) {
    setPreviousNeedRefresh(needRefresh);
    if (needRefresh) setDismissed(false);
  }

  const open = needRefresh && !dismissed;

  // Fire once per pop-up (latest-callback ref avoids re-firing when
  // the parent re-renders with a fresh closure while open).
  const onUpdateAvailableRef = useRef(onUpdateAvailable);
  onUpdateAvailableRef.current = onUpdateAvailable;
  useEffect(() => {
    if (open) onUpdateAvailableRef.current?.();
  }, [open]);

  // Desktop only (fine pointer): while the dialog is up, `U` skips
  // waiting and updates, `C` cancels (dismisses until next reload).
  const isDesktop = typeof window !== 'undefined'
    && window.matchMedia('(pointer: fine)').matches;
  useEffect(() => {
    if (!open || !isDesktop) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'u') {
        event.preventDefault();
        void updateServiceWorker(true);
      } else if (key === 'c') {
        event.preventDefault();
        setDismissed(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isDesktop, updateServiceWorker]);

  return (
    <Dialog
      open={open}
      // Outside/backdrop clicks (and Escape) must do nothing:
      // the dialog only closes via the Update or Cancel buttons below.
      onClose={() => undefined}
      aria-labelledby="pwa-update-title"
      aria-describedby="pwa-update-description"
    >
      <DialogTitle id="pwa-update-title" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <SystemUpdate color="primary" />
        New Version
      </DialogTitle>
      <DialogContent>
        <DialogContentText id="pwa-update-description">
          A new version of launcher has been downloaded and is ready to install.
          Update now to get the latest version, or cancel to keep using the
          current one until the next reload.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setDismissed(true)} color="inherit" startIcon={<Cancel />}>
          Cancel{isDesktop ? ' (C)' : ''}
        </Button>
        <Button
          onClick={() => {
            void updateServiceWorker(true);
          }}
          variant="contained"
          autoFocus
          startIcon={<Update />}
        >
          Update{isDesktop ? ' (U)' : ''}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default PwaUpdateDialog;
