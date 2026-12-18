import { createElement, useEffect, useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Air from '@mui/icons-material/Air';
import Close from '@mui/icons-material/Close';
import Delete from '@mui/icons-material/Delete';
import LocationOn from '@mui/icons-material/LocationOn';
import ExpandMore from '@mui/icons-material/ExpandMore';
import Grain from '@mui/icons-material/Grain';
import Opacity from '@mui/icons-material/Opacity';
import Thermostat from '@mui/icons-material/Thermostat';
import WaterDrop from '@mui/icons-material/WaterDrop';
import {
  compassPoint,
  fetchWeather,
  weatherInfo,
  type WeatherData,
} from './weather.ts';
import { trpc } from './trpc.ts';
import { vibrate } from './vibrate.ts';
import { useRemountOnOpen } from './useRemountOnOpen.ts';

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

export interface WeatherLocation {
  latitude: number;
  longitude: number;
  label?: string | undefined;
}

const round = (value: number): number => Math.round(value);
const locale = (): string | undefined =>
  typeof navigator !== 'undefined' ? navigator.language : undefined;

const useWeatherData = (location: WeatherLocation): { data: WeatherData | undefined; failed: boolean } => {
  const [data, setData] = useState<WeatherData | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const load = async (): Promise<void> => {
      try {
        const fetched = await fetchWeather(location.latitude, location.longitude, controller.signal);
        if (cancelled) return;
        setData(fetched);
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), REFRESH_INTERVAL_MS);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [location.latitude, location.longitude]);

  return { data, failed };
};

const DetailRow = ({
  icon,
  label,
  value,
}: {
  icon: ReturnType<typeof createElement>;
  label: string;
  value: string;
}) => (
  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 0.75 }}>
    <Stack
      sx={{
        alignItems: 'center',
        justifyContent: 'center',
        width: 36,
        height: 36,
        borderRadius: 2,
        bgcolor: 'action.hover',
        color: 'primary.main',
      }}
    >
      {icon}
    </Stack>
    <Stack sx={{ flexGrow: 1, minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body1" sx={{ fontWeight: 600 }}>{value}</Typography>
    </Stack>
  </Stack>
);

/** Current conditions + details + rain forecast + 7-day forecast for one location. */
const WeatherDetails = ({ data }: { data: WeatherData }) => {
  const { current } = data;
  const info = weatherInfo(current.code, current.isDay);

  return (
    <Stack spacing={2}>
      <Stack spacing={1} sx={{ alignItems: 'center', textAlign: 'center', py: 1 }}>
        {createElement(info.Icon, { sx: { fontSize: 56 }, color: 'primary' })}
        <Typography variant="h3" sx={{ fontFamily: '"JetBrains Mono", monospace' }}>
          {round(current.temperature)}°
        </Typography>
        <Typography variant="subtitle1">{info.label}</Typography>
        <Typography variant="body2" color="text.secondary">
          {new Date(current.time).toLocaleString(locale(), {
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Typography>
      </Stack>

      <Divider />
      <Stack divider={<Divider />}>
        <DetailRow icon={<Thermostat fontSize="small" />} label="Feels like" value={`${round(current.feelsLike)}°`} />
        <DetailRow icon={<Opacity fontSize="small" />} label="Humidity" value={`${round(current.humidity)}%`} />
        <DetailRow
          icon={<Air fontSize="small" />}
          label="Wind"
          value={`${round(current.windSpeed)} km/h ${compassPoint(current.windDirection)}`}
        />
        <DetailRow
          icon={<WaterDrop fontSize="small" />}
          label="Precipitation"
          value={`${current.precipitation.toFixed(1)} mm`}
        />
      </Stack>

      <Divider />
      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
        Rain forecast — next hours
      </Typography>
      <Stack divider={<Divider />}>
        {data.hourlyPrecipitation.map((hour) => (
          <Stack key={hour.time} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 0.5 }}>
            <Typography variant="body2" sx={{ width: 52, fontWeight: 600 }}>
              {new Date(hour.time).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}
            </Typography>
            <WaterDrop
              fontSize="small"
              color={hour.amount > 0 || (hour.probability ?? 0) >= 30 ? 'info' : 'disabled'}
            />
            <Typography variant="body2" sx={{ flexGrow: 1 }}>
              {hour.probability !== null ? `${round(hour.probability)}%` : '—'}
              {hour.amount > 0 ? ` · ${hour.amount.toFixed(1)} mm` : ''}
            </Typography>
          </Stack>
        ))}
      </Stack>

      <Divider />
      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
        7-day forecast
      </Typography>
      <Stack divider={<Divider />}>
        {data.daily.map((day) => {
          const dayInfo = weatherInfo(day.code, true);
          return (
            <Stack key={day.date} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 0.75 }}>
              <Typography variant="body2" sx={{ width: 44, fontWeight: 600 }}>
                {new Date(`${day.date}T12:00:00`).toLocaleDateString(locale(), { weekday: 'short' })}
              </Typography>
              {createElement(dayInfo.Icon, { fontSize: 'small' })}
              <Typography variant="body2" sx={{ flexGrow: 1, minWidth: 0 }} noWrap>
                {dayInfo.label}
              </Typography>
              {day.precipProbabilityMax !== null && (
                <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', color: 'info.main' }}>
                  <Grain fontSize="small" />
                  <Typography variant="caption">{round(day.precipProbabilityMax)}%</Typography>
                </Stack>
              )}
              <Typography variant="body2" color="text.secondary">{round(day.tempMin)}°</Typography>
              <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>{round(day.tempMax)}°</Typography>
            </Stack>
          );
        })}
      </Stack>
    </Stack>
  );
};

