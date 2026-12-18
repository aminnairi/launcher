import { useState } from 'react';
import { Backdrop, Fab, SpeedDial, SpeedDialAction, SpeedDialIcon, useMediaQuery } from '@mui/material';
import Apps from '@mui/icons-material/Apps';
import Close from '@mui/icons-material/Close';
import CreateNewFolder from '@mui/icons-material/CreateNewFolder';
import Edit from '@mui/icons-material/Edit';
import { vibrate } from './vibrate.ts';

interface SpeedDialMenuProps {
  editMode: boolean;
  onAddApp: () => void;
  onAddFolder: () => void;
  onStartEdit: () => void;
  onStopEdit: () => void;
}

/**
 * Floating speed dial (bottom-right) and the sole entry point for
 * managing launcher entries: create an app, create a folder, or enter
 * edit mode (which reveals edit/delete buttons under every app/folder).
 * In edit mode the dial turns into a red cross FAB that stops editing.
 * While open, a blurred backdrop covers the screen (click to close),
 * matching the drawers/dialogs elsewhere in the app.
 */
const SpeedDialMenu = ({
  editMode,
  onAddApp,
  onAddFolder,
  onStartEdit,
  onStopEdit,
}: SpeedDialMenuProps) => {
  const [open, setOpen] = useState(false);
  const close = (): void => setOpen(false);
  // Touch devices have no hover to reveal tooltips: force each action's
  // static label instead, so titles are visible as soon as the dial opens.
  // Static (touch) labels omit the keyboard shortcut hint.
  const touchOnly = useMediaQuery('(hover: none)');
  const actionSlotPropsFor = (label: string) => ({
    // Actions join the tab order only while visible (dial open);
    // MUI otherwise hardcodes tabIndex=-1 on action FABs.
    fab: { tabIndex: open ? 0 : -1 },
    ...(touchOnly ? { tooltip: { open: true, title: label } } : {}),
  });

  if (editMode) {
    return (
      <Fab
        color="error"
        aria-label="Stop editing (Esc)"
        title="Stop editing (Esc)"
        onClick={() => { vibrate(); onStopEdit(); }}
        sx={{ position: 'fixed', right: 16, bottom: 16, zIndex: 1200 }}
      >
        <Close />
      </Fab>
    );
  }

  return (
    <>
      <Backdrop
        open={open}
        onClick={close}
        sx={{
          zIndex: 1199,
          backgroundColor: 'rgba(0, 0, 0, 0.3)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}
      />
      <SpeedDial
        ariaLabel="Add or edit launcher entries"
        sx={{ position: 'fixed', right: 16, bottom: 16, zIndex: 1200 }}
        icon={<SpeedDialIcon openIcon={<Close />} />}
        open={open}
        onOpen={() => setOpen(true)}
        onClose={close}
      >
        <SpeedDialAction
          icon={<Apps />}
          title="New app (A)"
          slotProps={actionSlotPropsFor('New app')}
          onClick={() => { vibrate(); close(); onAddApp(); }}
        />
        <SpeedDialAction
          icon={<CreateNewFolder />}
          title="New folder (F)"
          slotProps={actionSlotPropsFor('New folder')}
          onClick={() => { vibrate(); close(); onAddFolder(); }}
        />
        <SpeedDialAction
          icon={<Edit />}
          title="Edit mode (E)"
          slotProps={actionSlotPropsFor('Edit mode')}
          onClick={() => { vibrate(); close(); onStartEdit(); }}
        />
      </SpeedDial>
    </>
  );
};

export default SpeedDialMenu;
