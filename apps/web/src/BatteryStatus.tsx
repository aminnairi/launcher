import { createElement } from 'react';
import { Stack, Tooltip, Typography, useMediaQuery, useTheme } from '@mui/material';
import BatteryAlert from '@mui/icons-material/BatteryAlert';
import BatteryCharging20 from '@mui/icons-material/BatteryCharging20';
import BatteryCharging30 from '@mui/icons-material/BatteryCharging30';
import BatteryCharging50 from '@mui/icons-material/BatteryCharging50';
import BatteryCharging60 from '@mui/icons-material/BatteryCharging60';
import BatteryCharging80 from '@mui/icons-material/BatteryCharging80';
import BatteryChargingFull from '@mui/icons-material/BatteryChargingFull';
import BatteryFull from '@mui/icons-material/BatteryFull';
import Battery20 from '@mui/icons-material/Battery20';
import Battery30 from '@mui/icons-material/Battery30';
import Battery50 from '@mui/icons-material/Battery50';
import Battery60 from '@mui/icons-material/Battery60';
import Battery80 from '@mui/icons-material/Battery80';
import { useBattery } from './useBattery.ts';

type BatteryIcon = typeof BatteryFull;

// A single dedicated icon conveys both charge level and plugged state:
// the BatteryCharging* variants are the plugged-in icons, the plain
// Battery* variants are the unplugged ones (no separate plug icon).

const iconForLevel = (level: number, charging: boolean): BatteryIcon => {
  const percent = Math.round(level * 100);
  if (charging) {
    if (percent >= 100) return BatteryChargingFull;
    if (percent >= 80) return BatteryCharging80;
    if (percent >= 60) return BatteryCharging60;
    if (percent >= 50) return BatteryCharging50;
    if (percent >= 30) return BatteryCharging30;
    return BatteryCharging20;
  }
  if (percent <= 10) return BatteryAlert;
  if (percent >= 100) return BatteryFull;
  if (percent >= 80) return Battery80;
  if (percent >= 60) return Battery60;
  if (percent >= 50) return Battery50;
  if (percent >= 30) return Battery30;
  return Battery20;
};

const formatTime = (seconds: number): string | undefined => {
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes > 0 ? `${hours} h ${remainingMinutes} min` : `${hours} h`;
};

/** Battery indicator for the app bar; renders nothing when the Battery API is unsupported. */
const BatteryStatus = () => {
  const { supported, charging, level, chargingTime, dischargingTime } = useBattery();

  const theme = useTheme();
  const isXs = useMediaQuery(theme.breakpoints.down('sm'));

  if (!supported) return null;

  const percent = Math.round(level * 100);
  const remaining = formatTime(charging ? chargingTime : dischargingTime);

  const label = charging
    ? `Battery ${percent}% — plugged in, charging${remaining !== undefined ? `, full in ${remaining}` : ''}`
    : `Battery ${percent}% — not plugged in, discharging${remaining !== undefined ? `, ${remaining} left` : ''}`;

  return (
    <Tooltip title={label} placement="bottom" arrow>
      <Stack
        direction="row"
        spacing={0.5}
        sx={{ alignItems: 'center', color: charging ? 'success.main' : 'text.primary' }}
        role="status"
        aria-label={label}
      >
        {!isXs && createElement(iconForLevel(level, charging), { fontSize: 'medium' })}
        <Typography variant="body2" sx={{ fontWeight: 500, minWidth: '2.5em' }}>
          {percent}%
        </Typography>
      </Stack>
    </Tooltip>
  );
};

export default BatteryStatus;
