import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import Delete from '@mui/icons-material/Delete';
import HourglassBottom from '@mui/icons-material/HourglassBottom';
import Schedule from '@mui/icons-material/Schedule';
import TimerIcon from '@mui/icons-material/Timer';
import { trpc } from './trpc.ts';
import StopwatchPanel from './StopwatchPanel.tsx';
import TimerPanel from './TimerPanel.tsx';
import { vibrate } from './vibrate.ts';

export interface WorldClock {
  name: string;
  timeZone: string;
}

/** Tabs of the clocks drawer, mirrored in the URL (`?drawer=…`). */
export type ClocksTab = 'clocks' | 'stopwatch' | 'timer';

const WorldClockRow = ({
  entry,
  now,
  onRemove,
}: {
  entry: WorldClock;
  now: Date;
  onRemove: () => void;
}) => {
  const locale = typeof navigator !== 'undefined' ? navigator.language : undefined;
  const time = now.toLocaleTimeString(locale, {
    timeZone: entry.timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const date = now.toLocaleDateString(locale, {
    timeZone: entry.timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', py: 1 }}>
      <Stack sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography variant="subtitle1" noWrap>{entry.name}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap>
          {date} · {entry.timeZone}
        </Typography>
      </Stack>
      <Typography
        variant="h6"
        sx={{ fontFamily: '"JetBrains Mono", monospace', fontVariantNumeric: 'tabular-nums' }}
      >
        {time}
      </Typography>
      <Tooltip title={`Delete clock ${entry.name}`} placement="top" arrow>
        <IconButton
          size="small"
          color="error"
          aria-label={`Delete clock ${entry.name}`}
          onClick={() => { vibrate(); onRemove(); }}
        >
          <Delete fontSize="small" />
        </IconButton>
      </Tooltip>
    </Stack>
  );
};

/** Seconds since midnight in `timeZone` at `now` — the sortable
 *  "effective time" of a clock. Invalid zones sort as midnight. */
const effectiveSeconds = (now: Date, timeZone: string): number => {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return get('hour') * 3600 + get('minute') * 60 + get('second');
  } catch {
    return 0;
  }
};

/** True when `timeZone` is a valid IANA name (mirrors the server check). */
const isValidTimeZone = (timeZone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
};

/**
 * Left drawer listing world clocks, opened by clicking the hours.
 * Clocks are managed here: the Add button appends a clock and each row's
 * delete icon removes one (with confirmation), both via dedicated
 * server routes (`settings.addClock` / `settings.removeClock`) that
 * persist to `settings.clocks` in config.json.
 *
 * The drawer is `keepMounted`: its subtree (active tab, stopwatch and
 * timer state, wheel positions) stays mounted while closed, so a
 * running stopwatch/timer survives closing and reopening the drawer.
 * Unlike the other drawers it therefore does not remount on open.
 */
const WorldClocksDrawer = ({
  open,
  onClose,
  clocks,
  tab: controlledTab,
  onTabChange,
  onOpenTimer,
}: {
  open: boolean;
  onClose: () => void;
  clocks: ReadonlyArray<WorldClock>;
  /** Controlled active tab (URL state lives in App); falls back to
   *  internal state when uncontrolled. */
  tab?: ClocksTab;
  onTabChange?: (tab: ClocksTab) => void;
  /** Open this drawer on the Timer tab (timer-done Snackbar click). */
  onOpenTimer?: () => void;
}) => {
  const queryClient = useQueryClient();
  const [internalTab, setInternalTab] = useState<ClocksTab>('clocks');
  const tab = controlledTab ?? internalTab;
  const setTab = (next: ClocksTab): void => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [now, setNow] = useState(() => new Date());
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [timeZone, setTimeZone] = useState('Europe/Paris');
  const [addError, setAddError] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<number | null>(null);

  // Closing this drawer also closes its add/remove dialogs (they are
  // siblings of the Drawer, so MUI would otherwise leave them open
  // floating above whatever opened next — e.g. the update dialog).
  useEffect(() => {
    if (!open) {
      setAddOpen(false);
      setPendingRemove(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    // Drawer stays mounted (keepMounted), so refresh the clock
    // immediately on reopen instead of showing the close-time value.
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  const applyResult = async (
    result: { ok: true; config: Awaited<ReturnType<typeof trpc.configuration.query>> } | { ok: false; detail: string },
    onOk: () => void,
    onError: (detail: string) => void,
  ): Promise<void> => {
    if (!result.ok) {
      onError(result.detail);
      return;
    }
    queryClient.setQueryData(['configuration'], result.config);
    await queryClient.invalidateQueries({ queryKey: ['configuration'] });
    onOk();
  };

  const addClock = useMutation({
    mutationFn: (clock: WorldClock) => trpc.settings.addClock.mutate(clock),
  });
  const removeClock = useMutation({
    mutationFn: (index: number) => trpc.settings.removeClock.mutate({ index }),
  });

  const openAdd = (): void => {
    setName('');
    setTimeZone('Europe/Paris');
    setAddError(null);
    setAddOpen(true);
  };

  const submitAdd = (): void => {
    const trimmedName = name.trim();
    const trimmedZone = timeZone.trim();
    if (trimmedName === '') {
      setAddError('A name is required.');
      return;
    }
    if (!isValidTimeZone(trimmedZone)) {
      setAddError(`"${trimmedZone}" is not a valid IANA timezone (e.g. Europe/Paris, America/New_York, Asia/Tokyo).`);
      return;
    }
    void addClock.mutateAsync({ name: trimmedName, timeZone: trimmedZone }).then(
      (result) => applyResult(result, () => setAddOpen(false), setAddError),
      (error: unknown) => setAddError(error instanceof Error ? error.message : 'Could not add the clock.'),
    );
  };

  // Display order: by effective (local) time, then name, then timezone.
  // The original config index travels along for removal.
  const sortedClocks = clocks
    .map((entry, index) => ({ entry, index, effective: effectiveSeconds(now, entry.timeZone) }))
    .sort((a, b) =>
      a.effective - b.effective ||
      a.entry.name.localeCompare(b.entry.name) ||
      a.entry.timeZone.localeCompare(b.entry.timeZone),
    );

  const confirmRemove = (): void => {
    const index = pendingRemove;
    setPendingRemove(null);
    if (index === null) return;
    void removeClock.mutateAsync(index).then(
      (result) => applyResult(result, () => undefined, (detail) => setRemoveError(detail)),
      (error: unknown) => setRemoveError(error instanceof Error ? error.message : 'Could not remove the clock.'),
    );
  };

  return (
    <>
      <Drawer
        anchor="left"
        open={open}
        onClose={onClose}
        keepMounted
        slotProps={{
          backdrop: {
            sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' },
          },
          paper: { sx: { width: { xs: '85vw', sm: 340 }, bgcolor: 'background.paper' } },
        }}
        aria-label="World clocks"
      >
        <Stack sx={{ p: 2, height: '100%' }} spacing={2}>
          {/* App-bar-style tab bar: pinned above the scrolling content so
              the active tab (Clocks / Chrono / Timer) stays visible while
              a panel scrolls. Hidden panels stay mounted (display:none)
              so a running stopwatch/timer keeps going. */}
          <Box sx={{ position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper' }}>
            <Tabs
              value={tab}
              onChange={(_, value: ClocksTab) => { vibrate(); setTab(value); }}
              variant="fullWidth"
              aria-label="Clocks, stopwatch and timer"
              // No indicator slide: on mount MUI places the indicator
              // at the first tab, then animates it to the selected one
              // — reloading with ?drawer=timer flickered Clocks->Timer.
              sx={{ '& .MuiTabs-indicator': { transition: 'none' } }}
            >
              <Tab value="clocks" label="Clocks" icon={<Schedule fontSize="small" />} iconPosition="start" />
              <Tab value="stopwatch" label="Chrono" icon={<TimerIcon fontSize="small" />} iconPosition="start" />
              <Tab value="timer" label="Timer" icon={<HourglassBottom fontSize="small" />} iconPosition="start" />
            </Tabs>
            <Divider />
          </Box>
          {/* Add-clock errors surface only inside the add dialog;
              removal failures get their own drawer-level alert. */}
          {tab === 'clocks' && removeError !== null && (
            <Alert severity="error" onClose={() => setRemoveError(null)} sx={{ whiteSpace: 'pre-wrap' }}>
              {removeError}
            </Alert>
          )}
          <Box hidden={tab !== 'clocks'} sx={{ display: tab === 'clocks' ? 'flex' : 'none', flexDirection: 'column', flexGrow: 1, minHeight: 0 }}>
          <Stack divider={<Divider />} sx={{ flexGrow: 1, overflowY: 'auto' }}>
            {sortedClocks.map(({ entry, index }) => (
              <WorldClockRow
                key={`${entry.name}-${entry.timeZone}-${index}`}
                entry={entry}
                now={now}
                onRemove={() => setPendingRemove(index)}
              />
            ))}
            {clocks.length === 0 && (
              <Typography color="text.secondary" sx={{ py: 2 }}>
                No clocks configured. Add some under{' '}
                <code>settings.clocks</code> in <code>apps/server/config.json</code>, or use the button below.
              </Typography>
            )}
          </Stack>
          <Button
            variant="outlined"
            startIcon={<Add />}
            onClick={() => { vibrate(); openAdd(); }}
            sx={{ alignSelf: 'stretch' }}
          >
            Add clock
          </Button>
          </Box>
          <Box hidden={tab !== 'stopwatch'} sx={{ display: tab === 'stopwatch' ? 'flex' : 'none', flexDirection: 'column', flexGrow: 1, minHeight: 0 }}>
            <StopwatchPanel />
          </Box>
          <Box hidden={tab !== 'timer'} sx={{ display: tab === 'timer' ? 'flex' : 'none', flexDirection: 'column', flexGrow: 1, minHeight: 0 }}>
            <TimerPanel onOpenTimer={onOpenTimer} />
          </Box>
        </Stack>
      </Drawer>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Schedule /> Add clock
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {addError !== null && (
              <Alert severity="error" sx={{ whiteSpace: 'pre-wrap' }}>{addError}</Alert>
            )}
            <TextField
              label="Name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
              fullWidth
              size="small"
              required
              onKeyDown={(event) => { if (event.key === 'Enter') submitAdd(); }}
            />
            <TextField
              label="Timezone (IANA)"
              value={timeZone}
              onChange={(event) => setTimeZone(event.target.value)}
              fullWidth
              size="small"
              required
              helperText="e.g. Europe/Paris, America/New_York, Asia/Shanghai, Africa/Tunis"
              onKeyDown={(event) => { if (event.key === 'Enter') submitAdd(); }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button startIcon={<Close />} onClick={() => { vibrate(); setAddOpen(false); }} disabled={addClock.isPending}>
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => { vibrate(); submitAdd(); }}
            disabled={addClock.isPending}
          >
            {addClock.isPending ? 'Adding…' : 'Add clock'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={pendingRemove !== null} onClose={() => setPendingRemove(null)}>
        <DialogTitle>
          Delete clock {pendingRemove !== null ? clocks[pendingRemove]?.name : ''}
        </DialogTitle>
        <DialogContent>
          <Typography>
            Remove the clock {pendingRemove !== null ? `"${clocks[pendingRemove]?.name}"` : ''} from the world clocks?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button startIcon={<Close />} onClick={() => setPendingRemove(null)}>Cancel</Button>
          <Button color="error" variant="contained" startIcon={<Delete />} onClick={confirmRemove}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default WorldClocksDrawer;