/** One collapsible city section in the weather drawer. */
const WeatherLocationSection = ({
  location,
  expanded,
  onToggle,
  onRemove,
}: {
  location: WeatherLocation;
  expanded: boolean;
  onToggle: (expanded: boolean) => void;
  /** When set (configured locations), a Remove button is shown below
   *  the details. The browser-geolocation entry has none. */
  onRemove?: () => void;
}) => {
  const { data, failed } = useWeatherData(location);
  const panelId = useId();
  const label = location.label ?? `${location.latitude.toFixed(2)}°, ${location.longitude.toFixed(2)}°`;

  return (
    <Accordion
      expanded={expanded}
      onChange={(_, isExpanded) => onToggle(isExpanded)}
      disableGutters
      slotProps={{ transition: { unmountOnExit: true } }}
      sx={(theme) => {
        // Force the same rounded form on first/middle/last entries
        // (MUI otherwise flattens the first/last corner radii).
        const radius = Number(theme.shape.borderRadius) * 2;
        return {
          // Keep natural height: the parent Stack is a flex column, and
          // overflow:hidden zeroes the automatic minimum size, so without
          // this a tall expanded section shrinks closed ones to slivers.
          flexShrink: 0,
          borderRadius: 2,
          overflow: 'hidden',
          '&:before': { display: 'none' },
          '&:first-of-type': {
            borderTopLeftRadius: radius,
            borderTopRightRadius: radius,
          },
          '&:last-of-type': {
            borderBottomLeftRadius: radius,
            borderBottomRightRadius: radius,
          },
        };
      }}
    >
      <AccordionSummary
        expandIcon={<ExpandMore />}
        id={`${panelId}-header`}
        aria-controls={`${panelId}-content`}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'baseline', flexGrow: 1, minWidth: 0 }}>
          <Typography component="span" variant="subtitle1" sx={{ fontWeight: 600, flexGrow: 1 }} noWrap>
            {label}
          </Typography>
          {data !== undefined ? (
            <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>
              {round(data.current.temperature)}°
            </Typography>
          ) : failed ? (
            <Typography component="span" variant="body2" color="error">Unavailable</Typography>
          ) : (
            <CircularProgress size={16} />
          )}
        </Stack>
      </AccordionSummary>
      <AccordionDetails id={`${panelId}-content`} sx={{ px: { xs: 1, sm: 2 } }}>
        {failed && data === undefined ? (
          <Typography color="text.secondary">Could not load the weather here. Check your connection.</Typography>
        ) : data === undefined ? (
          <Stack spacing={2} sx={{ alignItems: 'center', py: 3 }}>
            <CircularProgress />
            <Typography color="text.secondary">Loading weather…</Typography>
          </Stack>
        ) : (
          <WeatherDetails data={data} />
        )}
        {onRemove !== undefined && (data !== undefined || failed) && (
          <Button
            color="error"
            variant="text"
            startIcon={<Delete />}
            onClick={() => { vibrate(); onRemove(); }}
            sx={{ mt: 2, display: 'flex', width: 'fit-content', mx: 'auto' }}
            aria-label={`Remove location ${label}`}
          >
            Remove
          </Button>
        )}
      </AccordionDetails>
    </Accordion>
  );
};

