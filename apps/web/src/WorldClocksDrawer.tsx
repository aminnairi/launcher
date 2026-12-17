import { useEffect, useState } from 'react';
import { Divider, Drawer, IconButton, Stack, Typography } from '@mui/material';
import Close from '@mui/icons-material/Close';
import { vibrate } from './vibrate.ts';
import { useRemountOnOpen } from './useRemountOnOpen.ts';

export interface WorldClock {
  name: string;
  timeZone: string;
}

const WorldClockRow = ({ entry, now }: { entry: WorldClock; now: Date }) => {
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
    </Stack>
  );
};

/**
 * Left drawer listing world clocks, opened by clicking the hours.
 * Clocks come exclusively from the server settings (`settings.clocks`
 * in config.json) — they cannot be added or removed from the UI.
 */
const WorldClocksDrawer = ({
  open,
  onClose,
  clocks,
}: {
  open: boolean;
  onClose: () => void;
  clocks: ReadonlyArray<WorldClock>;
}) => {
  const mountKey = useRemountOnOpen(open);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!open) return undefined;
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  return (
    <Drawer
      anchor="left"
      open={open}
      onClose={onClose}
      slotProps={{
        backdrop: {
          sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' },
        },
        paper: { sx: { width: { xs: '85vw', sm: 340 }, bgcolor: 'background.paper' } },
      }}
      aria-label="World clocks"
    >
      <Stack key={mountKey} sx={{ p: 2, height: '100%' }} spacing={2}>
        <Stack direction="row" sx={{ alignItems: 'center' }}>
          <Typography variant="h6" component="h2" sx={{ flexGrow: 1, fontFamily: '"JetBrains Mono", monospace' }}>
            World clocks
          </Typography>
          <IconButton onClick={() => { vibrate(); onClose(); }} aria-label="Close world clocks">
            <Close />
          </IconButton>
        </Stack>

        <Stack divider={<Divider />} sx={{ flexGrow: 1, overflowY: 'auto' }}>
          {clocks.map((entry, index) => (
            <WorldClockRow
              key={`${entry.name}-${entry.timeZone}-${index}`}
              entry={entry}
              now={now}
            />
          ))}
          {clocks.length === 0 && (
            <Typography color="text.secondary" sx={{ py: 2 }}>
              No clocks configured. Add some under{' '}
              <code>settings.clocks</code> in <code>apps/server/config.json</code>.
            </Typography>
          )}
        </Stack>
      </Stack>
    </Drawer>
  );
};

export default WorldClocksDrawer;
