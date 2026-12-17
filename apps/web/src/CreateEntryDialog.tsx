import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CreateNewFolder from '@mui/icons-material/CreateNewFolder';
import Apps from '@mui/icons-material/Apps';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import Save from '@mui/icons-material/Save';
import { vibrate } from './vibrate.ts';

export type CreateEntryKind = 'app' | 'folder';

/** Payload handed to the parent, which persists it via `settings.update`. */
export type CreatedEntry =
  | { type: 'app'; name: string; icon: string; url: string }
  | { type: 'folder'; name: string; icon?: string };

interface CreateEntryDialogProps {
  /** Which kind of entry the form handles; `null` keeps the dialog closed. */
  kind: CreateEntryKind | null;
  /** When set, the form edits this entry (prefilled) instead of creating. */
  initial?: CreatedEntry | null;
  onClose: () => void;
  /** Persist the entry; resolves to an error message, or null on success. */
  onSubmit: (entry: CreatedEntry) => Promise<string | null>;
}

const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Dialog form for creating a launcher entry (app or folder) from the
 * speed dial. Client-side checks mirror the server schema (non-empty
 * name, absolute http(s) URLs); the server re-validates everything and
 * any field errors it returns are shown here.
 */
const CreateEntryDialog = ({ kind, initial = null, onClose, onSubmit }: CreateEntryDialogProps) => {
  const editing = initial !== null;
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Fresh form every time the dialog opens; prefilled when editing.
  useEffect(() => {
    if (kind !== null) {
      setName(initial?.name ?? '');
      setIcon(initial?.icon ?? '');
      setUrl(initial?.type === 'app' ? initial.url : '');
      setError(null);
      setSubmitting(false);
    }
    // `initial` is a new object per open; keying on kind is enough here
    // because the dialog unmounts its form between opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const open = kind !== null;

  const submit = (): void => {
    if (kind === null) return;
    const trimmedName = name.trim();
    const trimmedIcon = icon.trim();
    const trimmedUrl = url.trim();
    if (trimmedName === '') {
      setError('A name is required.');
      return;
    }
    if (kind === 'app') {
      if (!isHttpUrl(trimmedIcon)) {
        setError('The icon must be an absolute http(s) URL of an icon image.');
        return;
      }
      if (!isHttpUrl(trimmedUrl)) {
        setError('The URL must be an absolute http(s) URL.');
        return;
      }
    } else if (trimmedIcon !== '' && !isHttpUrl(trimmedIcon)) {
      setError('The folder icon must be an absolute http(s) URL, or left empty for the default.');
      return;
    }
    const entry: CreatedEntry = kind === 'app'
      ? { type: 'app', name: trimmedName, icon: trimmedIcon, url: trimmedUrl }
      : trimmedIcon === ''
        ? { type: 'folder', name: trimmedName }
        : { type: 'folder', name: trimmedName, icon: trimmedIcon };
    setSubmitting(true);
    void onSubmit(entry).then((submitError) => {
      setSubmitting(false);
      if (submitError === null) onClose();
      else setError(submitError);
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{
        backdrop: {
          sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' },
        },
      }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {kind === 'folder' ? <CreateNewFolder /> : <Apps />}
        {editing
          ? kind === 'folder' ? 'Edit folder' : 'Edit app'
          : kind === 'folder' ? 'New folder' : 'New app'}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            {kind === 'folder'
              ? editing
                ? 'Update the folder name and icon. Its apps stay unchanged.'
                : 'Create a folder on the launcher grid. You can add apps to it later.'
              : editing
                ? 'Update this app on the launcher grid.'
                : 'Add an app to the launcher grid.'}
          </Typography>
          {error !== null && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Title"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            fullWidth
            size="small"
            required
            onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
          />
          {kind === 'app' ? (
            <>
              <TextField
                label="Icon URL"
                value={icon}
                onChange={(event) => setIcon(event.target.value)}
                fullWidth
                size="small"
                required
                helperText="Absolute http(s) URL of the icon image"
                onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
              />
              <TextField
                label="URL"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                fullWidth
                size="small"
                required
                helperText="Absolute http(s) URL opened when clicked"
                onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
              />
            </>
          ) : (
            <TextField
              label="Icon URL (optional)"
              value={icon}
              onChange={(event) => setIcon(event.target.value)}
              fullWidth
              size="small"
              helperText="Leave empty for the default folder icon"
              onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button startIcon={<Close />} onClick={() => { vibrate(); onClose(); }} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          startIcon={editing ? <Save /> : <Add />}
          onClick={() => { vibrate(); submit(); }}
          disabled={submitting}
        >
          {submitting
            ? editing ? 'Saving…' : 'Creating…'
            : editing
              ? 'Save changes'
              : kind === 'folder' ? 'Create folder' : 'Create app'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CreateEntryDialog;