/** Summarizing icon + temperature for one location (top bar). */
const WeatherIndicator = ({ location }: { location: WeatherLocation }) => {
  const { data } = useWeatherData(location);
  if (data === undefined) return <CircularProgress size={18} />;
  const info = weatherInfo(data.current.code, data.current.isDay);
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
      {createElement(info.Icon, { fontSize: 'medium' })}
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {round(data.current.temperature)}°
      </Typography>
    </Stack>
  );
};

/**
 * Weather indicator in the app bar plus a right-hand drawer with one
 * collapsible section per configured location. The indicator summarizes
 * the first location (or the browser's current position when granted).
 */
const WeatherWidget = ({
  locations,
  open: openProp,
  onOpenChange,
  hideIndicator = false,
}: {
  locations: ReadonlyArray<WeatherLocation>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Hide the top-bar indicator button (settings.topbar.weather=false);
   *  the drawer itself stays reachable via shortcut/deep link. */
  hideIndicator?: boolean;
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = (next: boolean): void => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };
  const mountKey = useRemountOnOpen(open);
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const addLocation = useMutation({
    mutationFn: (location: { label: string; latitude: number; longitude: number }) =>
      trpc.settings.addWeatherLocation.mutate(location),
  });
  const removeLocation = useMutation({
    mutationFn: (index: number) => trpc.settings.removeWeatherLocation.mutate({ index }),
  });
  const [pendingRemove, setPendingRemove] = useState<{ index: number; label: string } | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [currentPosition, setCurrentPosition] = useState<WeatherLocation | undefined>(undefined);
  // Only one city section open at a time (index into effectiveLocations).
  const [expandedIndex, setExpandedIndex] = useState(0);
  const [wasOpenForReset, setWasOpenForReset] = useState(false);
  if (open !== wasOpenForReset) {
    setWasOpenForReset(open);
    if (open) setExpandedIndex(0);
  }
  // Closing this drawer also closes its add/remove dialogs (they are
  // siblings of the Drawer, so they would otherwise stay open above
  // whatever opened next — e.g. the new-version dialog).
  useEffect(() => {
    if (!open) {
      setAddOpen(false);
      setPendingRemove(null);
    }
  }, [open]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return undefined;
    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!cancelled) {
          setCurrentPosition({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            label: 'Current location',
          });
        }
      },
      () => {
        // Permission denied/unavailable: keep the configured locations.
      },
      { timeout: 8000, maximumAge: 10 * 60 * 1000 },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const effectiveLocations: ReadonlyArray<WeatherLocation> =
    currentPosition !== undefined ? [currentPosition, ...locations] : locations;
  const primary = effectiveLocations[0];

  const openAdd = (): void => {
    setLabel('');
    setLatitude('');
    setLongitude('');
    setAddError(null);
    setAddOpen(true);
  };

  const confirmRemove = (): void => {
    const pending = pendingRemove;
    setPendingRemove(null);
    if (pending === null) return;
    vibrate();
    void removeLocation.mutateAsync(pending.index).then(
      async (result) => {
        if (!result.ok) {
          setRemoveError(result.detail);
          return;
        }
        setRemoveError(null);
        setExpandedIndex(0);
        queryClient.setQueryData(['configuration'], result.config);
        await queryClient.invalidateQueries({ queryKey: ['configuration'] });
      },
      (error: unknown) =>
        setRemoveError(error instanceof Error ? error.message : 'Could not remove the location.'),
    );
  };

  const submitAdd = (): void => {
    const lat = Number.parseFloat(latitude);
    const lng = Number.parseFloat(longitude);
    if (label.trim() === '') {
      setAddError('A label is required.');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setAddError('Error on property "latitude": must be a number between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setAddError('Error on property "longitude": must be a number between -180 and 180.');
      return;
    }
    void addLocation.mutateAsync({ label: label.trim(), latitude: lat, longitude: lng }).then(
      async (result) => {
        if (!result.ok) {
          setAddError(result.detail);
          return;
        }
        setAddOpen(false);
        queryClient.setQueryData(['configuration'], result.config);
        await queryClient.invalidateQueries({ queryKey: ['configuration'] });
      },
      (error: unknown) => setAddError(error instanceof Error ? error.message : 'Could not add the location.'),
    );
  };

  return (
    <>
      {!hideIndicator && (
        <Tooltip title="Weather (W)" placement="bottom" arrow>
          <ButtonBase
            onClick={() => { vibrate(); setOpen(true); }}
            aria-label="Open weather details (W)"
            sx={{ borderRadius: 2, px: 1, py: 0.5 }}
          >
            {primary !== undefined ? (
              <WeatherIndicator location={primary} />
            ) : (
              <CircularProgress size={18} />
            )}
          </ButtonBase>
        </Tooltip>
      )}

      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        slotProps={{
          backdrop: {
            sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' },
          },
          paper: { sx: { width: { xs: '92vw', sm: 380 }, bgcolor: 'background.paper' } },
        }}
        aria-label="Weather details"
      >
        <Stack key={mountKey} sx={{ height: '100%' }}>
          <Stack spacing={1.5} sx={{ p: { xs: 1.5, sm: 2 }, pb: 3, flexGrow: 1, overflowY: 'auto' }}>
            {effectiveLocations.map((location, index) => {
              const isCurrentPosition = currentPosition !== undefined && index === 0;
              const configIndex = currentPosition !== undefined ? index - 1 : index;
              return (
                <WeatherLocationSection
                  key={`${location.label ?? 'loc'}-${location.latitude}-${location.longitude}`}
                  location={location}
                  expanded={expandedIndex === index}
                  onToggle={(isExpanded) =>
                    setExpandedIndex(isExpanded ? index : -1)
                  }
                  onRemove={
                    isCurrentPosition
                      ? undefined
                      : () =>
                          setPendingRemove({
                            index: configIndex,
                            label: location.label ?? 'this location',
                          })
                  }
                />
              );
            })}
            {effectiveLocations.length === 0 && (
              <Typography color="text.secondary">
                No weather locations configured. Add one with the button below.
              </Typography>
            )}
            {removeError !== null && (
              <Alert severity="error" onClose={() => setRemoveError(null)} sx={{ whiteSpace: 'pre-wrap' }}>
                {removeError}
              </Alert>
            )}
            <Button
              variant="outlined"
              startIcon={<Add />}
              onClick={() => { vibrate(); openAdd(); }}
              sx={{ alignSelf: 'stretch' }}
            >
              Add location
            </Button>
          </Stack>
        </Stack>
      </Drawer>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <LocationOn /> Add weather location
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {addError !== null && (
              <Alert severity="error" sx={{ whiteSpace: 'pre-wrap' }}>{addError}</Alert>
            )}
            <TextField
              label="Label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              autoFocus
              fullWidth
              size="small"
              required
              placeholder="Paris"
              onKeyDown={(event) => { if (event.key === 'Enter') submitAdd(); }}
            />
            <Stack direction="row" spacing={1}>
              <TextField
                label="Latitude"
                value={latitude}
                onChange={(event) => setLatitude(event.target.value)}
                fullWidth
                size="small"
                required
                placeholder="48.8566"
                slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                onKeyDown={(event) => { if (event.key === 'Enter') submitAdd(); }}
              />
              <TextField
                label="Longitude"
                value={longitude}
                onChange={(event) => setLongitude(event.target.value)}
                fullWidth
                size="small"
                required
                placeholder="2.3522"
                slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                onKeyDown={(event) => { if (event.key === 'Enter') submitAdd(); }}
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button startIcon={<Close />} onClick={() => { vibrate(); setAddOpen(false); }} disabled={addLocation.isPending}>
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => { vibrate(); submitAdd(); }}
            disabled={addLocation.isPending}
          >
            {addLocation.isPending ? 'Adding…' : 'Add location'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={pendingRemove !== null} onClose={() => setPendingRemove(null)}>
        <DialogTitle>Remove location</DialogTitle>
        <DialogContent>
          <Typography>
            Remove the weather location {pendingRemove !== null ? `"${pendingRemove.label}"` : ''} from the configured locations?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button startIcon={<Close />} onClick={() => setPendingRemove(null)}>Cancel</Button>
          <Button color="error" variant="text" startIcon={<Delete />} onClick={confirmRemove}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default WeatherWidget;
