import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Alert, Button, Chip, Snackbar, Stack, Typography } from '@mui/material';
import Pause from '@mui/icons-material/Pause';
import PlayArrow from '@mui/icons-material/PlayArrow';
import RestartAlt from '@mui/icons-material/RestartAlt';
import { vibrate } from './vibrate.ts';
import WheelColumn from './WheelPicker.tsx';

/** Short audible beep (WebAudio) signalling the timer has finished. */
const beep = (): void => {
  try {
    const AudioContextCtor = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor === undefined) return;
    const context = new AudioContextCtor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.6);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.6);
  } catch {
    // Audio unavailable (e.g. no user gesture yet) — vibration above still fires.
  }
};

/**
 * Ask for notification permission (called from the Start tap, a user
 * gesture). No-op where the Notification API is unavailable or the
 * permission was already decided.
 */
const ensureNotificationPermission = (): void => {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
  } catch {
    // Notifications unavailable — vibration/beep still fire on finish.
  }
};

/**
 * Fire a Web Notification when the timer finishes while the document
 * is NOT focused (`document.hasFocus()` — covers backgrounded,
 * minimised and unfocused windows, which `document.hidden` misses).
 * Uses the already-registered (generated) service worker — no custom
 * worker or push subscription needed. Falls back to the page-level
 * Notification constructor. When the document IS focused the caller
 * shows an in-app Snackbar instead.
 */
const notifyTimerDone = (focused: boolean): void => {
  if (focused) return;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const title = "Time's up!";
  const options: NotificationOptions = {
    body: 'Your timer has finished.',
    icon: '/pwa-192x192.png',
    tag: 'launcher-timer',
    data: { url: '/?drawer=clocks' },
  };
  try {
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.ready
        .then((registration) => registration.showNotification(title, options))
        .catch(() => { new Notification(title, options); });
    } else {
      new Notification(title, options);
    }
  } catch {
    // Notification delivery failed — vibration/beep still fired.
  }
};

/** Wall-clock finish time, e.g. `17:05` (en) or `17h05` (fr). */
const formatEndTime = (timestamp: number): string => {
  const locale = typeof navigator !== 'undefined' ? navigator.language : undefined;
  return new Date(timestamp).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
  });
};

const PRESETS: ReadonlyArray<{ label: string; minutes: number; seconds: number }> = [
  { label: '1 min', minutes: 1, seconds: 0 },
  { label: '5 min', minutes: 5, seconds: 0 },
  { label: '10 min', minutes: 10, seconds: 0 },
  { label: '15 min', minutes: 15, seconds: 0 },
  { label: '30 min', minutes: 30, seconds: 0 },
  { label: '45 min', minutes: 45, seconds: 0 },
];

/**
 * Countdown timer ("minuteur"): set a duration, then start, pause or
 * reset it. Remaining time derives from an end timestamp, so switching
 * drawer tabs does not skew it; on completion it vibrates and beeps,
 * then either posts a Web Notification (document not focused,
 * permission permitting, via the registered service worker) or shows
 * an in-app Snackbar (document focused).
 */
