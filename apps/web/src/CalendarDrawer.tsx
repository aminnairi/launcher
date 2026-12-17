import { useEffect, useState } from 'react';
import { Button, Drawer, IconButton, Stack, Typography } from '@mui/material';
import { DateCalendar, LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import Close from '@mui/icons-material/Close';
import TodayIcon from '@mui/icons-material/Today';
import dayjs from 'dayjs';
import { vibrate } from './vibrate.ts';
import { useRemountOnOpen } from './useRemountOnOpen.ts';

/** Lazily-loadable dayjs locale modules (one chunk per language). */
const dayjsLocaleLoaders = import.meta.glob(
  '../../../node_modules/dayjs/locale/*.js',
) as Record<string, () => Promise<unknown>>;

/** Browser language split into its base language (e.g. "fr" from "fr-FR"), defaulting to "en". */
const navigatorLanguage = (): string => {
  if (typeof navigator === 'undefined' || navigator.language === '') return 'en';
  return navigator.language.split('-')[0] ?? 'en';
};

/**
 * Top drawer with a month-navigable calendar, opened by clicking the date.
 * The calendar is localized with the navigator's language: the matching
 * dayjs locale is loaded on demand and passed to LocalizationProvider, so
 * month/weekday names and headers are auto-translated (e.g. French).
 */
const CalendarDrawer = ({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) => {
  const mountKey = useRemountOnOpen(open);
  const [locale, setLocale] = useState('en');
  const [value, setValue] = useState(dayjs());

  useEffect(() => {
    const language = navigatorLanguage();
    let cancelled = false;

    // Load only the needed dayjs locale chunk (no-op/fails silently for "en").
    const loadLocale = dayjsLocaleLoaders[`../../../node_modules/dayjs/locale/${language}.js`];
    void (loadLocale !== undefined ? loadLocale() : Promise.reject(new Error('no locale')))
      .then(() => {
        if (cancelled) return;
        dayjs.locale(language);
        setLocale(language);
      })
      .catch(() => {
        // No dayjs locale for this language: keep the default ("en").
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Drawer
      anchor="top"
      open={open}
      onClose={onClose}
      slotProps={{
        backdrop: {
          sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' },
        },
        paper: { sx: { bgcolor: 'background.paper' } },
      }}
      aria-label="Calendar"
    >
      <Stack key={mountKey} sx={{ alignItems: 'center', py: 2, px: 1 }} spacing={1}>
        <Stack
          direction="row"
          sx={{ width: '100%', maxWidth: 360, alignItems: 'center', px: 1 }}
        >
          <Typography variant="h6" component="h2" sx={{ flexGrow: 1, fontFamily: '"JetBrains Mono", monospace' }}>
            Calendar
          </Typography>
          <IconButton
            onClick={() => { vibrate(); onClose(); }}
            aria-label="Close calendar"
          >
            <Close />
          </IconButton>
        </Stack>
        <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale={locale}>
          <DateCalendar
            value={value}
            onChange={(newValue) => { if (newValue !== null) setValue(newValue); }}
            views={['year', 'month', 'day']}
            showDaysOutsideCurrentMonth
            sx={{ width: '100%', maxWidth: 360 }}
          />
        </LocalizationProvider>
        <Button
          size="small"
          startIcon={<TodayIcon />}
          onClick={() => { vibrate(); setValue(dayjs()); }}
          sx={{ mt: 0.5 }}
        >
          Today
        </Button>
      </Stack>
    </Drawer>
  );
};

export default CalendarDrawer;
