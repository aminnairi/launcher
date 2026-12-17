import { Fab, SpeedDial, SpeedDialAction, SpeedDialIcon } from '@mui/material';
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
 * edit mode (which reveals a delete button under every app/folder).
 * In edit mode the dial turns into a red cross FAB that stops editing.
 */
const SpeedDialMenu = ({
  editMode,
  onAddApp,
  onAddFolder,
  onStartEdit,
  onStopEdit,
}: SpeedDialMenuProps) => {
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
    <SpeedDial
      ariaLabel="Add or edit launcher entries"
      sx={{ position: 'fixed', right: 16, bottom: 16, zIndex: 1200 }}
      icon={<SpeedDialIcon openIcon={<Close />} />}
    >
      <SpeedDialAction
        icon={<Apps />}
        title="New app (A)"

        onClick={() => { vibrate(); onAddApp(); }}
      />
      <SpeedDialAction
        icon={<CreateNewFolder />}
        title="New folder (F)"

        onClick={() => { vibrate(); onAddFolder(); }}
      />
      <SpeedDialAction
        icon={<Edit />}
        title="Edit mode (E)"

        onClick={() => { vibrate(); onStartEdit(); }}
      />
    </SpeedDial>
  );
};

export default SpeedDialMenu;
