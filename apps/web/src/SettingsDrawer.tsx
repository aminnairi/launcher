import { useRef, useState } from 'react';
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
import RestartAlt from '@mui/icons-material/RestartAlt';
import Save from '@mui/icons-material/Save';
import { trpc } from './trpc.ts';
import { vibrate } from './vibrate.ts';
import { useRemountOnOpen } from './useRemountOnOpen.ts';
import type {
  SettingsField,
  SettingsFieldErrors,
} from '@aminnairi/launcher-server/config';

type TopbarToggleKey = 'weather' | 'clocks' | 'calendar' | 'online' | 'battery' | 'theme';

const TOPBAR_TOGGLES: ReadonlyArray<{ key: TopbarToggleKey; label: string }> = [
  { key: 'weather', label: 'Show weather in top bar' },
  { key: 'clocks', label: 'Show world clocks in top bar' },
  { key: 'calendar', label: 'Show calendar in top bar' },
  { key: 'online', label: 'Show online status in top bar' },
  { key: 'battery', label: 'Show battery status in top bar' },
  { key: 'theme', label: 'Show theme switch in top bar' },
];

/**
 * Live settings editor (right drawer). Edits search engine,
 * background and top-bar visibility, then persists them to
 * config.json via the server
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
  // Swipe-to-close on the drawer itself: a right-to-left swipe
  // (finger moving right → left, dx < 0) closes Settings. Handled
  // here because touches on the drawer paper (a portal) may never
  // reach the home-screen touch handlers in App.
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: React.TouchEvent): void => {
    const touch = event.touches[0];
    if (touch !== undefined) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };
  const onTouchEnd = (event: React.TouchEvent): void => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (start === null || touch === undefined) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (dx <= -64 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      vibrate();
      onClose();
    }
  };
  const configuration = useQuery({
    queryKey: ['configuration'],
    queryFn: () => trpc.configuration.query(),
    enabled: open,
  });

  const [searchEngine, setSearchEngine] = useState('');
  const [backgroundImage, setBackgroundImage] = useState('');
  const [blur, setBlur] = useState(false);
  const [topbarVisibility, setTopbarVisibility] = useState<Record<TopbarToggleKey, boolean>>({
    weather: true, clocks: true, calendar: true, online: true, battery: true, theme: true,
  });
  const [saved, setSaved] = useState(false);
  // Snapshot of the values as loaded, for dirty-checking the Save button.
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(null);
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
      const topbar = {
        weather: settings.topbar?.weather ?? true,
        clocks: settings.topbar?.clocks ?? true,
        calendar: settings.topbar?.calendar ?? true,
        online: settings.topbar?.online ?? true,
        battery: settings.topbar?.battery ?? true,
        theme: settings.topbar?.theme ?? true,
      };
      setTopbarVisibility(topbar);
      setInitialSnapshot(JSON.stringify({
        searchEngine: settings.searchEngine,
        backgroundImage: settings.background.image ?? '',
        blur: settings.background.blur,
        topbar,
      }));
      setSaved(false);
      setFieldErrors({});
    }
  }

  const mutation = useMutation({
    mutationFn: async (input: {
      searchEngine: string;
      background: { image: string | null; blur: boolean };
      topbar: Record<TopbarToggleKey, boolean>;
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

  const currentSnapshot = JSON.stringify({
    searchEngine: searchEngine.trim(),
    backgroundImage: backgroundImage.trim(),
    blur,
    topbar: topbarVisibility,
  });
  const isDirty = initialSnapshot !== null && currentSnapshot !== initialSnapshot;

  // Revert unsaved local changes back to the settings as loaded
  // (the snapshot taken when the drawer initialized / last saved).
  const reset = (): void => {
    if (initialSnapshot === null) return;
    vibrate();
    const initial = JSON.parse(initialSnapshot) as {
      searchEngine: string;
      backgroundImage: string;
      blur: boolean;
      topbar: Record<TopbarToggleKey, boolean>;
    };
    setSearchEngine(initial.searchEngine);
    setBackgroundImage(initial.backgroundImage);
    setBlur(initial.blur);
    setTopbarVisibility(initial.topbar);
    setFieldErrors({});
    setSaved(false);
  };

  const save = (): void => {
    vibrate();
    mutation.mutate({
      searchEngine: searchEngine.trim(),
      background: {
        image: backgroundImage.trim() === '' ? null : backgroundImage.trim(),
        blur,
      },
      topbar: topbarVisibility,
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
      <Stack
        key={mountKey}
        sx={{ height: '100%' }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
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

              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Top bar</Typography>
              <Stack spacing={3}>
                {TOPBAR_TOGGLES.map(({ key, label }) => (
                  <Stack key={key} spacing={0.5}>
                    <FormControlLabel
                      labelPlacement="start"
                      label={label}
                      slotProps={{ typography: { variant: 'body1' } }}
                      sx={{ justifyContent: 'space-between', width: '100%', mx: 0 }}
                      control={(
                        <Switch
                          checked={topbarVisibility[key]}
                          onChange={(event) => {
                            setTopbarVisibility((prev) => ({ ...prev, [key]: event.target.checked }));
                            clearFieldError(`topbar.${key}`);
                          }}
                        />
                      )}
                    />
                    {fieldError(`topbar.${key}`) !== undefined && (
                      <Typography variant="caption" color="error">
                        {fieldError(`topbar.${key}`)}
                      </Typography>
                    )}
                  </Stack>
                ))}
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
          <Stack direction="row" spacing={1}>
            <Button
              variant="outlined"
              color="warning"
              startIcon={<RestartAlt />}
              onClick={reset}
              disabled={
                mutation.isPending || configuration.isPending || configuration.isError || !isDirty
              }
              sx={{ flexGrow: 1, bgcolor: 'transparent', '&:hover': { bgcolor: 'transparent' } }}
            >
              Reset settings
            </Button>
            <Button
              variant="contained"
              startIcon={<Save />}
              onClick={save}
              disabled={
                mutation.isPending || configuration.isPending || configuration.isError || !isDirty
              }
              sx={{ flexGrow: 1 }}
            >
            {mutation.isPending ? 'Saving…' : 'Save settings'}
            </Button>
          </Stack>
        </Stack>
      </Stack>
    </Drawer>
  );
};

export default SettingsDrawer;
