import { forwardRef, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertTitle,
  AppBar,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Zoom,
  Container,
  IconButton,
  Skeleton,
  Stack,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import GitHub from '@mui/icons-material/GitHub';
import Login from '@mui/icons-material/Login';
import WavingHand from '@mui/icons-material/WavingHand';
import Search from '@mui/icons-material/Search';
import SettingsIcon from '@mui/icons-material/Settings';
import CalendarMonth from '@mui/icons-material/CalendarMonth';
import Schedule from '@mui/icons-material/Schedule';
import WbSunny from '@mui/icons-material/WbSunny';
import Background from './Background.tsx';
import AuthButton, { LocalLoginForm } from './AuthButton.tsx';
import BatteryStatus from './BatteryStatus.tsx';
import CalendarDrawer from './CalendarDrawer.tsx';
import { CurrentDate, CurrentTime } from './Clock.tsx';
import PwaUpdateDialog from './PwaUpdateDialog.tsx';
import ThemeModeSwitch from './ThemeModeSwitch.tsx';
import OnlineStatus from './OnlineStatus.tsx';
import SettingsDrawer from './SettingsDrawer.tsx';
import { vibrate } from './vibrate.ts';
import WeatherWidget from './WeatherWidget.tsx';
import WorldClocksDrawer from './WorldClocksDrawer.tsx';
import { trpc } from './trpc.ts';
import type { ZoomProps } from '@mui/material/Zoom';
import type { ApplicationConfiguration, EntryConfiguration, FolderConfiguration } from '@aminnairi/launcher-server/config';


const ApplicationTile = ({ application }: { application: ApplicationConfiguration }) => {
  return (
    <Stack spacing={1} sx={{ minWidth: 0, alignItems: 'center' }}>
      <ButtonBase
        component="a"
        href={application.url}
        onClick={() => vibrate()}
        target="_blank"
        rel="noreferrer noopener"
        aria-label={`${application.name}: ${application.url}`}
        sx={(theme) => ({
          width: '100%',
          aspectRatio: '1',
          borderRadius: '28%',
          bgcolor: 'background.paper',
          color: 'primary.main',
          border: `1px solid ${theme.palette.divider}`,
          boxShadow: theme.shadows[2],
          transition: 'transform 120ms ease, box-shadow 120ms ease',
          '&:hover': {
            transform: 'scale(1.04)',
            boxShadow: theme.shadows[6],
          },
        })}
      >
        <Box
          component="img"
          src={application.icon}
          alt=""
          sx={{ width: '58%', height: '58%', objectFit: 'contain', pointerEvents: 'none' }}
        />
      </ButtonBase>
      <Typography
        variant="body2"
        align="center"
        noWrap
        title={application.name}
        sx={{ width: '100%', fontWeight: 500, color: 'text.primary', textShadow: '0 1px 6px rgba(0,0,0,0.35)' }}
      >
        {application.name}
      </Typography>
    </Stack>
  );
};


type ZoomTransitionProps = ZoomProps & { children?: React.ReactNode };

/** Zoom in/out transition used when a folder opens/closes (origin at center). */
const ZoomTransition = forwardRef<HTMLDivElement, ZoomTransitionProps>(function ZoomTransition(
  props,
  ref,
) {
  return (
    <Zoom
      {...props}
      ref={ref}
      timeout={{ enter: 260, exit: 200 }}
      style={{ transformOrigin: 'center' }}
    />
  );
});

const FolderTile = ({
  folder,
  onOpen,
}: {
  folder: FolderConfiguration;
  onOpen: (folder: FolderConfiguration) => void;
}) => (
  <Stack spacing={1} sx={{ minWidth: 0, alignItems: 'center' }}>
    <ButtonBase
      onClick={() => { vibrate(); onOpen(folder); }}
      aria-label={`Open folder ${folder.name} (${folder.applications.length} applications)`}
      aria-haspopup="dialog"
      sx={(theme) => ({
        width: '100%',
        aspectRatio: '1',
        borderRadius: '28%',
        bgcolor: 'background.paper',
        color: 'primary.main',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: theme.shadows[2],
        transition: 'transform 120ms ease, box-shadow 120ms ease',
        '&:hover': { transform: 'scale(1.04)', boxShadow: theme.shadows[6] },
      })}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gridTemplateRows: 'repeat(2, 1fr)',
          gap: 0.75,
          width: '62%',
          aspectRatio: '1',
        }}
      >
        {Array.from({ length: 4 }, (_, index) => {
          const application = folder.applications[index];
          return application !== undefined ? (
            <Box
              key={`${application.name}-${application.url}`}
              component="img"
              src={application.icon}
              alt=""
              sx={{
                width: '100%',
                height: '100%',
                aspectRatio: '1',
                p: 0.75,
                borderRadius: '30%',
                bgcolor: 'action.hover',
                objectFit: 'contain',
                boxSizing: 'border-box',
              }}
            />
          ) : (
            // Placeholder keeps the 2×2 preview layout stable when a
            // search filter leaves the folder with fewer than 4 apps.
            <Box key={`empty-${index}`} sx={{ aspectRatio: '1' }} />
          );
        })}
      </Box>
    </ButtonBase>
    <Typography variant="body2" align="center" noWrap title={folder.name} sx={{ width: '100%', fontWeight: 500, color: 'text.primary', textShadow: '0 1px 6px rgba(0,0,0,0.35)' }}>
      {folder.name}
    </Typography>
  </Stack>
);

