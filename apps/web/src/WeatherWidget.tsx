import { createElement, useEffect, useState } from 'react';
import {
  ButtonBase,
  CircularProgress,
  Divider,
  Drawer,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import Air from '@mui/icons-material/Air';
import Close from '@mui/icons-material/Close';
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
import { vibrate } from './vibrate.ts';

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

const round = (value: number): number => Math.round(value);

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

/**
 * Weather indicator in the app bar: an icon summarizing current conditions
 * plus the temperature. Clicking it opens a right-hand drawer with current
 * details and the 7-day forecast (Open-Meteo API, configured location).
 */
const WeatherWidget = ({
  latitude,
  longitude,
  label,
}: {
  latitude: number;
  longitude: number;
  label?: string;
}) => {
  const [weather, setWeather] = useState<WeatherData | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  // Prefer the browser's current position; fall back to the configured
  // location from settings when geolocation is unavailable or denied.
  const [coords, setCoords] = useState({ latitude, longitude });
  const [usingCurrentPosition, setUsingCurrentPosition] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return undefined;
    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (cancelled) return;
        setCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setUsingCurrentPosition(true);
      },
      () => {
        // Permission denied/unavailable: keep the settings location.
      },
      { timeout: 8000, maximumAge: 10 * 60 * 1000 },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const load = async (): Promise<void> => {
      try {
        const data = await fetchWeather(coords.latitude, coords.longitude, controller.signal);
        if (cancelled) return;
        setWeather(data);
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
  }, [coords.latitude, coords.longitude]);

  const current = weather?.current;
  const info = current !== undefined ? weatherInfo(current.code, current.isDay) : undefined;
  const theme = useTheme();
  const isXs = useMediaQuery(theme.breakpoints.down('sm'));
  const effectiveLabel = usingCurrentPosition ? 'Current location' : label;
  const summary =
    current !== undefined && info !== undefined
      ? `${effectiveLabel ?? 'Weather'}: ${round(current.temperature)}° — ${info.label}`
      : 'Weather unavailable';

  return (
    <>
      <Tooltip title={failed ? 'Weather unavailable' : summary} placement="bottom" arrow>
        <ButtonBase
          onClick={() => { vibrate(); setOpen(true); }}
          aria-label={`${summary}. Open weather details`}
          sx={{ borderRadius: 2, px: 1, py: 0.5 }}
        >
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            {current !== undefined && info !== undefined ? (
              <>
                {!isXs && createElement(info.Icon, { fontSize: 'medium' })}
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {round(current.temperature)}°
                </Typography>
              </>
            ) : (
              <CircularProgress size={18} />
            )}
          </Stack>
        </ButtonBase>
      </Tooltip>

      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        slotProps={{
          backdrop: {
            sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' },
          },
          paper: { sx: { width: { xs: '85vw', sm: 360 }, bgcolor: 'background.paper' } },
        }}
        aria-label="Weather details"
      >
        <Stack sx={{ height: '100%' }}>
          {/* Fixed top bar: only the location name, stays put while content scrolls */}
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
              {effectiveLabel ?? `${coords.latitude.toFixed(2)}°, ${coords.longitude.toFixed(2)}°`}
            </Typography>
            <IconButton onClick={() => { vibrate(); setOpen(false); }} aria-label="Close weather">
              <Close />
            </IconButton>
          </Stack>

          <Stack spacing={2} sx={{ p: 2, flexGrow: 1, overflowY: 'auto' }}>

          {weather === undefined ? (
            <Stack spacing={2} sx={{ alignItems: 'center', py: 6 }}>
              <CircularProgress />
              <Typography color="text.secondary">
                {failed ? 'Could not load the weather. Check your connection.' : 'Loading weather…'}
              </Typography>
            </Stack>
          ) : (
            <>
              <Stack spacing={1} sx={{ alignItems: 'center', textAlign: 'center', py: 1 }}>
                {createElement(weatherInfo(current?.code ?? 0, current?.isDay ?? true).Icon, {
                  sx: { fontSize: 56 },
                  color: 'primary',
                })}
                <Typography variant="h3" sx={{ fontFamily: '"JetBrains Mono", monospace' }}>
                  {round(current?.temperature ?? 0)}°
                </Typography>
                <Typography variant="subtitle1">
                  {weatherInfo(current?.code ?? 0, current?.isDay ?? true).label}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {new Date(current?.time ?? '').toLocaleString(
                    typeof navigator !== 'undefined' ? navigator.language : undefined,
                    { weekday: 'short', hour: '2-digit', minute: '2-digit' },
                  )}
                </Typography>
              </Stack>

              <Divider />
              <Stack divider={<Divider />}>
                <DetailRow
                  icon={<Thermostat fontSize="small" />}
                  label="Feels like"
                  value={`${round(current?.feelsLike ?? 0)}°`}
                />
                <DetailRow
                  icon={<Opacity fontSize="small" />}
                  label="Humidity"
                  value={`${round(current?.humidity ?? 0)}%`}
                />
                <DetailRow
                  icon={<Air fontSize="small" />}
                  label="Wind"
                  value={`${round(current?.windSpeed ?? 0)} km/h ${compassPoint(current?.windDirection ?? 0)}`}
                />
                <DetailRow
                  icon={<WaterDrop fontSize="small" />}
                  label="Precipitation"
                  value={`${(current?.precipitation ?? 0).toFixed(1)} mm`}
                />
              </Stack>

              <Divider />
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                Rain forecast — next hours
              </Typography>
              <Stack divider={<Divider />}>
                {weather.hourlyPrecipitation.map((hour) => {
                  const hourLabel = new Date(hour.time).toLocaleTimeString(
                    typeof navigator !== 'undefined' ? navigator.language : undefined,
                    { hour: '2-digit', minute: '2-digit' },
                  );
                  return (
                    <Stack key={hour.time} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 0.5 }}>
                      <Typography variant="body2" sx={{ width: 52, fontWeight: 600 }}>
                        {hourLabel}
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
                  );
                })}
              </Stack>

              <Divider />
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                7-day forecast
              </Typography>
              <Stack divider={<Divider />}>
                {weather.daily.map((day) => {
                  const dayInfo = weatherInfo(day.code, true);
                  const weekday = new Date(`${day.date}T12:00:00`).toLocaleDateString(
                    typeof navigator !== 'undefined' ? navigator.language : undefined,
                    { weekday: 'short' },
                  );
                  return (
                    <Stack key={day.date} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 0.75 }}>
                      <Typography variant="body2" sx={{ width: 44, fontWeight: 600 }}>
                        {weekday}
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
                      <Typography variant="body2" color="text.secondary">
                        {round(day.tempMin)}°
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {round(day.tempMax)}°
                      </Typography>
                    </Stack>
                  );
                })}
              </Stack>
            </>
          )}
          </Stack>
        </Stack>
      </Drawer>
    </>
  );
};

export default WeatherWidget;
