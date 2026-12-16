import { useEffect, useState } from 'react';
import { Typography, useMediaQuery, useTheme } from '@mui/material';

const useNow = (): Date => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return now;
};

/** The browser's locale, used to localize the displayed time and date. */
const navigatorLocale = (): string | undefined =>
  typeof navigator !== 'undefined' && navigator.language !== ''
    ? navigator.language
    : undefined;

const formatTime = (date: Date): string =>
  date.toLocaleTimeString(navigatorLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  });

const formatDate = (date: Date, shortest = false): string =>
  date.toLocaleDateString(
    navigatorLocale(),
    shortest
      ? // Small form factors (xs/sm): shortest form, MM/YY only (e.g. "12/26").
        { month: '2-digit', year: '2-digit' }
      : { weekday: 'short', month: 'short', day: 'numeric' },
  );

/** Current time (HH:MM), localized with the navigator's locale, at the very left of the app bar. */
export const CurrentTime = () => {
  const now = useNow();
  const time = formatTime(now);
  return (
    <Typography
      variant="body1"
      component="span"
      sx={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
      aria-label={`Current time ${time}`}
    >
      {time}
    </Typography>
  );
};

/** Current date, localized with the navigator's locale, in the middle of the app bar.
 *  Uses the shortest month/year form on xs/sm screens. */
export const CurrentDate = () => {
  const now = useNow();
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down('md'));
  const date = formatDate(now, isSmallScreen);
  return (
    <Typography
      variant="body2"
      component="span"
      color="text.secondary"
      sx={{ fontWeight: 500 }}
      aria-label={`Today is ${date}`}
    >
      {date}
    </Typography>
  );
};