const SYSTEM_FOLDER: FolderConfiguration = {
  type: 'folder',
  name: 'System',
  icon: '',
  applications: [],
};

/** The always-present Settings app tile (inside the System folder). */
const SettingsAppTile = ({ onClick }: { onClick: () => void }) => (
  <Stack spacing={1} sx={{ minWidth: 0, alignItems: 'center' }}>
    <ButtonBase
      onClick={() => { vibrate(); onClick(); }}
      aria-label="Open settings"
      sx={(theme) => ({
        width: '100%',
        aspectRatio: '1',
        borderRadius: '28%',
        bgcolor: 'background.paper',
        color: 'primary.main',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: theme.shadows[2],
        transition: 'transform 120ms ease, box-shadow 120ms ease',
        '&:hover': { transform: 'scale(1.04)', boxShadow: theme.shadows[6] },
      })}
    >
      <SettingsIcon sx={{ fontSize: { xs: 36, sm: 48 } }} />
    </ButtonBase>
    <Typography variant="body2" align="center" noWrap title="Settings" sx={{ width: '100%', fontWeight: 500, color: 'text.primary', textShadow: '0 1px 6px rgba(0,0,0,0.35)' }}>
      Settings
    </Typography>
  </Stack>
);

const BuiltInTile = ({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) => (
  <Stack spacing={1} sx={{ minWidth: 0, alignItems: 'center' }}>
    <ButtonBase
      onClick={() => { vibrate(); onClick(); }}
      aria-label={`Open ${label}`}
      sx={(theme) => ({
        width: '100%',
        aspectRatio: '1',
        borderRadius: '28%',
        bgcolor: 'background.paper',
        color: 'primary.main',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: theme.shadows[2],
        transition: 'transform 120ms ease, box-shadow 120ms ease',
        '&:hover': { transform: 'scale(1.04)', boxShadow: theme.shadows[6] },
      })}
    >
      {icon}
    </ButtonBase>
    <Typography variant="body2" align="center" noWrap title={label} sx={{ width: '100%', fontWeight: 500, color: 'text.primary', textShadow: '0 1px 6px rgba(0,0,0,0.35)' }}>
      {label}
    </Typography>
  </Stack>
);

const FolderDialog = ({
  folder,
  onClose,
  onOpenSettings,
  onOpenWeather,
  onOpenCalendar,
  onOpenClocks,
}: {
  folder: FolderConfiguration | null;
  onClose: () => void;
  onOpenSettings?: () => void;
  onOpenWeather?: () => void;
  onOpenCalendar?: () => void;
  onOpenClocks?: () => void;
}) => {
  // Keep rendering the last folder while the exit zoom-out runs, otherwise
  // the dialog would empty out as soon as `folder` becomes null.
  const [lastFolder, setLastFolder] = useState<FolderConfiguration | null>(null);
  // Adjust state during render (React-endorsed pattern) to remember the last folder.
  if (folder !== null && folder !== lastFolder) setLastFolder(folder);
  const displayedFolder = folder ?? lastFolder;

  return (
  <Dialog
    open={folder !== null}
    onClose={onClose}
    slots={{ transition: ZoomTransition }}
    slotProps={{
      backdrop: { sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } },
      paper: { sx: { borderRadius: 4, minWidth: { xs: '85vw', sm: 420 } } },
    }}
    aria-labelledby="folder-dialog-title"
  >
    {displayedFolder !== null && (
      <>
        <DialogTitle id="folder-dialog-title" sx={{ display: 'flex', alignItems: 'center', pr: 1 }}>
          <Typography variant="h6" component="span" sx={{ flexGrow: 1 }}>
            {displayedFolder.name}
          </Typography>
          <IconButton onClick={onClose} aria-label="Close folder">
            <Close />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: { xs: 2, sm: 3 },
              py: 1,
            }}
          >
            {displayedFolder.applications.map((application) => (
              <ApplicationTile
                key={`${application.name}-${application.url}`}
                application={application}
              />
            ))}
            {displayedFolder.name === 'System' && (
              <>
                {onOpenSettings !== undefined && (
                  <SettingsAppTile
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                  />
                )}
                {onOpenWeather !== undefined && (
                  <BuiltInTile
                    label="Weather"
                    icon={<WbSunny sx={{ fontSize: { xs: 36, sm: 48 } }} />}
                    onClick={() => { onClose(); onOpenWeather(); }}
                  />
                )}
                {onOpenCalendar !== undefined && (
                  <BuiltInTile
                    label="Calendar"
                    icon={<CalendarMonth sx={{ fontSize: { xs: 36, sm: 48 } }} />}
                    onClick={() => { onClose(); onOpenCalendar(); }}
                  />
                )}
                {onOpenClocks !== undefined && (
                  <BuiltInTile
                    label="Clocks"
                    icon={<Schedule sx={{ fontSize: { xs: 36, sm: 48 } }} />}
                    onClick={() => { onClose(); onOpenClocks(); }}
                  />
                )}
              </>
            )}
          </Box>
        </DialogContent>
      </>
    )}
  </Dialog>
  );
};


