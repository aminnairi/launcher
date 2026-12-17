import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Drawer,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import Save from '@mui/icons-material/Save';
import { trpc } from './trpc.ts';
import { vibrate } from './vibrate.ts';
import { useRemountOnOpen } from './useRemountOnOpen.ts';
import type {
  SettingsField,
  SettingsFieldErrors,
} from '@aminnairi/launcher-server/config';

/**
 * Live settings editor (right drawer). Edits search engine and
 * background, then persists them to config.json via the server
 * (`settings.update`). Apps/folders are managed from the launcher
 * grid itself (speed dial), weather locations from the weather
 * drawer, and world clocks from the clocks drawer — not here.
 * Authentication
 * settings are deliberately not editable here — they can only be
 * changed on the server.
 */
const SettingsDrawer = ({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) => {
  const mountKey = useRemountOnOpen(open);
  const queryClient = useQueryClient();
  const configuration = useQuery({
    queryKey: ['configuration'],
    queryFn: () => trpc.configuration.query(),
    enabled: open,
  });

  const [searchEngine, setSearchEngine] = useState('');
  const [backgroundImage, setBackgroundImage] = useState('');
  const [blur, setBlur] = useState(false);
  const [saved, setSaved] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SettingsFieldErrors>({});

  /** Type-safe exact-field error lookup (paths are SettingsField templates). */
  const fieldError = (field: SettingsField): string | undefined => fieldErrors[field];
  const clearFieldError = (field: SettingsField): void =>
    setFieldErrors((previous) => {
      if (previous[field] === undefined) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });

  // (Re)initialize the form from the current settings whenever opened
  // (adjust-state-during-render pattern keyed by the settings payload).
  const [initializedFor, setInitializedFor] = useState<string | undefined>(undefined);
  const settingsKey = open && configuration.data !== undefined
    ? JSON.stringify(configuration.data)
    : undefined;
  if (settingsKey !== undefined && settingsKey !== initializedFor) {
    const data = configuration.data;
    const settings = data?.settings;
    if (data !== undefined && settings !== undefined) {
      setInitializedFor(settingsKey);
      setSearchEngine(settings.searchEngine);
      setBackgroundImage(settings.background.image ?? '');
      setBlur(settings.background.blur);
      setSaved(false);
      setFieldErrors({});
    }
  }

  const mutation = useMutation({
    mutationFn: async (input: {
      searchEngine: string;
      background: { image: string | null; blur: boolean };
    }) => trpc.settings.update.mutate(input),
    onSuccess: async (result) => {
      if (!result.ok) {
        // Exhaustively typed per-field errors returned by the server.
        setFieldErrors(result.fieldErrors);
        setSaved(false);
        return;
      }
      setFieldErrors({});
      setSaved(true);
      // Refresh with the exact settings now in effect on the server: seed
      // the cache with the mutation's returned config (this re-initializes
      // the form via the settings key above), then revalidate.
      queryClient.setQueryData(['configuration'], result.config);
      await queryClient.invalidateQueries({ queryKey: ['configuration'] });
    },
  });

  const save = (): void => {
    vibrate();
    mutation.mutate({
      searchEngine: searchEngine.trim(),
      background: {
        image: backgroundImage.trim() === '' ? null : backgroundImage.trim(),
        blur,
      },
      // No `applications`/`weather`/`clocks`: apps/folders via the speed
      // dial, weather locations and world clocks in their own drawers.
    });
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        backdrop: {
          sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' },
        },
        paper: { sx: { width: { xs: '85vw', sm: 400 }, bgcolor: 'background.paper' } },
      }}
      aria-label="Settings"
    >
      <Stack key={mountKey} sx={{ height: '100%' }}>
        <Stack spacing={3} sx={{ p: 2, flexGrow: 1, overflowY: 'auto' }}>
          {configuration.isPending ? (
            <Typography color="text.secondary">Loading settings…</Typography>
          ) : configuration.isError ? (
            <Alert severity="error">Could not load the current settings.</Alert>
          ) : (
            <>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Search engine</Typography>
              <Stack spacing={3}>
                <TextField
                  label="Search URL template"
                  placeholder="https://duckduckgo.com/?q={query}"
                  error={fieldError('searchEngine') !== undefined}
                  helperText={fieldError('searchEngine') ?? 'Use {query} as the placeholder'}
                  value={searchEngine}
                  onChange={(event) => { setSearchEngine(event.target.value); clearFieldError('searchEngine'); }}
                  fullWidth
                  size="small"
                />
              </Stack>

              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Background</Typography>
              <Stack spacing={3}>
                <TextField
                  label="Background image URL"
                  placeholder="https://images.unsplash.com/photo-…"
                  error={fieldError('background.image') !== undefined}
                  helperText={fieldError('background.image') ?? 'Leave empty for a random Unsplash mountain photo'}
                  value={backgroundImage}
                  onChange={(event) => { setBackgroundImage(event.target.value); clearFieldError('background.image'); }}
                  fullWidth
                  size="small"
                />
                <FormControlLabel
                  labelPlacement="start"
                  label="Blur background"
                  slotProps={{ typography: { variant: 'body1' } }}
                  sx={{ justifyContent: 'space-between', width: '100%', mx: 0 }}
                  control={(
                    <Switch
                      checked={blur}
                      onChange={(event) => { setBlur(event.target.checked); clearFieldError('background.blur'); }}
                    />
                  )}
                />
                {fieldError('background.blur') !== undefined && (
                  <Typography variant="caption" color="error">
                    {fieldError('background.blur')}
                  </Typography>
                )}
              </Stack>

              <Typography variant="body2" color="text.secondary">
                Authentication (OIDC/local login) is managed on the server in
                the configuration file and cannot be changed here.
              </Typography>

            </>
          )}
        </Stack>

        {/* Sticky footer: save (and save status) always visible over the settings */}
        <Stack
          spacing={1}
          sx={{
            p: 2,
            borderTop: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          {mutation.isError && (
            <Alert severity="error" sx={{ whiteSpace: 'pre-wrap' }}>
              {mutation.error instanceof Error
                ? mutation.error.message
                : 'Could not save the settings.'}
            </Alert>
          )}
          {saved && !mutation.isPending && (
            <Alert severity="success">Saved — settings written to config.json.</Alert>
          )}
          <Button
            variant="contained"
            startIcon={<Save />}
            onClick={save}
            disabled={
              mutation.isPending || configuration.isPending || configuration.isError
            }
            sx={{ alignSelf: 'stretch' }}
          >
            {mutation.isPending ? 'Saving…' : 'Save settings'}
          </Button>
        </Stack>
      </Stack>
    </Drawer>
  );
};

export default SettingsDrawer;
