import { cloneElement, createElement, forwardRef, isValidElement, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertTitle,
  AppBar,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Container,
  IconButton,
  Skeleton,
  Stack,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Apps from '@mui/icons-material/Apps';
import Close from '@mui/icons-material/Close';
import Delete from '@mui/icons-material/Delete';
import Edit from '@mui/icons-material/Edit';
import GitHub from '@mui/icons-material/GitHub';
import Login from '@mui/icons-material/Login';
import WavingHand from '@mui/icons-material/WavingHand';
import Search from '@mui/icons-material/Search';
import SettingsIcon from '@mui/icons-material/Settings';
import CalendarMonth from '@mui/icons-material/CalendarMonth';
import Calculate from '@mui/icons-material/Calculate';
import Schedule from '@mui/icons-material/Schedule';
import WbSunny from '@mui/icons-material/WbSunny';
import Download from '@mui/icons-material/Download';
import Background from './Background.tsx';
import AuthButton, { LocalLoginForm } from './AuthButton.tsx';
import BatteryStatus from './BatteryStatus.tsx';
import CalendarDrawer from './CalendarDrawer.tsx';
import CalculatorDrawer from './CalculatorDrawer.tsx';
import { CurrentDate, CurrentTime } from './Clock.tsx';
import PwaUpdateDialog from './PwaUpdateDialog.tsx';
import ThemeModeSwitch from './ThemeModeSwitch.tsx';
import OnlineStatus from './OnlineStatus.tsx';
import SettingsDrawer from './SettingsDrawer.tsx';
import { vibrate } from './vibrate.ts';
import WeatherWidget from './WeatherWidget.tsx';
import WorldClocksDrawer from './WorldClocksDrawer.tsx';
import type { ClocksTab } from './WorldClocksDrawer.tsx';
import CreateEntryDialog from './CreateEntryDialog.tsx';
import type { CreatedEntry } from './CreateEntryDialog.tsx';
import SpeedDialMenu from './SpeedDialMenu.tsx';
import { trpc } from './trpc.ts';
import type { FadeProps } from '@mui/material/Fade';
import folderViewTransitionName from './folderViewTransitionName.ts';
import withViewTransition from './withViewTransition.ts';
import usePwaInstall from './usePwaInstall.ts';
import type { ApplicationConfiguration, EntryConfiguration } from '@aminnairi/launcher-server/config';


/** Small edit affordance shown under a tile while edit mode is on. */
const TileEditButton = ({
  label,
  onEdit,
}: {
  label: string;
  onEdit: () => void;
}) => (
  <Tooltip title={label} placement="top" arrow>
    <IconButton
      size="small"
      color="primary"
      aria-label={label}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        vibrate();
        onEdit();
      }}
      sx={(theme) => ({
        bgcolor: 'background.paper',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: theme.shadows[1],
        // No hover color change on tile actions (theme hover overridden);
        // the tooltip carries the label instead.
        '&:hover': { bgcolor: 'background.paper' },
      })}
    >
      <Edit fontSize="small" />
    </IconButton>
  </Tooltip>
);

/** Small delete affordance shown under a tile while edit mode is on. */
const TileDeleteButton = ({
  label,
  onDelete,
}: {
  label: string;
  onDelete: () => void;
}) => (
  <Tooltip title={label} placement="top" arrow>
    <IconButton
      size="small"
      color="error"
      aria-label={label}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        vibrate();
        onDelete();
      }}
      sx={(theme) => ({
        bgcolor: 'background.paper',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: theme.shadows[1],
        // No hover color change on tile actions (theme hover overridden);
        // the tooltip carries the label instead.
        '&:hover': { bgcolor: 'background.paper' },
      })}
    >
      <Delete fontSize="small" />
    </IconButton>
  </Tooltip>
);

/**
 * App icon image with a fallback: if the configured icon URL fails to
 * load (broken/expired link), a generic app glyph is shown instead of
 * a broken-image placeholder.
 */
const AppIconImage = ({
  src,
  altName,
  sx,
}: {
  src: string;
  altName: string;
  sx: import('@mui/material').SxProps<import('@mui/material').Theme>;
}) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  if (broken) {
    return (
      <Box
        role="img"
        aria-label={`Icon for ${altName} unavailable`}
        sx={[
          ...(Array.isArray(sx) ? sx : [sx]),
          { display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'text.secondary' },
        ]}
      >
        <Apps sx={{ width: '55%', height: '55%' }} />
      </Box>
    );
  }
  return (
    <Box
      component="img"
      src={src}
      alt=""
      onError={() => setBroken(true)}
      sx={sx}
    />
  );
};

