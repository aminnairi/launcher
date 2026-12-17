import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  CardContent,
  Divider,
  Drawer,
  IconButton,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import Delete from '@mui/icons-material/Delete';
import Save from '@mui/icons-material/Save';
import SettingsGear from '@mui/icons-material/Settings';
import { trpc } from './trpc.ts';
import { vibrate } from './vibrate.ts';
import { useRemountOnOpen } from './useRemountOnOpen.ts';
import type {
  SettingsField,
  SettingsFieldErrors,
} from '@aminnairi/launcher-server/config';

interface LocationDraft {
  label: string;
  latitude: string;
  longitude: string;
}

interface ClockDraft {
  name: string;
  timeZone: string;
}

interface AppDraft {
  name: string;
  icon: string;
  url: string;
}

type EntryDraft =
  | ({ kind: 'app' } & AppDraft)
  | { kind: 'folder'; name: string; icon: string; apps: Array<AppDraft> };

/**
 * Live settings editor (right drawer). Edits search engine, background,
 * weather locations and world clocks, then persists them to config.json
 * via the server (`settings.update`). Authentication settings are
 * deliberately not editable here — they can only be changed on the server.
 */
const SettingsDrawer = ({
  open,
  onClose,
  onOpenWeather,
  onOpenCalendar,
  onOpenClocks,
}: {
  open: boolean;
  onClose: () => void;
  onOpenWeather?: () => void;
  onOpenCalendar?: () => void;
  onOpenClocks?: () => void;
}) => {
  const openDrawer = (openTarget: (() => void) | undefined): void => {
    if (openTarget === undefined) return;
    vibrate();
    onClose();
    openTarget();
  };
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
  const [locations, setLocations] = useState<Array<LocationDraft>>([]);
  const [clocks, setClocks] = useState<Array<ClockDraft>>([]);
  const [entries, setEntries] = useState<Array<EntryDraft>>([]);
  const [saved, setSaved] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SettingsFieldErrors>({});

  /** Type-safe exact-field error lookup (paths are SettingsField templates). */
  const fieldError = (field: SettingsField): string | undefined => fieldErrors[field];
  const weatherError = (
    index: number,
    field: 'latitude' | 'longitude' | 'label',
  ): string | undefined => fieldErrors[`weather.${index}.${field}`];
  const clockError = (
    index: number,
    field: 'name' | 'timeZone',
  ): string | undefined => fieldErrors[`clocks.${index}.${field}`];
  const appError = (
    index: number,
    field: 'name' | 'icon' | 'url',
  ): string | undefined => fieldErrors[`applications.${index}.${field}`];
  const folderAppError = (
    folderIndex: number,
    appIndex: number,
    field: 'name' | 'icon' | 'url',
  ): string | undefined =>
    fieldErrors[`applications.${folderIndex}.applications.${appIndex}.${field}`];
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
      setLocations(
        settings.weather.map((location) => ({
          label: location.label ?? '',
          latitude: String(location.latitude),
          longitude: String(location.longitude),
        })),
      );
      setClocks(settings.clocks.map((clock) => ({ ...clock })));
      setEntries(
        data.applications.map((entry) =>
          entry.type === 'folder'
            ? {
                kind: 'folder' as const,
                name: entry.name,
                icon: entry.icon,
                apps: entry.applications.map((application) => ({ ...application })),
              }
            : { kind: 'app' as const, ...entry },
        ),
      );
      setSaved(false);
      setFieldErrors({});
    }
  }

  const mutation = useMutation({
    mutationFn: async (input: {
      searchEngine: string;
      background: { image: string | null; blur: boolean };
      weather: Array<{ label: string; latitude: number; longitude: number }>;
      clocks: Array<{ name: string; timeZone: string }>;
      applications: Array<
        | ({ type: 'app' } & AppDraft)
        | { type: 'folder'; name: string; icon: string; applications: Array<AppDraft> }
      >;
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

  const updateLocation = (index: number, patch: Partial<LocationDraft>): void =>
    setLocations((previous) =>
      previous.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)),
    );
  const updateClock = (index: number, patch: Partial<ClockDraft>): void =>
    setClocks((previous) =>
      previous.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)),
    );

  const save = (): void => {
    vibrate();
    // Send every row as-is (even invalid ones): the server returns exact
    // per-field errors instead of rows silently disappearing from the form.
    const weather = locations.map((entry) => ({
      label: entry.label.trim(),
      latitude: Number.parseFloat(entry.latitude),
      longitude: Number.parseFloat(entry.longitude),
    }));
    mutation.mutate({
      searchEngine: searchEngine.trim(),
      background: {
        image: backgroundImage.trim() === '' ? null : backgroundImage.trim(),
        blur,
      },
      weather,
      clocks: clocks.map((entry) => ({
        name: entry.name.trim(),
        timeZone: entry.timeZone.trim(),
      })),
      applications: entries.map((entry) =>
        entry.kind === 'folder'
          ? {
              type: 'folder' as const,
              name: entry.name.trim(),
              icon: entry.icon.trim(),
              applications: entry.apps.map((application) => ({
                type: 'app' as const,
                name: application.name.trim(),
                icon: application.icon.trim(),
                url: application.url.trim(),
              })),
            }
          : {
              type: 'app' as const,
              name: entry.name.trim(),
              icon: entry.icon.trim(),
              url: entry.url.trim(),
            },
      ),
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
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            px: 2,
            py: 1,
            borderBottom: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Typography variant="h6" component="h2" sx={{ flexGrow: 1, fontFamily: '"JetBrains Mono", monospace' }}>
            Settings
          </Typography>
          <IconButton onClick={() => { vibrate(); onClose(); }} aria-label="Close settings">
            <Close />
          </IconButton>
        </Stack>

        <Stack spacing={3} sx={{ p: 2, flexGrow: 1, overflowY: 'auto' }}>
          {configuration.isPending ? (
            <Typography color="text.secondary">Loading settings…</Typography>
          ) : configuration.isError ? (
            <Alert severity="error">Could not load the current settings.</Alert>
          ) : (
            <>
              <Divider textAlign="left">
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Search engine</Typography>
              </Divider>
              <Stack spacing={3}>
                <TextField
                  label="Search URL template"
                  error={fieldError('searchEngine') !== undefined}
                  helperText={fieldError('searchEngine') ?? 'Use {query} as the placeholder, e.g. https://www.google.com/search?q={query}'}
                  value={searchEngine}
                  onChange={(event) => { setSearchEngine(event.target.value); clearFieldError('searchEngine'); }}
                  fullWidth
                  size="small"
                />
              </Stack>

              <Divider textAlign="left">
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Background</Typography>
              </Divider>
              <Stack spacing={3}>
                <TextField
                  label="Background image URL"
                  error={fieldError('background.image') !== undefined}
                  helperText={fieldError('background.image') ?? 'Leave empty for a random Unsplash mountain photo'}
                  value={backgroundImage}
                  onChange={(event) => { setBackgroundImage(event.target.value); clearFieldError('background.image'); }}
                  fullWidth
                  size="small"
                />
                <Stack direction="row" sx={{ alignItems: 'center' }}>
                  <Typography sx={{ flexGrow: 1 }}>Blur background</Typography>
                  <Switch
                    checked={blur}
                    onChange={(event) => { setBlur(event.target.checked); clearFieldError('background.blur'); }}
                    aria-label="Blur background"
                  />
                </Stack>
                {fieldError('background.blur') !== undefined && (
                  <Typography variant="caption" color="error">
                    {fieldError('background.blur')}
                  </Typography>
                )}
              </Stack>

              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Divider textAlign="left" sx={{ flexGrow: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Weather locations
                  </Typography>
                </Divider>
                <Tooltip title="Open weather drawer">
                  <IconButton
                    size="small"
                    aria-label="Open weather drawer"
                    onClick={() => openDrawer(onOpenWeather)}
                  >
                    <SettingsGear fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
              <Stack spacing={3}>
                {locations.map((entry, index) => (
                  <Stack key={index} spacing={3}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <TextField
                        label="Label"
                        error={weatherError(index, 'label') !== undefined}
                        helperText={weatherError(index, 'label')}
                        value={entry.label}
                        onChange={(event) => { updateLocation(index, { label: event.target.value }); clearFieldError(`weather.${index}.label`); }}
                        size="small"
                        sx={{ flexGrow: 1 }}
                      />
                      <IconButton
                        size="small"
                        aria-label="Remove location"
                        onClick={() => setLocations((prev) => prev.filter((_, i) => i !== index))}
                      >
                        <Delete fontSize="small" />
                      </IconButton>
                    </Stack>
                    <Stack direction="row" spacing={1}>
                      <TextField
                        label="Latitude"
                        error={weatherError(index, 'latitude') !== undefined}
                        helperText={weatherError(index, 'latitude')}
                        value={entry.latitude}
                        onChange={(event) => { updateLocation(index, { latitude: event.target.value }); clearFieldError(`weather.${index}.latitude`); }}
                        size="small"
                        sx={{ flexGrow: 1 }}
                        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                      />
                      <TextField
                        label="Longitude"
                        error={weatherError(index, 'longitude') !== undefined}
                        helperText={weatherError(index, 'longitude')}
                        value={entry.longitude}
                        onChange={(event) => { updateLocation(index, { longitude: event.target.value }); clearFieldError(`weather.${index}.longitude`); }}
                        size="small"
                        sx={{ flexGrow: 1 }}
                        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                      />
                    </Stack>
                  </Stack>
                ))}
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Add />}
                  onClick={() => setLocations((prev) => [...prev, { label: '', latitude: '48.8566', longitude: '2.3522' }])}
                >
                  Add location
                </Button>
              </Stack>

              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Divider textAlign="left" sx={{ flexGrow: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    World clocks
                  </Typography>
                </Divider>
                <Tooltip title="Open world clocks drawer">
                  <IconButton
                    size="small"
                    aria-label="Open world clocks drawer"
                    onClick={() => openDrawer(onOpenClocks)}
                  >
                    <SettingsGear fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
              <Stack spacing={3}>
                {clocks.map((entry, index) => (
                  <Stack key={index} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <TextField
                      label="Name"
                      error={clockError(index, 'name') !== undefined}
                      helperText={clockError(index, 'name')}
                      value={entry.name}
                      onChange={(event) => { updateClock(index, { name: event.target.value }); clearFieldError(`clocks.${index}.name`); }}
                      size="small"
                      sx={{ flexGrow: 1 }}
                    />
                    <TextField
                      label="Timezone"
                      error={clockError(index, 'timeZone') !== undefined}
                      helperText={clockError(index, 'timeZone')}
                      value={entry.timeZone}
                      onChange={(event) => { updateClock(index, { timeZone: event.target.value }); clearFieldError(`clocks.${index}.timeZone`); }}
                      size="small"
                      sx={{ flexGrow: 1 }}
                    />
                    <IconButton
                      size="small"
                      aria-label="Remove clock"
                      onClick={() => setClocks((prev) => prev.filter((_, i) => i !== index))}
                    >
                      <Delete fontSize="small" />
                    </IconButton>
                  </Stack>
                ))}
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Add />}
                  onClick={() => setClocks((prev) => [...prev, { name: '', timeZone: 'Europe/Paris' }])}
                >
                  Add clock
                </Button>
              </Stack>

              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Divider textAlign="left" sx={{ flexGrow: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Calendar
                  </Typography>
                </Divider>
                <Tooltip title="Open calendar drawer">
                  <IconButton
                    size="small"
                    aria-label="Open calendar drawer"
                    onClick={() => openDrawer(onOpenCalendar)}
                  >
                    <SettingsGear fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                The calendar follows your browser locale — nothing to configure.
              </Typography>

              <Divider textAlign="left">
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  Applications
                </Typography>
              </Divider>
              <Stack spacing={3}>
                {entries.map((entry, index) =>
                  entry.kind === 'app' ? (
                    <Card key={index} variant="outlined" sx={{ borderRadius: 2 }}>
                      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                    <Stack spacing={3}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <TextField
                          label="Name"
                          error={appError(index, 'name') !== undefined}
                          helperText={appError(index, 'name')}
                          value={entry.name}
                          onChange={(event) => {
                            setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'app' ? { ...e, name: event.target.value } : e));
                            clearFieldError(`applications.${index}.name`);
                          }}
                          size="small"
                          sx={{ flexGrow: 1 }}
                        />
                        <IconButton
                          size="small"
                          aria-label="Remove app"
                          onClick={() => setEntries((prev) => prev.filter((_, i) => i !== index))}
                        >
                          <Delete fontSize="small" />
                        </IconButton>
                      </Stack>
                      <TextField
                        label="Icon URL"
                        error={appError(index, 'icon') !== undefined}
                        helperText={appError(index, 'icon')}
                        value={entry.icon}
                        onChange={(event) => {
                          setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'app' ? { ...e, icon: event.target.value } : e));
                          clearFieldError(`applications.${index}.icon`);
                        }}
                        size="small"
                        fullWidth
                      />
                      <TextField
                        label="URL"
                        error={appError(index, 'url') !== undefined}
                        helperText={appError(index, 'url')}
                        value={entry.url}
                        onChange={(event) => {
                          setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'app' ? { ...e, url: event.target.value } : e));
                          clearFieldError(`applications.${index}.url`);
                        }}
                        size="small"
                        fullWidth
                      />
                    </Stack>
                      </CardContent>
                    </Card>
                  ) : (
                    <Stack key={index} spacing={3}>
                      <Divider textAlign="left">
                        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                          {entry.name.trim() !== '' ? entry.name : 'Folder'}
                        </Typography>
                      </Divider>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <TextField
                          label="Folder name"
                          error={appError(index, 'name') !== undefined}
                          helperText={appError(index, 'name')}
                          value={entry.name}
                          onChange={(event) => {
                            setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'folder' ? { ...e, name: event.target.value } : e));
                            clearFieldError(`applications.${index}.name`);
                          }}
                          size="small"
                          sx={{ flexGrow: 1 }}
                        />
                        <IconButton
                          size="small"
                          aria-label="Remove folder"
                          onClick={() => setEntries((prev) => prev.filter((_, i) => i !== index))}
                        >
                          <Delete fontSize="small" />
                        </IconButton>
                      </Stack>
                      <TextField
                        label="Folder icon URL"
                        error={appError(index, 'icon') !== undefined}
                        helperText={appError(index, 'icon')}
                        value={entry.icon}
                        onChange={(event) => {
                          setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'folder' ? { ...e, icon: event.target.value } : e));
                          clearFieldError(`applications.${index}.icon`);
                        }}
                        size="small"
                        fullWidth
                      />
                      {entry.apps.map((application, appIndex) => (
                        <Card key={appIndex} variant="outlined" sx={{ borderRadius: 2 }}>
                          <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                        <Stack spacing={3}>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <TextField
                              label="Name"
                              error={folderAppError(index, appIndex, 'name') !== undefined}
                              helperText={folderAppError(index, appIndex, 'name')}
                              value={application.name}
                              onChange={(event) => {
                                setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'folder' ? { ...e, apps: e.apps.map((a, j) => j === appIndex ? { ...a, name: event.target.value } : a) } : e));
                                clearFieldError(`applications.${index}.applications.${appIndex}.name`);
                              }}
                              size="small"
                              sx={{ flexGrow: 1 }}
                            />
                            <IconButton
                              size="small"
                              aria-label="Remove app from folder"
                              onClick={() => setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'folder' ? { ...e, apps: e.apps.filter((_, j) => j !== appIndex) } : e))}
                            >
                              <Delete fontSize="small" />
                            </IconButton>
                          </Stack>
                          <TextField
                            label="Icon URL"
                            error={folderAppError(index, appIndex, 'icon') !== undefined}
                            helperText={folderAppError(index, appIndex, 'icon')}
                            value={application.icon}
                            onChange={(event) => {
                              setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'folder' ? { ...e, apps: e.apps.map((a, j) => j === appIndex ? { ...a, icon: event.target.value } : a) } : e));
                              clearFieldError(`applications.${index}.applications.${appIndex}.icon`);
                            }}
                            size="small"
                            fullWidth
                          />
                          <TextField
                            label="URL"
                            error={folderAppError(index, appIndex, 'url') !== undefined}
                            helperText={folderAppError(index, appIndex, 'url')}
                            value={application.url}
                            onChange={(event) => {
                              setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'folder' ? { ...e, apps: e.apps.map((a, j) => j === appIndex ? { ...a, url: event.target.value } : a) } : e));
                              clearFieldError(`applications.${index}.applications.${appIndex}.url`);
                            }}
                            size="small"
                            fullWidth
                          />
                        </Stack>
                          </CardContent>
                        </Card>
                      ))}
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<Add />}
                        onClick={() => setEntries((prev) => prev.map((e, i) => i === index && e.kind === 'folder' ? { ...e, apps: [...e.apps, { name: '', icon: '', url: '' }] } : e))}
                      >
                        Add app in folder
                      </Button>
                    </Stack>
                  ),
                )}
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<Add />}
                    onClick={() => setEntries((prev) => [...prev, { kind: 'app', name: '', icon: '', url: '' }])}
                    sx={{ flexGrow: 1 }}
                  >
                    Add app
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<Add />}
                    onClick={() => setEntries((prev) => [...prev, { kind: 'folder', name: '', icon: '', apps: [] }])}
                    sx={{ flexGrow: 1 }}
                  >
                    Add folder
                  </Button>
                </Stack>
                {fieldError('applications') !== undefined && (
                  <Alert severity="error">{fieldError('applications')}</Alert>
                )}
              </Stack>

              <Divider />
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
          {fieldError('weather') !== undefined && (
            <Alert severity="error">{fieldError('weather')}</Alert>
          )}
          {fieldError('clocks') !== undefined && (
            <Alert severity="error">{fieldError('clocks')}</Alert>
          )}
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