const matchesTerm = (term: string, ...values: ReadonlyArray<string>): boolean => {
  const needle = term.trim().toLowerCase();
  return needle === '' || values.some((value) => value.toLowerCase().includes(needle));
};

/** Filter apps by name/url/icon; folders match by name or by any contained app. */
const filterEntries = (
  entries: ReadonlyArray<EntryConfiguration>,
  term: string,
): ReadonlyArray<EntryConfiguration> => {
  if (term.trim() === '') return entries;
  const visible: Array<EntryConfiguration> = [];
  for (const entry of entries) {
    if (entry.type === 'folder') {
      if (matchesTerm(term, entry.name)) {
        visible.push(entry);
      } else {
        const applications = entry.applications.filter((application) =>
          matchesTerm(term, application.name, application.url, application.icon),
        );
        if (applications.length > 0) visible.push({ ...entry, applications });
      }
    } else if (matchesTerm(term, entry.name, entry.url, entry.icon)) {
      visible.push(entry);
    }
  }
  return visible;
};

function App() {
  const [openFolder, setOpenFolder] = useState<FolderConfiguration | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [clocksOpen, setClocksOpen] = useState(false);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const closeSearch = (): void => {
    setSearchOpen(false);
    setSearchTerm('');
  };

  /** Close every drawer/dialog so at most one is ever open at a time. */
  const closeAllDrawers = (): void => {
    setSettingsOpen(false);
    setWeatherOpen(false);
    setCalendarOpen(false);
    setClocksOpen(false);
    setOpenFolder(null);
  };

  // Pressing "/" (outside any text field) turns the app bar into a search bar.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (!isTyping && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const key = event.key.toLowerCase();
        if (event.key === '/') {
          event.preventDefault();
          closeAllDrawers();
          setSearchOpen(true);
          return;
        }
        // Toggle the target drawer, closing any other open drawer first
        // (e.g. opening Weather while Settings is open closes Settings).
        if (key === 'w') {
          const wasOpen = weatherOpen;
          closeAllDrawers();
          if (!wasOpen) setWeatherOpen(true);
        } else if (key === 'd' || key === 'c') {
          const wasOpen = calendarOpen;
          closeAllDrawers();
          if (!wasOpen) setCalendarOpen(true);
        } else if (key === 'h') {
          const wasOpen = clocksOpen;
          closeAllDrawers();
          if (!wasOpen) setClocksOpen(true);
        } else if (key === 's') {
          const wasOpen = settingsOpen;
          closeAllDrawers();
          if (!wasOpen) setSettingsOpen(true);
        }
      }
      if (event.key === 'Escape' && searchOpen) {
        closeSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, weatherOpen, calendarOpen, clocksOpen, settingsOpen]);

  const configuration = useQuery({
    queryKey: ['configuration'],
    queryFn: () => trpc.configuration.query(),
    retry: false,
  });

  // Login gate: while OIDC is configured, the whole app (not just the
  // button) waits for the auth check, so nothing flashes before redirect.
  const authSettings = configuration.data?.settings.auth;
  const oidc = authSettings;
  const auth = useQuery({
    queryKey: ['auth.me'],
    queryFn: () => trpc.auth.me.query(),
    enabled: oidc !== undefined,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const searchEngineTemplate = configuration.data?.settings.searchEngine;

  const systemVisible = matchesTerm(searchTerm, 'Settings', 'System');

  const openSearchEngine = (): void => {
    const query = searchTerm.trim();
    if (query === '') return;
    if (searchEngineTemplate === undefined) return;
    const url = searchEngineTemplate.replace('{query}', encodeURIComponent(query));
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Splash gate: with OIDC configured, show nothing but a spinner until
  // auth is resolved (and redirect to login if unauthenticated) — this
  // prevents the launcher flashing before the redirect.
  if (oidc !== undefined && auth.isPending) {
    return (
      <Box sx={{ minHeight: '100vh', color: 'text.primary' }}>
        <Background
          image={configuration.data?.settings.background.image}
          blur={configuration.data?.settings.background.blur ?? false}
        />
        <Stack
          spacing={2}
          sx={{ position: 'relative', zIndex: 1, minHeight: '100vh', alignItems: 'center', justifyContent: 'center' }}
        >
          <CircularProgress />
          <Typography color="text.secondary">Checking authentication…</Typography>
        </Stack>
        <PwaUpdateDialog />
      </Box>
    );
  }

  // Login page: shown instead of the apps while unauthenticated. The user
  // explicitly clicks to be redirected to the OIDC provider (no auto-redirect).
  if (oidc !== undefined && auth.data === null) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          color: 'text.primary',
        }}
      >
        <Background
          image={configuration.data?.settings.background.image}
          blur={configuration.data?.settings.background.blur ?? false}
        />
        {/* Top bar on the login page: theme button only (no clock/date/search/etc.) */}
        <Box sx={{ position: 'relative', zIndex: 1 }}>
          <AppBar position="static" color="transparent" elevation={0}>
            <Toolbar>
              <Box sx={{ flexGrow: 1 }} />
              <Tooltip title="GitHub" placement="bottom" arrow>
                <IconButton
                  component="a"
                  href="https://github.com/aminnairi/launcher"
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label="GitHub repository"
                  onClick={() => vibrate()}
                >
                  <GitHub />
                </IconButton>
              </Tooltip>
              <ThemeModeSwitch />
            </Toolbar>
          </AppBar>
        </Box>
        <Stack
          spacing={3}
          sx={{ position: 'relative', zIndex: 1, flexGrow: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center', textAlign: 'center', px: 2 }}
        >
          <Login sx={{ fontSize: 56 }} color="primary" />
          <Typography variant="h4" sx={{ fontFamily: '"JetBrains Mono", monospace' }}>
            Sign in required
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 420 }}>
            You need to sign in to access launcher.
          </Typography>
          {authSettings?.type === 'local' ? (
            <LocalLoginForm initialEmail={authSettings.email} />
          ) : (
            <Button
              component="a"
              href="/auth/login"
              variant="contained"
              size="large"
              startIcon={<Login />}
              onClick={() => vibrate()}
            >
              {authSettings?.type === 'oidc' ? authSettings.label : 'Sign in'}
            </Button>
          )}
        </Stack>
        <PwaUpdateDialog />
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', color: 'text.primary' }}>
      <Background
        image={configuration.data?.settings.background.image}
        blur={configuration.data?.settings.background.blur ?? false}
      />
      <Box sx={{ position: 'relative', zIndex: 1 }}>
      <AppBar position="static" color="transparent" elevation={0}>
        <Toolbar sx={{ px: { xs: 0.5, sm: 2 } }}>
          {searchOpen ? (
            <TextField
              fullWidth
              autoFocus
              variant="standard"
              placeholder="Search apps…"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  closeSearch();
                } else if (
                  event.key === 'Enter' &&
                  configuration.data !== undefined &&
                  filterEntries(configuration.data.applications, searchTerm).length === 0
                ) {
                  event.preventDefault();
                  openSearchEngine();
                }
              }}
              slotProps={{
                input: {
                  startAdornment: <Search sx={{ mr: 1, color: 'action.active' }} />,
                  endAdornment: (
                    <IconButton size="small" onClick={() => { vibrate(); closeSearch(); }} aria-label="Close search">
                      <Close fontSize="small" />
                    </IconButton>
                  ),
                },
              }}
            />
          ) : (
            <>
              <Tooltip title="World clocks (H)" placement="bottom" arrow>
                <ButtonBase
                  onClick={() => { vibrate(); setClocksOpen(true); }}
                  aria-label="Open world clocks (H)"
                  sx={{ borderRadius: 1, px: { xs: 0.25, sm: 1 }, py: 0.5 }}
                >
                  <CurrentTime />
                </ButtonBase>
              </Tooltip>
              <Box sx={{ flexGrow: 1, textAlign: 'center' }}>
                <Tooltip title="Calendar (C)" placement="bottom" arrow>
                  <ButtonBase
                    onClick={() => { vibrate(); setCalendarOpen(true); }}
                    aria-label="Open calendar (C)"
                    sx={{ borderRadius: 1, px: { xs: 0.25, sm: 1 }, py: 0.5 }}
                  >
                    <CurrentDate />
                  </ButtonBase>
                </Tooltip>
              </Box>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  marginLeft: 'auto',
                  minWidth: 0,
                  '& > *': { minWidth: 0, flexShrink: 1 },
                  '& .MuiIconButton-root': { padding: { xs: '6px', sm: 1 } },
                }}
              >
                <Tooltip title="Search ( / )" placement="bottom" arrow>
                  <IconButton color="inherit" aria-label="Search apps ( / )" onClick={() => { vibrate(); closeAllDrawers(); setSearchOpen(true); }}>
                    <Search />
                  </IconButton>
                </Tooltip>
                <WeatherWidget
                  open={weatherOpen}
                  onOpenChange={setWeatherOpen}
                  locations={configuration.data?.settings.weather ?? []}
                />
                <OnlineStatus />
                <BatteryStatus />
                <ThemeModeSwitch />
                <AuthButton oidc={authSettings !== undefined ? { label: authSettings.type === 'oidc' ? authSettings.label : 'Sign in' } : undefined} user={auth.data ?? null} />
              </Box>
            </>
          )}
        </Toolbar>
      </AppBar>

      <Container maxWidth="md">
        <Box sx={{ pt: { xs: 4, md: 8 } }} />
        {configuration.isPending ? (
          <Stack spacing={2} sx={{ py: 6, alignItems: 'center' }}>
            <CircularProgress />
            <Typography color="text.secondary">Loading your applications…</Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: { xs: 2, sm: 3 },
                width: '100%',
                maxWidth: 640,
              }}
            >
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} variant="rounded" animation="wave" sx={{ aspectRatio: '1', borderRadius: '28%' }} />
              ))}
            </Box>
          </Stack>
        ) : configuration.isError ? (
          <Alert severity="error" sx={{ whiteSpace: 'pre-wrap' }}>
            <AlertTitle>Could not load the configuration</AlertTitle>
            {configuration.error instanceof Error
              ? configuration.error.message
              : 'The server returned an unexpected error. Check that apps/server is running and that its config.json is valid.'}
          </Alert>
        ) : configuration.data.applications.length === 0 ? (
          <Stack spacing={3} sx={{ alignItems: 'center', textAlign: 'center', py: { xs: 4, md: 8 } }}>
            <WavingHand color="primary" sx={{ fontSize: 48 }} />
            <Typography variant="h1" sx={{ fontSize: { xs: '2rem', md: '3rem' } }}>
              Welcome to launcher
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 560 }}>
              No applications configured yet. Add your first apps by editing{' '}
              <code>apps/server/config.json</code> and reloading this page:
            </Typography>
            <Box
              component="pre"
              sx={(theme) => ({
                m: 0,
                p: 2,
                borderRadius: 2,
                bgcolor: 'background.paper',
                border: `1px solid ${theme.palette.divider}`,
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: '0.85rem',
                textAlign: 'left',
                overflowX: 'auto',
                maxWidth: '100%',
              })}
            >
              {`{
  "applications": [
    { "name": "Example",
      "icon": "https://www.google.com/s2/favicons?domain=example.com&sz=128",
      "url": "https://example.com" }
  ]
}`}
            </Box>
          </Stack>
        ) : filterEntries(configuration.data.applications, searchTerm).length === 0 && !systemVisible ? (
          <Alert severity="info">
            <AlertTitle>No matches</AlertTitle>
            No apps or folders match &quot;{searchTerm}&quot;. Press <code>Enter</code> to search the web
            instead, or <code>Esc</code> to clear the search.
          </Alert>
        ) : (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: { xs: 2, sm: 3 },
              width: '100%',
              maxWidth: 640,
              mx: 'auto',
              pb: 8,
            }}
          >
            {filterEntries(configuration.data.applications, searchTerm).map((entry) =>
              entry.type === 'folder' ? (
                <FolderTile
                  key={`folder-${entry.name}`}
                  folder={entry}
                  onOpen={setOpenFolder}
                />
              ) : (
                <ApplicationTile
                  key={`${entry.name}-${entry.url}`}
                  application={entry}
                />
              ),
            )}
            {systemVisible && (
              <Stack spacing={1} sx={{ minWidth: 0, alignItems: 'center' }}>
                <ButtonBase
                  onClick={() => { vibrate(); setOpenFolder(SYSTEM_FOLDER); }}
                  aria-label="Open folder System (1 application)"
                  aria-haspopup="dialog"
                  sx={(theme) => ({
                    width: '100%',
                    aspectRatio: '1',
                    borderRadius: '28%',
                    bgcolor: 'background.paper',
                    color: 'primary.main',
                    border: `1px solid ${theme.palette.divider}`,
                    boxShadow: theme.shadows[2],
                    transition: 'transform 120ms ease, box-shadow 120ms ease',
                    '&:hover': { transform: 'scale(1.04)', boxShadow: theme.shadows[6] },
                  })}
                >
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, 1fr)',
                      gridTemplateRows: 'repeat(2, 1fr)',
                      gap: 0.75,
                      width: '62%',
                      aspectRatio: '1',
                    }}
                  >
                    {[
                      <SettingsIcon key="settings" sx={{ width: '100%', height: '100%', aspectRatio: '1', p: 0.75, borderRadius: '30%', bgcolor: 'action.hover', boxSizing: 'border-box' }} />,
                      <WbSunny key="weather" sx={{ width: '100%', height: '100%', aspectRatio: '1', p: 0.75, borderRadius: '30%', bgcolor: 'action.hover', boxSizing: 'border-box' }} />,
                      <CalendarMonth key="calendar" sx={{ width: '100%', height: '100%', aspectRatio: '1', p: 0.75, borderRadius: '30%', bgcolor: 'action.hover', boxSizing: 'border-box' }} />,
                      <Schedule key="clocks" sx={{ width: '100%', height: '100%', aspectRatio: '1', p: 0.75, borderRadius: '30%', bgcolor: 'action.hover', boxSizing: 'border-box' }} />,
                    ]}
                  </Box>
                </ButtonBase>
                <Typography variant="body2" align="center" noWrap title="System" sx={{ width: '100%', fontWeight: 500, color: 'text.primary', textShadow: '0 1px 6px rgba(0,0,0,0.35)' }}>
                  System
                </Typography>
              </Stack>
            )}
          </Box>
        )}
      </Container>
      </Box>
      <FolderDialog
        folder={openFolder}
        onClose={() => setOpenFolder(null)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenWeather={() => setWeatherOpen(true)}
        onOpenCalendar={() => setCalendarOpen(true)}
        onOpenClocks={() => setClocksOpen(true)}
      />
      <CalendarDrawer open={calendarOpen} onClose={() => setCalendarOpen(false)} />
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <WorldClocksDrawer
        open={clocksOpen}
        onClose={() => setClocksOpen(false)}
        clocks={configuration.data?.settings.clocks ?? []}
      />
      <PwaUpdateDialog />
    </Box>
  );
}

export default App;