const TimerPanel = ({ onOpenTimer }: { onOpenTimer?: () => void }) => {
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(5);
  const [seconds, setSeconds] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [paused, setPaused] = useState(false);
  const [snackOpen, setSnackOpen] = useState(false);
  const [projectedEnd, setProjectedEnd] = useState<number | null>(null);
  const finishedRef = useRef(false);
  const startButtonRef = useRef<HTMLButtonElement>(null);
  // Focus tracked live via window blur/focus + visibilitychange
  // (blur fires on desktop when another app/window takes focus even
  // though the document stays visible — the case document.hidden and
  // a one-off hasFocus() sample miss or race). Seeded from hasFocus().
  const focusedRef = useRef(
    typeof document !== 'undefined' ? document.hasFocus() : true,
  );

  useEffect(() => {
    const update = (): void => {
      focusedRef.current = document.hasFocus();
    };
    update();
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  const running = endsAt !== null;

  const durationFromInputs = (): number =>
    hours * 3_600_000 + minutes * 60_000 + seconds * 1000;

  // While running (or paused), the wheels mirror the remaining time
  // and tick down instead of a separate countdown readout.
  const syncWheelsToRemaining = (remaining: number): void => {
    const totalSeconds = Math.ceil(Math.max(0, remaining) / 1000);
    setHours(Math.min(99, Math.floor(totalSeconds / 3600)));
    setMinutes(Math.floor(totalSeconds / 60) % 60);
    setSeconds(totalSeconds % 60);
  };

  useEffect(() => {
    if (!running) return undefined;
    const tick = (): void => {
      const remaining = endsAt - Date.now();
      setRemainingMs(Math.max(0, remaining));
      syncWheelsToRemaining(remaining);
      if (remaining <= 0 && !finishedRef.current) {
        finishedRef.current = true;
        setEndsAt(null);
        setFinished(true);
        setPaused(false);
        vibrate([200, 100, 200, 100, 200]);
        beep();
        // Focused document (per the blur/focus listeners above) ->
        // in-app Snackbar; unfocused (background, minimised, or
        // covered by another app on desktop) -> Web Notification.
        if (focusedRef.current) {
          setSnackOpen(true);
        } else {
          notifyTimerDone(focusedRef.current);
        }
      }
    };
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [running, endsAt]);

  const start = (): void => {
    vibrate();
    ensureNotificationPermission();
    const fresh = !finished && remainingMs === 0;
    const total = fresh ? durationFromInputs() : remainingMs;
    // Zero duration: Start is disabled in that state, so this is a
    // silent no-op rather than an error surfaced to the user.
    if (total <= 0) return;
    setFinished(false);
        setSnackOpen(false);
    setPaused(false);
    finishedRef.current = false;
    const end = Date.now() + total;
    setEndsAt(end);
    setProjectedEnd(end);
    setRemainingMs(total);
  };

  const pause = (): void => {
    vibrate();
    if (endsAt !== null) {
      const remaining = Math.max(0, endsAt - Date.now());
      setRemainingMs(remaining);
      syncWheelsToRemaining(remaining);
      setProjectedEnd(Date.now() + remaining);
      setPaused(true);
    }
    setEndsAt(null);
  };

  const reset = (): void => {
    vibrate();
    setEndsAt(null);
    setFinished(false);
        setSnackOpen(false);
        setPaused(false);
    finishedRef.current = false;
    setRemainingMs(0);
    setProjectedEnd(null);
  };

  const applyPreset = (presetMinutes: number, presetSeconds: number): void => {
    vibrate();
    setHours(0);
    setMinutes(presetMinutes);
    setSeconds(presetSeconds);
    setEndsAt(null);
    setFinished(false);
        setSnackOpen(false);
        setPaused(false);
    finishedRef.current = false;
    const total = presetMinutes * 60_000 + presetSeconds * 1000;
    setRemainingMs(total);
    setProjectedEnd(null);
  };

  // Enter/Space on a wheel: start (or resume), then move focus to
  // the Start/Pause button so Space can pause it right away.
  const activateFromWheel = (): void => {
    start();
    startButtonRef.current?.focus({ preventScroll: true });
  };

  const shownMs = running || remainingMs > 0 ? remainingMs : durationFromInputs();

  return (
    <Stack spacing={2} sx={{ height: '100%' }}>
      {/* Scrolling wheel picker: mouse wheel on desktop, touch drag on
          mobile (native scroll-snap per column); centred item is the
          value, faded edges hint at more above/below. */}
      <Stack direction="row" spacing={1}>
        <WheelColumn label="Hours" value={hours} max={99} disabled={running} onChange={(value) => { setHours(value); setRemainingMs(0); setFinished(false);
        setSnackOpen(false);
        setPaused(false); setProjectedEnd(null); finishedRef.current = false; }} onActivate={activateFromWheel} />
        <WheelColumn label="Minutes" value={minutes} max={59} disabled={running} onChange={(value) => { setMinutes(value); setRemainingMs(0); setFinished(false);
        setSnackOpen(false);
        setPaused(false); setProjectedEnd(null); finishedRef.current = false; }} onActivate={activateFromWheel} />
        <WheelColumn label="Seconds" value={seconds} max={59} disabled={running} onChange={(value) => { setSeconds(value); setRemainingMs(0); setFinished(false);
        setSnackOpen(false);
        setPaused(false); setProjectedEnd(null); finishedRef.current = false; }} onActivate={activateFromWheel} />
      </Stack>
      <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5, justifyContent: 'center' }}>
        {PRESETS.map((preset) => (
          <Chip
            key={preset.label}
            label={preset.label}
            size="small"
            clickable
            disabled={running}
            onClick={() => { applyPreset(preset.minutes, preset.seconds); }}
          />
        ))}
      </Stack>
      {(running || remainingMs > 0) && projectedEnd !== null && (
        <Typography variant="caption" color="text.secondary" align="center">
          At {formatEndTime(projectedEnd)}
        </Typography>
      )}
      <Stack direction="row" spacing={1}>
        <Button
          ref={startButtonRef}
          variant="contained"
          startIcon={running ? <Pause /> : <PlayArrow />}
          onClick={() => { if (running) { pause(); } else { start(); } }}
          disabled={!running && shownMs <= 0}
          sx={{ flexGrow: 1 }}
        >
          {running ? 'Pause' : paused ? 'Resume' : 'Start'}
        </Button>
        <Button
          variant="outlined"
          startIcon={<RestartAlt />}
          onClick={reset}
          disabled={remainingMs === 0 && !finished && !running}
        >
          Reset
        </Button>
      </Stack>
      {/* Focused document at finish time: in-app Snackbar instead of
          a Web Notification (which is reserved for unfocused).
          Portalled to <body> so it stays visible even though the
          (keepMounted, closed) drawer hides its subtree. */}
      {createPortal(
        <Snackbar
          open={snackOpen}
        autoHideDuration={6000}
        onClose={() => setSnackOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
          {/* No close action; clicking the notification opens the
              Timer tab. Neutral theme surface instead of filled
              `info`: the shadcn palette only defines info.main, so
              filled/standard alerts get a light-blue background with
              black text — incoherent in both modes. */}
          <Alert
            severity="info"
            variant="outlined"
            onClick={() => { vibrate(); setSnackOpen(false); onOpenTimer?.(); }}
            sx={{
              cursor: 'pointer',
              whiteSpace: 'pre-wrap',
              bgcolor: 'background.paper',
              color: 'text.primary',
              borderColor: 'divider',
              '& .MuiAlert-icon': { color: 'info.main' },
            }}
          >
            Time&apos;s up!
          </Alert>
        </Snackbar>,
        document.body,
      )}
    </Stack>
  );
};

export default TimerPanel;
