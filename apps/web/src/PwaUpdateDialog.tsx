import { useState } from 'react';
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
 * outside or pressing Escape — only the Update/Cancel buttons close it.
 */
const PwaUpdateDialog = () => {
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
          Cancel
        </Button>
        <Button
          onClick={() => {
            void updateServiceWorker(true);
          }}
          variant="contained"
          autoFocus
          startIcon={<Update />}
        >
          Update
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default PwaUpdateDialog;