const ApplicationTile = ({
  application,
  onDelete,
  onEdit,
  tabbable = true,
  sameTab = false,
}: {
  application: ApplicationConfiguration;
  /** When set (edit mode), an edit button is shown below the tile. */
  onEdit?: () => void;
  /** When set (edit mode), a delete button is shown below the tile. */
  onDelete?: () => void;
  /** Top-level apps leave the tab order in edit mode (in-folder apps
   *  and folders stay tabbable). */
  tabbable?: boolean;
  /** Open in this tab (touch device running the installed app, where
   *  same-tab lets Android route to an installed target app) instead
   *  of a new window. */
  sameTab?: boolean;
}) => {
  return (
    <Stack spacing={1} sx={{ minWidth: 0, alignItems: 'center' }}>
      <Typography
        variant="body2"
        align="center"
        noWrap
        title={application.name}
        sx={{ width: '100%', fontWeight: 500, color: 'text.primary', textShadow: '0 1px 6px rgba(0,0,0,0.35)' }}
      >
        {application.name}
      </Typography>
      <ButtonBase
        // Same-tab navigation (no target=_blank): on Android, _blank from
        // the installed launcher opens a Custom Tab instead of routing to
        // an already-installed app; same-tab lets the system resolve it.
        // In edit mode apps are not navigable (their edit/delete buttons
        // below are the actions); folders remain clickable to enter them.
        component={onEdit !== undefined || onDelete !== undefined ? 'button' : 'a'}
        href={onEdit !== undefined || onDelete !== undefined ? undefined : application.url}
        onClick={(event: { preventDefault: () => void }) => {
          if (onEdit !== undefined || onDelete !== undefined) event.preventDefault();
          else vibrate();
        }}
        target={sameTab || onEdit !== undefined || onDelete !== undefined ? undefined : '_blank'}
        rel={sameTab || onEdit !== undefined || onDelete !== undefined ? undefined : 'noreferrer noopener'}
        tabIndex={tabbable ? undefined : -1}
        aria-label={`${application.name}: ${application.url}`}
        sx={(theme) => ({
          width: '100%',
          aspectRatio: '1',
          borderRadius: `${theme.tileRadius}px`,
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
        <AppIconImage
          src={application.icon}
          altName={application.name}
          sx={{ width: '58%', height: '58%', objectFit: 'contain', pointerEvents: 'none' }}
        />
      </ButtonBase>
      {(onEdit !== undefined || onDelete !== undefined) && (
        <Stack direction="row" spacing={1}>
          {onEdit !== undefined && (
            <TileEditButton label={`Edit app ${application.name}`} onEdit={onEdit} />
          )}
          {onDelete !== undefined && (
            <TileDeleteButton label={`Delete app ${application.name}`} onDelete={onDelete} />
          )}
        </Stack>
      )}
    </Stack>
  );
};


type InstantTransitionProps = FadeProps & { children?: React.ReactNode };

/**
 * No-op stand-in for the dialog's zoom transition: reports enter/exit as
 * immediately complete so MUI unmounts the dialog promptly, leaving the
 * tile↔dialog morph entirely to the View Transition API (an animated MUI
 * transition would fight the snapshots the browser captures).
 */
const InstantTransition = forwardRef<HTMLDivElement, InstantTransitionProps>(function InstantTransition(
  props,
  ref,
) {
  const {
    children,
    in: inProp,
    onEnter,
    onEntering,
    onEntered,
    onExit,
    onExiting,
    onExited,
    appear: _appear,
    timeout: _timeout,
    easing: _easing,
    addEndListener: _addEndListener,
    style,
    ...rest
  } = props;
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const enteredRef = useRef(false);
  const setRef = (node: HTMLDivElement | null): void => {
    nodeRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref !== null) ref.current = node;
  };
  useEffect(() => {
    const node = nodeRef.current;
    if (node === null) return;
    if (inProp === true && !enteredRef.current) {
      enteredRef.current = true;
      onEnter?.(node, true);
      onEntering?.(node, true);
      onEntered?.(node, true);
    } else if (inProp !== true && enteredRef.current) {
      enteredRef.current = false;
      onExit?.(node);
      onExiting?.(node);
      onExited?.(node);
    }
  }, [inProp, onEnter, onEntering, onEntered, onExit, onExiting, onExited]);
  if (!isValidElement(children)) return null;
  return cloneElement(children, {
    ...rest,
    style: { ...style, ...(children as React.ReactElement<{ style?: React.CSSProperties }>).props.style },
    ref: setRef,
  } as Partial<unknown> & { style?: React.CSSProperties });
});

/** Built-in System apps, always present and searchable. */
const BUILTIN_APPS = [
  { id: 'settings', label: 'Settings', keywords: 'settings system config preferences', Icon: SettingsIcon },
  { id: 'weather', label: 'Weather', keywords: 'weather forecast rain wind temperature meteo', Icon: WbSunny },
  { id: 'calendar', label: 'Calendar', keywords: 'calendar date month day', Icon: CalendarMonth },
  { id: 'calculator', label: 'Calculator', keywords: 'calculator calculate arithmetic math addition subtraction multiplication division', Icon: Calculate },
  { id: 'clocks', label: 'Clocks', keywords: 'clocks clock time timezone hours', Icon: Schedule },
] as const;

type BuiltinAppId = (typeof BUILTIN_APPS)[number]['id'] | 'install';

/** Keyboard shortcut that opens each built-in app (shown in tooltips). */
const BUILTIN_SHORTCUTS: Record<BuiltinAppId, string | undefined> = {
  settings: 'S',
  weather: 'W',
  calendar: 'D',
  clocks: 'H',
  calculator: 'C',
  install: undefined,
};

/** "Install app" tile: built in like the System apps, but only shown
 *  while the launcher is not installed yet (see usePwaInstall). It is
 *  appended last in the System folder. */
const INSTALL_APPLICATION: BuiltinApplication = {
  kind: 'builtin',
  id: 'install',
  name: 'Install app',
  keywords: 'install app home screen pwa add to home screen',
  Icon: Download,
};

/** A built-in app, modeled exactly like a config app (name + icon) plus its action id. */
interface BuiltinApplication {
  kind: 'builtin';
  id: BuiltinAppId;
  name: string;
  keywords: string;
  Icon: (typeof BUILTIN_APPS)[number]['Icon'];
}

type UnifiedApplication = ApplicationConfiguration | BuiltinApplication;

interface UnifiedFolder {
  type: 'folder';
  name: string;
  applications: ReadonlyArray<UnifiedApplication>;
  /** The always-present System folder: built in, never deletable. */
  builtin?: boolean;
}

type UnifiedEntry = ApplicationConfiguration | UnifiedFolder;

const isBuiltinApplication = (application: UnifiedApplication): application is BuiltinApplication =>
  'kind' in application && application.kind === 'builtin';

/** The always-present System folder, shaped like any config folder. */
const SYSTEM_ENTRY: UnifiedFolder = {
  type: 'folder',
  name: 'System',
  builtin: true,
  applications: BUILTIN_APPS.map((builtin) => ({
    kind: 'builtin' as const,
    id: builtin.id,
    name: builtin.label,
    keywords: builtin.keywords,
    Icon: builtin.Icon,
  })),
};

const FolderTile = ({
  folder,
  onOpen,
  onDelete,
  onEdit,
  viewTransitionName,
  hidden = false,
}: {
  folder: UnifiedFolder;
  onOpen: (folder: UnifiedFolder) => void;
  /** When set (edit mode, config folders only), an edit button is
   *  shown below the tile. */
  onEdit?: () => void;
  /** When set (edit mode, config folders only), a delete button is
   *  shown below the tile. */
  onDelete?: () => void;
  /** Shared-element name for the open morph; 'none' while this folder's
   *  dialog is open (the dialog paper owns the name in that snapshot). */
  viewTransitionName?: string;
  /** True while this folder's dialog is open: the tile itself is hidden so
   *  it doesn't ghost through the backdrop blur next to the dialog that
   *  morphs from it. Visibility flips in the same commit that starts the
   *  close transition, so the reverse morph lands on the restored tile. */
  hidden?: boolean;
}) => (
  <Stack spacing={1} sx={{ minWidth: 0, alignItems: 'center' }}>
    <Typography variant="body2" align="center" noWrap title={folder.name} sx={{ width: '100%', fontWeight: 500, color: 'text.primary', textShadow: '0 1px 6px rgba(0,0,0,0.35)' }}>
      {folder.name}
    </Typography>
    <ButtonBase
      onClick={() => { vibrate(); onOpen(folder); }}
      aria-label={`Open folder ${folder.name} (${folder.applications.length} applications)`}
      aria-haspopup="dialog"
      sx={(theme) => ({
        width: '100%',
        aspectRatio: '1',
        borderRadius: `${theme.tileRadius}px`,
        bgcolor: 'background.paper',
        color: 'primary.main',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: theme.shadows[2],
        visibility: hidden ? 'hidden' : 'visible',
        viewTransitionName: viewTransitionName ?? 'none',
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
        {folder.applications.slice(0, 4).map((application) =>
          isBuiltinApplication(application) ? (
            createElement(application.Icon, {
              key: application.id,
              sx: {
                width: '100%',
                height: '100%',
                aspectRatio: '1',
                p: 0.75,
                borderRadius: '30%',
                bgcolor: 'action.hover',
                boxSizing: 'border-box',
              },
            })
          ) : (
            <AppIconImage
              key={`${application.name}-${application.url}`}
              src={application.icon}
              altName={application.name}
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
          ),
        )}
        {/* A single visual add placeholder as the first empty preview
            slot (config folders with fewer than 4 apps): it is NOT
            clickable while closed — adding happens inside the folder. */}
        {folder.builtin !== true && folder.applications.length < 4 && (
          <Box
            aria-hidden="true"
            title={`Add app to folder ${folder.name}`}
            sx={(theme) => ({
              width: '100%',
              height: '100%',
              aspectRatio: '1',
              borderRadius: '30%',
              bgcolor: 'action.hover',
              border: `2px dashed ${theme.palette.divider}`,
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'primary.main',
            })}
          >
            <Add sx={{ fontSize: 16 }} />
          </Box>
        )}
      </Box>
    </ButtonBase>
    {(onEdit !== undefined || onDelete !== undefined) && (
      <Stack direction="row" spacing={1}>
        {onEdit !== undefined && (
          <TileEditButton label={`Edit folder ${folder.name}`} onEdit={onEdit} />
        )}
        {onDelete !== undefined && (
          <TileDeleteButton label={`Delete folder ${folder.name}`} onDelete={onDelete} />
        )}
      </Stack>
    )}
  </Stack>
);

const BuiltInTile = ({
  label,
  icon,
  onClick,
  shortcut,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  /** Keyboard shortcut shown in the tooltip, when one exists. */
  shortcut?: string;
}) => (
  <Stack spacing={1} sx={{ minWidth: 0, alignItems: 'center' }}>
    <Typography variant="body2" align="center" noWrap title={label} sx={{ width: '100%', fontWeight: 500, color: 'text.primary', textShadow: '0 1px 6px rgba(0,0,0,0.35)' }}>
      {label}
    </Typography>
    <Tooltip title={shortcut !== undefined ? `${label} (${shortcut})` : label} placement="top" arrow>
    <ButtonBase
      onClick={() => { vibrate(); onClick(); }}
      aria-label={shortcut !== undefined ? `Open ${label} (${shortcut})` : `Open ${label}`}
      sx={(theme) => ({
        width: '100%',
        aspectRatio: '1',
        borderRadius: `${theme.tileRadius}px`,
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
    </Tooltip>
  </Stack>
);

/** App-shaped tile at the end of a folder's list to add an app to it.
 *  In edit mode it stays clickable but leaves the tab order. */
const AddAppTile = ({
  onClick,
  focusable = true,
}: {
  onClick: () => void;
  focusable?: boolean;
}) => (
  <Stack spacing={1} sx={{ minWidth: 0, alignItems: 'center' }}>
    <Typography variant="body2" align="center" noWrap title="Add app" sx={{ width: '100%', fontWeight: 500, color: 'text.primary', textShadow: '0 1px 6px rgba(0,0,0,0.35)' }}>
      Add app
    </Typography>
    <ButtonBase
      onClick={() => { vibrate(); onClick(); }}
      tabIndex={focusable ? undefined : -1}
      aria-label="Add app to this folder"
      sx={(theme) => ({
        width: '100%',
        aspectRatio: '1',
        borderRadius: `${theme.tileRadius}px`,
        bgcolor: 'background.paper',
        color: 'primary.main',
        border: `2px dashed ${theme.palette.divider}`,
        boxShadow: theme.shadows[2],
        transition: 'transform 120ms ease, box-shadow 120ms ease',
        '&:hover': { transform: 'scale(1.04)', boxShadow: theme.shadows[6] },
      })}
    >
      <Add sx={{ fontSize: { xs: 36, sm: 48 } }} />
    </ButtonBase>
  </Stack>
);

const FolderDialog = ({
  folder,
  onClose,
  onOpenBuiltin,
  editMode = false,
  onDeleteApplication,
  onEditApplication,
  onAddApplication,
  sameTab = false,
}: {
  folder: UnifiedFolder | null;
  onClose: () => void;
  onOpenBuiltin?: (id: BuiltinAppId) => void;
  /** In edit mode, config apps get edit/delete buttons below their tile
   *  (built-in system apps never do). */
  editMode?: boolean;
  onDeleteApplication?: (folder: UnifiedFolder, application: ApplicationConfiguration) => void;
  onEditApplication?: (folder: UnifiedFolder, application: ApplicationConfiguration) => void;
  /** Shown as an app-like tile at the end of a config folder's list. */
  onAddApplication?: (folder: UnifiedFolder) => void;
  /** Same-tab navigation for tiles (touch + installed launcher). */
  sameTab?: boolean;
}) => {
  // Keep rendering the last folder while the exit zoom-out runs, otherwise
  // the dialog would empty out as soon as `folder` becomes null.
  const [lastFolder, setLastFolder] = useState<UnifiedFolder | null>(null);
  // Adjust state during render (React-endorsed pattern) to remember the last folder.
  if (folder !== null && folder !== lastFolder) setLastFolder(folder);
  const displayedFolder = folder ?? lastFolder;

  return (
  <Dialog
    open={folder !== null}
    onClose={onClose}
    slots={{ transition: InstantTransition }}
    slotProps={{
      backdrop: { sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } },
      paper: {
        sx: (theme) => ({
          borderRadius: `${theme.radius.lg}px`,
          minWidth: { xs: '85vw', sm: 420 },
          // Same name as the clicked tile so opening morphs tile → dialog.
          // Dropped as soon as closing starts (folder === null) so the tile
          // owns the name again in the "after" snapshot for the reverse morph.
          viewTransitionName:
            folder !== null && displayedFolder !== null
              ? folderViewTransitionName(displayedFolder.name)
              : 'none',
        }),
      },
    }}
    aria-labelledby="folder-dialog-title"
  >
    {displayedFolder !== null && (
      <>
        <DialogTitle id="folder-dialog-title" sx={{ display: 'flex', alignItems: 'center' }}>
          <Typography variant="h6" component="span" sx={{ flexGrow: 1, textAlign: 'center' }}>
            {displayedFolder.name}
          </Typography>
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
            {displayedFolder.applications.map((application) =>
              isBuiltinApplication(application) ? (
                <BuiltInTile
                  key={application.id}
                  label={application.name}
                  shortcut={BUILTIN_SHORTCUTS[application.id]}
                  icon={createElement(application.Icon, {
                    sx: { fontSize: { xs: 36, sm: 48 } },
                  })}
                  onClick={() => {
                    // In edit mode built-in apps are not activatable either
                    // (folders stay clickable; see FolderTile).
                    if (editMode) return;
                    // runBuiltin closes the folder itself; closing here too
                    // would start a second, competing transition in the
                    // same click.
                    if (onOpenBuiltin !== undefined) onOpenBuiltin(application.id);
                    else onClose();
                  }}
                />
              ) : (
                <ApplicationTile
                  key={`${application.name}-${application.url}`}
                  application={application}
                  sameTab={sameTab}
                  onEdit={
                    editMode && onEditApplication !== undefined
                      ? () => onEditApplication(displayedFolder, application)
                      : undefined
                  }
                  onDelete={
                    editMode && onDeleteApplication !== undefined
                      ? () => onDeleteApplication(displayedFolder, application)
                      : undefined
                  }
                />
              ),
            )}
            {displayedFolder.builtin !== true && onAddApplication !== undefined && (
              <AddAppTile onClick={() => onAddApplication(displayedFolder)} focusable={!editMode} />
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

/** Filter entries by name only (config and built-in apps alike);
 * folders match by name or by any contained app (children compacted). */
const filterEntries = (
  entries: ReadonlyArray<UnifiedEntry>,
  term: string,
): ReadonlyArray<UnifiedEntry> => {
  if (term.trim() === '') return entries;
  const visible: Array<UnifiedEntry> = [];
  for (const entry of entries) {
    if (entry.type === 'folder') {
      if (matchesTerm(term, entry.name)) {
        visible.push(entry);
      } else {
        const applications = entry.applications.filter((application) =>
          matchesTerm(term, application.name),
        );
        if (applications.length > 0) visible.push({ ...entry, applications });
      }
    } else if (matchesTerm(term, entry.name)) {
      visible.push(entry);
    }
  }
  return visible;
};

/** Drawers addressable (and deep-linkable) via `?drawer=<id>` in the URL.
 *  This is what the manifest `shortcuts` target, e.g. `/?drawer=calculator`. */
type DrawerId = 'weather' | 'calendar' | 'clocks' | 'chrono' | 'timer' | 'calculator';

const DRAWER_PARAM = 'drawer';

const drawerFromSearch = (search: string): DrawerId | null => {
  const value = new URLSearchParams(search).get(DRAWER_PARAM);
  return value === 'weather' || value === 'calendar' || value === 'clocks' || value === 'chrono' || value === 'timer' || value === 'calculator'
    ? value
    : null;
};

/** The drawer requested by the URL at first load (manifest shortcut,
 *  bookmark, or shared link); evaluated once, before first render. */
const initialDrawer: DrawerId | null = drawerFromSearch(window.location.search);

/** Minimal shape of the Launch Queue API (`launch_handler` in the
 *  manifest): when the installed app is re-launched while already open,
 *  the target URL is delivered here instead of reloading the page. */
interface LaunchQueueLike {
  setConsumer: (consumer: (params: { targetURL?: string }) => void) => void;
}

/** Where an edit initiated from a tile should be written back. */
type EditingTarget =
  | { kind: 'top'; index: number }
  | { kind: 'folderApp'; folderName: string; application: ApplicationConfiguration };

function App() {
  const [openFolder, setOpenFolder] = useState<UnifiedFolder | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(initialDrawer === 'calendar');
  const [calculatorOpen, setCalculatorOpen] = useState(initialDrawer === 'calculator');
  const [clocksOpen, setClocksOpen] = useState(
    initialDrawer === 'clocks' || initialDrawer === 'chrono' || initialDrawer === 'timer',
  );
  const [clocksTab, setClocksTab] = useState<ClocksTab>(
    initialDrawer === 'chrono' ? 'stopwatch' : initialDrawer === 'timer' ? 'timer' : 'clocks',
  );
  const [weatherOpen, setWeatherOpen] = useState(initialDrawer === 'weather');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  // Speed-dial entry management: edit mode reveals per-tile delete
  // buttons; creating goes through CreateEntryDialog.
  const [editMode, setEditMode] = useState(false);
  // Same-tab app opening only when running as the installed app on a
  // touch device; otherwise (desktop / browser tab) open a new window.
  const coarsePointer = useMediaQuery('(pointer: coarse)');
  const standaloneQuery = useMediaQuery('(display-mode: standalone)');
  const sameTabNavigation = coarsePointer && standaloneQuery;
  const { canInstall, install } = usePwaInstall();
  const [createKind, setCreateKind] = useState<'app' | 'folder' | null>(null);
  /** When set, creation targets this folder (its empty-folder add tile). */
  const [createFolderName, setCreateFolderName] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    target: EditingTarget;
    initial: CreatedEntry;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    label: string;
    detail: string;
    run: () => void;
  } | null>(null);
  const [entryActionError, setEntryActionError] = useState<string | null>(null);

  // `autoFocus` alone is not enough when search opens over an open folder
  // (or drawer): the field mounts and focuses during the same commit that
  // closes the modal, whose focus restore then steals focus back to the
  // folder tile. Re-focus after that unmount has settled.
  useEffect(() => {
    if (!searchOpen) return;
    let innerFrame = 0;
    const outerFrame = requestAnimationFrame(() => {
      innerFrame = requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    });
    return () => {
      cancelAnimationFrame(outerFrame);
      cancelAnimationFrame(innerFrame);
    };
  }, [searchOpen]);

  const closeSearch = (): void => {
    setSearchOpen(false);
    setSearchTerm('');
  };

  const openFolderWithTransition = (folder: UnifiedFolder): void => {
    withViewTransition(() => setOpenFolder(folder));
  };

  const closeFolderWithTransition = (): void => {
    withViewTransition(() => setOpenFolder(null));
  };

  /**
   * Close every drawer/dialog so at most one is ever open at a time.
   * Plain sets only. (View transitions are used solely for the folder
   * tile↔dialog morph; drawer changes apply directly so drawers always
   * animate on top of folders.)
   */
  const closeAllDrawers = (): void => {
    setSettingsOpen(false);
    setWeatherOpen(false);
    setCalendarOpen(false);
    setCalculatorOpen(false);
    setClocksOpen(false);
    setOpenFolder(null);
  };

  /**
   * Close every overlay — drawers, folder, search and the create /
   * edit / delete dialogs — so nothing remains open underneath the
   * (non-dismissable) new-version dialog when it pops up. Drawers
   * also close their own internal dialogs on close.
   */
  const closeAllOverlays = (): void => {
    closeAllDrawers();
    closeSearch();
    setCreateKind(null);
    setCreateFolderName(null);
    setEditing(null);
    setPendingDelete(null);
  };

  /** Open exactly the URL-requested drawer (or none), closing the rest —
   *  used for launch-queue deliveries and back/forward navigation. */
  const applyDrawer = (drawer: DrawerId | null): void => {
    // No view transition: its snapshot (with named folder tiles) layers
    // above the sliding drawer during the animation.
    closeAllDrawers();
    switch (drawer) {
      case 'weather': setWeatherOpen(true); break;
      case 'calendar': setCalendarOpen(true); break;
      case 'clocks': setClocksTab('clocks'); setClocksOpen(true); break;
      case 'chrono': setClocksTab('stopwatch'); setClocksOpen(true); break;
      case 'timer': setClocksTab('timer'); setClocksOpen(true); break;
      case 'calculator': setCalculatorOpen(true); break;
      case null: break;
    }
  };

  // Keep `?drawer=<id>` in the URL in sync with the open drawer (and
  // remove it when none is open), so the state is linkable/shareable and
  // manifest shortcuts (`/?drawer=calculator`, …) land on the right
  // drawer. `replaceState` — no history spam per keypress/click.
  useEffect(() => {
    const openDrawer: DrawerId | null = weatherOpen
      ? 'weather'
      : calendarOpen
        ? 'calendar'
        : clocksOpen
          ? clocksTab === 'stopwatch'
            ? 'chrono'
            : clocksTab === 'timer'
              ? 'timer'
              : 'clocks'
          : calculatorOpen
            ? 'calculator'
            : null;
    const url = new URL(window.location.href);
    if (openDrawer !== null) url.searchParams.set(DRAWER_PARAM, openDrawer);
    else url.searchParams.delete(DRAWER_PARAM);
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) window.history.replaceState(window.history.state, '', next);
  }, [weatherOpen, calendarOpen, clocksOpen, calculatorOpen, clocksTab]);

  // A manifest shortcut clicked while the installed app is already open
  // arrives via the Launch Queue (our `launch_handler: focus-existing`)
  // rather than a page load; back/forward navigation likewise re-reads
  // the URL.
  useEffect(() => {
    const launchQueue: LaunchQueueLike | undefined = 'launchQueue' in window
      ? (window as Window & { launchQueue?: LaunchQueueLike }).launchQueue
      : undefined;
    launchQueue?.setConsumer((params) => {
      if (params.targetURL === undefined) return;
      applyDrawer(drawerFromSearch(new URL(params.targetURL).search));
    });
    const onPopState = (): void => {
      applyDrawer(drawerFromSearch(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // Setters and closeAllDrawers only use stable state setters; register once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pressing "/" (outside any text field) turns the app bar into a search bar.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      // While the calculator is open, its own keyboard handling owns
      // digits/operators (incl. "/" and "c") — those keys do nothing
      // here. Every other global shortcut closes the calculator and
      // applies (its drawer branch's closeAllDrawers closes the rest).
      if (!isTyping && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const key = event.key.toLowerCase();
        if (calculatorOpen) {
          const calculatorKey =
            /^[0-9]$/.test(key) ||
            key === '.' || key === '+' || key === '-' || key === '*' ||
            key === 'x' || key === '/' || key === '%' || key === '=' ||
            key === 'c' ||
            event.key === 'Enter' || event.key === 'Backspace' || event.key === 'Escape';
          if (calculatorKey) return;
          setCalculatorOpen(false);
        }
        // Drawer/search changes apply directly (no view transition):
        // VT snapshots layer named folder tiles above the sliding
        // drawer mid-animation. VT is reserved for the folder morph.
        if (event.key === '/') {
          event.preventDefault();
          closeAllDrawers();
          setSearchOpen(true);
          // Already open: state doesn't change, so autoFocus/refocus
          // effect won't fire — focus the field explicitly.
          if (searchOpen) searchInputRef.current?.focus();
          return;
        }
        // Toggle the target drawer, closing any other open drawer first
        // (e.g. opening Weather while Settings is open closes Settings).
        if (key === 'w') {
          const wasOpen = weatherOpen;
          closeAllDrawers();
          if (!wasOpen) setWeatherOpen(true);
        } else if (key === 'd') {
          const wasOpen = calendarOpen;
          closeAllDrawers();
          if (!wasOpen) setCalendarOpen(true);
        } else if (key === 'c') {
          const wasOpen = calculatorOpen;
          closeAllDrawers();
          if (!wasOpen) setCalculatorOpen(true);
        } else if (key === 'h') {
          // H toggles the Clocks tab: focused on it -> close the
          // drawer; open on Chrono/Timer (or closed) -> focus Clocks.
          const wasFocused = clocksOpen && clocksTab === 'clocks';
          closeAllDrawers();
          if (!wasFocused) { setClocksTab('clocks'); setClocksOpen(true); }
        } else if (key === 'j') {
          const wasOpen = clocksOpen && clocksTab === 'stopwatch';
          closeAllDrawers();
          if (!wasOpen) { setClocksTab('stopwatch'); setClocksOpen(true); }
        } else if (key === 't') {
          const wasOpen = clocksOpen && clocksTab === 'timer';
          closeAllDrawers();
          if (!wasOpen) { setClocksTab('timer'); setClocksOpen(true); }
        } else if (key === 's') {
          const wasOpen = settingsOpen;
          closeAllDrawers();
          if (!wasOpen) setSettingsOpen(true);
        } else if (key === 'e') {
          // Toggle edit mode (speed dial's third action); Esc also exits it.
          setEditMode((previous) => !previous);
        } else if (key === 'a' && createKind === null && editing === null && pendingDelete === null) {
          // Quick-add via the speed dial's first action. Prevent the
          // default insertion, or the "a" lands in the dialog's
          // autofocused Title field.
          event.preventDefault();
          setCreateKind('app');
        } else if (key === 'f' && createKind === null && editing === null && pendingDelete === null) {
          // Quick-add via the speed dial's second action (folder); same
          // preventDefault reasoning as for "a" above.
          event.preventDefault();
          setCreateKind('folder');
        }
      }
      if (event.key === 'Escape') {
        if (searchOpen) {
          closeSearch();
        } else if (editMode) {
          setEditMode(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, editMode, createKind, editing, pendingDelete, weatherOpen, calendarOpen, calculatorOpen, clocksOpen, clocksTab, settingsOpen]);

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

  // Config entries plus the always-present System folder, treated uniformly.
  const systemEntry: UnifiedFolder = canInstall
    ? { ...SYSTEM_ENTRY, applications: [...SYSTEM_ENTRY.applications, INSTALL_APPLICATION] }
    : SYSTEM_ENTRY;
  const entriesWithSystem: ReadonlyArray<UnifiedEntry> =
    configuration.data !== undefined
      ? [...configuration.data.applications, systemEntry]
      : [];

  const queryClient = useQueryClient();

  /**
   * Replace the whole applications array on the server (the speed dial's
   * create/delete operations), then refresh from the returned config.
   * Resolves to an error message, or null on success.
   */
  const updateApplications = useMutation({
    // `settings.update` takes `z.unknown()` input and validates server-side.
    mutationFn: (applications: ReadonlyArray<unknown>) =>
      trpc.settings.update.mutate({ applications }),
    onSuccess: async (result) => {
      if (!result.ok) return;
      queryClient.setQueryData(['configuration'], result.config);
      await queryClient.invalidateQueries({ queryKey: ['configuration'] });
    },
  });

  const persistApplications = async (
    applications: ReadonlyArray<unknown>,
  ): Promise<string | null> => {
    setEntryActionError(null);
    try {
      const result = await updateApplications.mutateAsync(applications);
      if (!result.ok) {
        const message = Object.values(result.fieldErrors).join('\n') || 'The server rejected the change.';
        setEntryActionError(message);
        return message;
      }
      return null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save the change.';
      setEntryActionError(message);
      return message;
    }
  };

  const createEntry = async (entry: CreatedEntry): Promise<string | null> => {
    const current: ReadonlyArray<EntryConfiguration> = configuration.data?.applications ?? [];
    const created: EntryConfiguration = entry.type === 'app'
      ? entry
      : { type: 'folder', name: entry.name, applications: [] };
    return persistApplications([...current, created]);
  };

  /** Ask for confirmation, then run a destructive entry change. */
  const requestDelete = (label: string, detail: string, run: () => void): void => {
    setPendingDelete({ label, detail, run });
  };

  const confirmDelete = (): void => {
    const pending = pendingDelete;
    setPendingDelete(null);
    if (pending === null) return;
    vibrate();
    void pending.run();
  };

  const deleteTopLevelEntry = (index: number): void => {
    const current = configuration.data?.applications ?? [];
    const entry = current[index];
    if (entry === undefined) return;
    requestDelete(
      entry.name,
      entry.type === 'folder'
        ? `Delete the folder "${entry.name}" and all ${entry.applications.length} app(s) inside it?`
        : `Delete the app "${entry.name}" from the launcher?`,
      () => {
        void persistApplications(current.filter((_, i) => i !== index));
      },
    );
  };

  const deleteFolderApplication = (folder: UnifiedFolder, application: ApplicationConfiguration): void => {
    const current = configuration.data?.applications ?? [];
    const folderIndex = current.findIndex(
      (entry) => entry.type === 'folder' && entry.name === folder.name,
    );
    const folderEntry = folderIndex >= 0 ? current[folderIndex] : undefined;
    if (folderEntry?.type !== 'folder') return;
    const childIndex = folderEntry.applications.findIndex(
      (child) => child.name === application.name && child.url === application.url,
    );
    if (childIndex < 0) return;
    requestDelete(
      application.name,
      `Delete the app "${application.name}" from the folder "${folder.name}"?`,
      () => {
        const next = current.map((entry, i) =>
          i === folderIndex && entry.type === 'folder'
            ? { ...entry, applications: entry.applications.filter((_, j) => j !== childIndex) }
            : entry,
        );
        // The open folder dialog holds a snapshot; close it so the grid
        // re-renders from the refreshed configuration.
        setOpenFolder(null);
        void persistApplications(next);
      },
    );
  };

  const startEditTopLevel = (index: number): void => {
    const entry = (configuration.data?.applications ?? [])[index];
    if (entry === undefined) return;
    const initial: CreatedEntry = entry.type === 'folder'
      ? { type: 'folder', name: entry.name }
      : { type: 'app', name: entry.name, icon: entry.icon, url: entry.url };
    setEditing({ target: { kind: 'top', index }, initial });
  };

  const startEditFolderApplication = (
    folder: UnifiedFolder,
    application: ApplicationConfiguration,
  ): void => {
    setEditing({
      target: { kind: 'folderApp', folderName: folder.name, application },
      initial: { type: 'app', name: application.name, icon: application.icon, url: application.url },
    });
  };

  /** Write an edited entry back where it came from. Editing a folder
   *  keeps its contained apps. */
  /** Create an app inside a specific folder (from its empty-folder tile). */
  const createAppInFolder = async (folderName: string, entry: CreatedEntry): Promise<string | null> => {
    if (entry.type !== 'app') return 'Only apps can be added to a folder.';
    const current = configuration.data?.applications ?? [];
    const folderIndex = current.findIndex((e) => e.type === 'folder' && e.name === folderName);
    if (folderIndex < 0) return 'The folder could not be found.';
    const next = current.map((e, i) =>
      i === folderIndex && e.type === 'folder'
        ? { ...e, applications: [...e.applications, entry] }
        : e,
    );
    setOpenFolder(null);
    return persistApplications(next);
  };

  const updateEntry = async (entry: CreatedEntry): Promise<string | null> => {
    if (editing === null) {
      return createFolderName !== null
        ? createAppInFolder(createFolderName, entry)
        : createEntry(entry);
    }
    const current = configuration.data?.applications ?? [];
    const { target } = editing;
    if (target.kind === 'top') {
      const next = current.map((existing, i) => {
        if (i !== target.index) return existing;
        if (entry.type === 'app') return entry;
        return {
          type: 'folder' as const,
          name: entry.name,
          applications: existing.type === 'folder' ? existing.applications : [],
        };
      });
      return persistApplications(next);
    }
    if (entry.type !== 'app') return 'Only app fields can be edited inside a folder.';
    const folderIndex = current.findIndex(
      (e) => e.type === 'folder' && e.name === target.folderName,
    );
    const folderEntry = folderIndex >= 0 ? current[folderIndex] : undefined;
    if (folderEntry?.type !== 'folder') return 'The folder could not be found.';
    const childIndex = folderEntry.applications.findIndex(
      (child) => child.name === target.application.name && child.url === target.application.url,
    );
    if (childIndex < 0) return 'The app could not be found in the folder.';
    const next = current.map((e, i) =>
      i === folderIndex && e.type === 'folder'
        ? { ...e, applications: e.applications.map((child, j) => (j === childIndex ? entry : child)) }
        : e,
    );
    const error = await persistApplications(next);
    if (error === null) {
      // Keep the folder open: swap its snapshot for the refreshed folder
      // from the config the server returned, so the edit shows in place.
      const fresh = queryClient.getQueryData<{ applications: ReadonlyArray<EntryConfiguration> }>(['configuration']);
      const updated = fresh?.applications.find(
        (e) => e.type === 'folder' && e.name === target.folderName,
      );
      if (updated?.type === 'folder') {
        setOpenFolder({ type: 'folder', name: updated.name, applications: updated.applications });
      }
    }
    return error;
  };

  /** Opening a built-in app always closes every drawer/dialog and the
   *  search first (normalized behavior, from folder dialog or Enter). */
  const runBuiltin = (id: BuiltinAppId): void => {
    // No view transition here either: even for the folder-close handoff
    // its snapshot layers the closing folder tile above the drawer that
    // is opening. Drawers must always animate on top of folders; the
    // folder dialog closes instantly (InstantTransition) underneath.
    closeAllDrawers();
    closeSearch();
    switch (id) {
      case 'settings':
        setSettingsOpen(true);
        break;
      case 'weather':
        setWeatherOpen(true);
        break;
      case 'calendar':
        setCalendarOpen(true);
        break;
      case 'calculator':
        setCalculatorOpen(true);
        break;
      case 'clocks':
        setClocksOpen(true);
        break;
      case 'install':
        void install().then((shown) => {
          if (!shown) {
            setEntryActionError(
              'Use your browser menu to install this app (desktop: Install app; iPhone/iPad: Share, then Add to Home Screen).',
            );
          }
        });
        break;
    }
  };

  const openSearchEngine = (): void => {
    const query = searchTerm.trim();
    if (query === '') return;
    if (searchEngineTemplate === undefined) return;
    const url = searchEngineTemplate.replace('{query}', encodeURIComponent(query));
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  /** Enter in search: always "click" the first match in grid order — a folder
   *  matched by name opens it, a folder matched by a child activates that
   *  child (app URL or built-in), a plain app opens its URL. With no
   *  matches at all, fall back to the configured search engine. */
  const activateFirstMatch = (): void => {
    const actions: Array<() => void> = [];
    for (const entry of filterEntries(entriesWithSystem, searchTerm)) {
      if (entry.type === 'folder') {
        if (matchesTerm(searchTerm, entry.name)) {
          actions.push(() => openFolderWithTransition(entry));
        } else {
          for (const child of entry.applications) {
            actions.push(
              isBuiltinApplication(child)
                ? () => runBuiltin(child.id)
                : () => { if (sameTabNavigation) window.location.assign(child.url); else window.open(child.url, '_blank', 'noopener,noreferrer'); },
            );
          }
        }
      } else {
        actions.push(() => { if (sameTabNavigation) window.location.assign(entry.url); else window.open(entry.url, '_blank', 'noopener,noreferrer'); });
      }
    }
    const first = actions[0];
    if (first === undefined) {
      openSearchEngine();
      return;
    }
    closeSearch();
    vibrate();
    first();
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
          height: '100dvh',
          overflow: 'hidden',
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

  // Home-screen swipes (only when nothing is open): rightwards opens
  // the clocks (left drawer), leftwards the weather (right drawer),
  // upwards the calculator (bottom drawer). Swipe-down intentionally
  // does nothing there — it would fight the browser's pull-to-refresh.
  // Inverse swipes close the matching drawer: leftwards closes clocks,
  // rightwards weather, downwards calculator, upwards calendar.
  const onHomeTouchStart = (event: React.TouchEvent): void => {
    const touch = event.touches[0];
    if (touch !== undefined) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };
  const onHomeTouchEnd = (event: React.TouchEvent): void => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (start === null || touch === undefined) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const horizontal = Math.abs(dx) >= 64 && Math.abs(dx) > Math.abs(dy) * 1.5;
    const vertical = Math.abs(dy) >= 64 && Math.abs(dy) > Math.abs(dx) * 1.5;
    // Inverse swipe closes the currently open drawer. Settings (also a
    // right drawer) closes on a right-to-left swipe, like weather's
    // opening direction — unlike weather it has no swipe-open gesture.
    if (settingsOpen && horizontal && dx < 0) { vibrate(); setSettingsOpen(false); return; }
    if (clocksOpen && horizontal && dx < 0) { vibrate(); setClocksOpen(false); return; }
    if (weatherOpen && horizontal && dx > 0) { vibrate(); setWeatherOpen(false); return; }
    if (calculatorOpen && vertical && dy > 0) { vibrate(); setCalculatorOpen(false); return; }
    if (calendarOpen && vertical && dy < 0) { vibrate(); setCalendarOpen(false); return; }
    const anyOverlayOpen =
      openFolder !== null || weatherOpen || calendarOpen || clocksOpen || calculatorOpen ||
      settingsOpen || searchOpen || createKind !== null || editing !== null ||
      pendingDelete !== null || editMode;
    if (anyOverlayOpen) return;
    if (horizontal) {
      vibrate();
      if (dx > 0) setClocksOpen(true);
      else setWeatherOpen(true);
    } else if (vertical && dy < 0) {
      vibrate();
      setCalculatorOpen(true);
    }
  };

  return (
    <Box
      sx={{ minHeight: '100vh', color: 'text.primary' }}
      onTouchStart={onHomeTouchStart}
      onTouchEnd={onHomeTouchEnd}
      onTouchCancel={() => { touchStartRef.current = null; }}
    >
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
              inputRef={searchInputRef}
              variant="standard"
              placeholder="Search apps…"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  closeSearch();
                } else if (event.key === 'Enter' && configuration.data !== undefined) {
                  event.preventDefault();
                  activateFirstMatch();
                }
              }}
              slotProps={{
                input: {
                  startAdornment: <Search sx={{ mr: 1, color: 'action.active' }} />,
                  endAdornment: (
                    <IconButton size="small" onClick={() => { vibrate(); closeSearch(); }} aria-label="Close search (Esc)">
                      <Close fontSize="small" />
                    </IconButton>
                  ),
                },
              }}
            />
          ) : (
            <>
              {configuration.data?.settings.topbar?.clocks !== false && (
                <Tooltip title="World clocks (H)" placement="bottom" arrow>
                  <ButtonBase
                    onClick={() => { vibrate(); setClocksOpen(true); }}
                    aria-label="Open world clocks (H)"
                    sx={{ borderRadius: 1, px: { xs: 0.25, sm: 1 }, py: 0.5 }}
                  >
                    <CurrentTime />
                  </ButtonBase>
                </Tooltip>
              )}
              <Box sx={{ flexGrow: 1, textAlign: 'center' }}>
                {configuration.data?.settings.topbar?.calendar !== false && (
                  <Tooltip title="Calendar (D)" placement="bottom" arrow>
                    <ButtonBase
                      onClick={() => { vibrate(); setCalendarOpen(true); }}
                      aria-label="Open calendar (D)"
                      sx={{ borderRadius: 1, px: { xs: 0.25, sm: 1 }, py: 0.5 }}
                    >
                      <CurrentDate />
                    </ButtonBase>
                  </Tooltip>
                )}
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
                  hideIndicator={configuration.data?.settings.topbar?.weather === false}
                />
                {configuration.data?.settings.topbar?.online !== false && <OnlineStatus />}
                {configuration.data?.settings.topbar?.battery !== false && <BatteryStatus />}
                <ThemeModeSwitch hidden={configuration.data?.settings.topbar?.theme === false} />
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
                <Skeleton key={index} variant="rounded" animation="wave" sx={(theme) => ({ aspectRatio: '1', borderRadius: `${theme.tileRadius}px` })} />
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
        ) : filterEntries(entriesWithSystem, searchTerm).length === 0 ? (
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
            {filterEntries(entriesWithSystem, searchTerm).map((entry) => {
              // Edit mode: config entries (never the System folder) get a
              // delete button. Locate the entry in the raw configuration
              // (search-filtered folders are clones, hence the fallback).
              const configIndex = ((): number => {
                const apps = configuration.data?.applications ?? [];
                const byRef = apps.indexOf(entry as EntryConfiguration);
                return byRef >= 0
                  ? byRef
                  : apps.findIndex((c) => c.name === entry.name && c.type === entry.type);
              })();
              const deletable = editMode && (entry.type !== 'folder' || entry.builtin !== true);
              const onDelete = deletable && configIndex >= 0
                ? () => deleteTopLevelEntry(configIndex)
                : undefined;
              const onEdit = deletable && configIndex >= 0
                ? () => startEditTopLevel(configIndex)
                : undefined;
              return entry.type === 'folder' ? (
                <FolderTile
                  key={`folder-${entry.name}`}
                  folder={entry}
                  onOpen={openFolderWithTransition}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  viewTransitionName={
                    openFolder?.name === entry.name
                      ? 'none'
                      : folderViewTransitionName(entry.name)
                  }
                  hidden={openFolder?.name === entry.name}
                />
              ) : (
                <ApplicationTile
                  key={`${entry.name}-${entry.url}`}
                  application={entry}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  tabbable={!editMode}
                  sameTab={sameTabNavigation}
                />
              );
            })}
          </Box>
        )}
      </Container>
      </Box>
      <FolderDialog
        folder={openFolder}
        onClose={closeFolderWithTransition}
        onOpenBuiltin={runBuiltin}
        editMode={editMode}
        onDeleteApplication={deleteFolderApplication}
        onEditApplication={startEditFolderApplication}
        sameTab={sameTabNavigation}
        onAddApplication={(folder) => {
          setCreateFolderName(folder.name);
          setCreateKind('app');
        }}
      />
      <SpeedDialMenu
        editMode={editMode}
        onAddApp={() => setCreateKind('app')}
        onAddFolder={() => setCreateKind('folder')}
        onStartEdit={() => setEditMode(true)}
        onStopEdit={() => setEditMode(false)}
      />
      <CreateEntryDialog
        kind={createKind ?? editing?.initial.type ?? null}
        initial={editing?.initial ?? null}
        onClose={() => { setCreateKind(null); setCreateFolderName(null); setEditing(null); }}
        onSubmit={updateEntry}
      />
      <Dialog open={pendingDelete !== null} onClose={() => setPendingDelete(null)}>
        <DialogTitle>Delete {pendingDelete?.label}</DialogTitle>
        <DialogContent>
          <Typography>{pendingDelete?.detail}</Typography>
        </DialogContent>
        <DialogActions>
          <Button startIcon={<Close />} onClick={() => setPendingDelete(null)}>Cancel</Button>
          <Button color="error" variant="contained" startIcon={<Delete />} onClick={confirmDelete}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
      {entryActionError !== null && (
        <Alert
          severity="error"
          onClose={() => setEntryActionError(null)}
          sx={{
            position: 'fixed',
            left: 16,
            bottom: 16,
            zIndex: 1200,
            maxWidth: 360,
            whiteSpace: 'pre-wrap',
          }}
        >
          {entryActionError}
        </Alert>
      )}
      <CalendarDrawer open={calendarOpen} onClose={() => setCalendarOpen(false)} />
      <CalculatorDrawer open={calculatorOpen} onClose={() => setCalculatorOpen(false)} />
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <WorldClocksDrawer
        open={clocksOpen}
        onClose={() => setClocksOpen(false)}
        clocks={configuration.data?.settings.clocks ?? []}
        tab={clocksTab}
        onTabChange={setClocksTab}
        onOpenTimer={() => { closeAllDrawers(); setClocksTab('timer'); setClocksOpen(true); }}
      />
      <PwaUpdateDialog onUpdateAvailable={closeAllOverlays} />
    </Box>
  );
}

export default App;
