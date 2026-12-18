import { useEffect, useState } from 'react';
import { Button, Divider, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import Flag from '@mui/icons-material/Flag';
import Pause from '@mui/icons-material/Pause';
import PlayArrow from '@mui/icons-material/PlayArrow';
import RestartAlt from '@mui/icons-material/RestartAlt';
import { vibrate } from './vibrate.ts';

const pad = (value: number, length = 2): string => String(value).padStart(length, '0');

/** `MM:SS.cs`, or `H:MM:SS.cs` once an hour has elapsed. */
export const formatStopwatch = (ms: number): string => {
  const totalCs = Math.floor(ms / 10);
  const cs = totalCs % 100;
  const totalSeconds = Math.floor(totalCs / 100);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  const clock = `${pad(minutes)}:${pad(seconds)}.${pad(cs)}`;
  return hours > 0 ? `${hours}:${clock}` : clock;
};

/**
 * Stopwatch counting up from 0, with start/pause, lap and reset.
 * Elapsed time is derived from timestamps, so it stays accurate
 * while the drawer switches to another tab.
 */
const StopwatchPanel = () => {
  const [accumulatedMs, setAccumulatedMs] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [laps, setLaps] = useState<ReadonlyArray<number>>([]);

  const running = startedAt !== null;
  const elapsedMs = accumulatedMs + (running ? now - startedAt : 0);

  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 10);
    return () => window.clearInterval(timer);
  }, [running]);

  const toggle = (): void => {
    vibrate();
    if (running) {
      setAccumulatedMs((value) => value + (Date.now() - startedAt));
      setStartedAt(null);
    } else {
      setNow(Date.now());
      setStartedAt(Date.now());
    }
  };

  const lap = (): void => {
    vibrate();
    setLaps((value) => [elapsedMs, ...value]);
  };

  const reset = (): void => {
    vibrate();
    setAccumulatedMs(0);
    setStartedAt(null);
    setLaps([]);
  };

  return (
    <Stack spacing={2} sx={{ height: '100%' }}>
      <Typography
        variant="h3"
        align="center"
        sx={{
          fontFamily: '"JetBrains Mono", monospace',
          fontVariantNumeric: 'tabular-nums',
          py: 2,
        }}
      >
        {formatStopwatch(elapsedMs)}
      </Typography>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'center' }}>
        <Button
          variant="contained"
          startIcon={running ? <Pause /> : <PlayArrow />}
          onClick={toggle}
          sx={{ flexGrow: 1 }}
        >
          {running ? 'Pause' : elapsedMs > 0 ? 'Resume' : 'Start'}
        </Button>
        <Tooltip title="Lap" placement="top" arrow>
          <span>
            <IconButton
              color="secondary"
              aria-label="Lap"
              onClick={lap}
              disabled={!running}
              sx={{ border: 1, borderColor: 'divider' }}
            >
              <Flag />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Reset" placement="top" arrow>
          <span>
            <IconButton
              color="secondary"
              aria-label="Reset stopwatch"
              onClick={reset}
              disabled={elapsedMs === 0 && laps.length === 0}
              sx={{ border: 1, borderColor: 'divider' }}
            >
              <RestartAlt />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>
      <Stack divider={<Divider />} sx={{ flexGrow: 1, overflowY: 'auto' }}>
        {laps.map((lapMs, index) => (
          <Stack
            key={`${lapMs}-${index}`}
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', py: 1 }}
          >
            <Typography variant="subtitle2" color="text.secondary" sx={{ flexGrow: 1 }}>
              Lap {laps.length - index}
            </Typography>
            <Typography
              sx={{ fontFamily: '"JetBrains Mono", monospace', fontVariantNumeric: 'tabular-nums' }}
            >
              {formatStopwatch(lapMs)}
            </Typography>
          </Stack>
        ))}
        {laps.length === 0 && (
          <Typography color="text.secondary" align="center" sx={{ py: 2 }}>
            Press start, then the flag to record lap times.
          </Typography>
        )}
      </Stack>
    </Stack>
  );
};

export default StopwatchPanel;
