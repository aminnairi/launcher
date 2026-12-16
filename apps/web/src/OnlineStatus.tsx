import { useEffect, useState } from 'react';
import { Stack, Tooltip } from '@mui/material';
import SignalCellularAlt from '@mui/icons-material/SignalCellularAlt';
import Wifi from '@mui/icons-material/Wifi';
import WifiOff from '@mui/icons-material/WifiOff';

type ConnectionState = 'online' | 'offline' | 'checking';

/** Subset of the Network Information API we rely on (feature-detected at runtime). */
interface NetworkInformationLike {
  readonly type?: string;
  readonly effectiveType?: string;
  readonly downlink?: number;
  addEventListener?: (type: 'change', listener: () => void) => void;
  removeEventListener?: (type: 'change', listener: () => void) => void;
}

interface NetworkInfo {
  /** Link type ('wifi' | 'cellular' | 'ethernet' | …), when the browser reports it. */
  type?: string;
  effectiveType?: string;
  downlink?: number;
}

const PIXEL_URL = 'https://www.google.com/images/cleardot.gif';
const CHECK_INTERVAL_MS = 30_000;

/** Return `navigator.connection` only when the Network Information API exists. */
const getConnection = (): NetworkInformationLike | undefined => {
  if (typeof navigator === 'undefined') return undefined;
  const connection = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  return connection !== undefined && typeof connection === 'object' ? connection : undefined;
};

const toNetworkInfo = (connection: NetworkInformationLike): NetworkInfo => ({
  // 'unknown' and undefined both mean "not reported" -> caller falls back to Wifi.
  type:
    connection.type !== undefined && connection.type !== 'unknown'
      ? connection.type
      : undefined,
  effectiveType: connection.effectiveType,
  downlink: connection.downlink,
});

const probe = async (signal: AbortSignal): Promise<boolean> => {
  try {
    const response = await fetch(`${PIXEL_URL}?_=${Date.now()}`, {
      mode: 'no-cors',
      cache: 'no-store',
      signal,
    });
    return response.status === 0 || response.ok;
  } catch {
    return false;
  }
};

/**
 * Internet connectivity indicator for the app bar.
 *
 * Online/offline comes from probing Google's 1×1 pixel (plus the browser's
 * online/offline events). When the Network Information API is available, its
 * `type` refines the icon (cellular vs wifi/ethernet) and updates live on
 * `change`; when `type` is undefined/unknown (e.g. desktop Chromium), the
 * Wifi icon is used as the fallback.
 */
const OnlineStatus = () => {
  const [state, setState] = useState<ConnectionState>('checking');
  const [network, setNetwork] = useState<NetworkInfo>({});

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const check = async (): Promise<void> => {
      if (!navigator.onLine) {
        if (!cancelled) setState('offline');
        return;
      }
      const reachable = await probe(controller.signal);
      if (!cancelled) setState(reachable ? 'online' : 'offline');
    };

    const goOnline = (): void => {
      void check();
    };
    const goOffline = (): void => {
      if (!cancelled) setState('offline');
    };

    void check();
    const interval = window.setInterval(() => void check(), CHECK_INTERVAL_MS);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    const connection = getConnection();
    if (connection === undefined) return undefined;

    const update = (): void => setNetwork(toNetworkInfo(connection));
    update();
    connection.addEventListener?.('change', update);
    return () => connection.removeEventListener?.('change', update);
  }, []);

  const isCellular = state === 'online' && network.type === 'cellular';
  const label =
    state === 'online'
      ? `Online${network.downlink !== undefined ? ` — ~${network.downlink} Mbps` : ''}`
      : state === 'offline'
        ? 'Offline — no internet connection'
        : 'Checking connection…';

  return (
    <Tooltip title={label} placement="bottom" arrow>
      <Stack
        direction="row"
        spacing={0.25}
        sx={{ alignItems: 'center' }}
        role="status"
        aria-label={label}
      >
        {state === 'offline' ? (
          <WifiOff fontSize="small" color="error" />
        ) : isCellular ? (
          <SignalCellularAlt fontSize="small" color="success" />
        ) : (
          /* Fallback (also used while checking): Wifi whenever the API's
             `type` is undefined/unknown, and for wifi/ethernet links. */
          <Wifi
            fontSize="small"
            color={state === 'online' ? 'success' : 'disabled'}
          />
        )}
      </Stack>
    </Tooltip>
  );
};

export default OnlineStatus;
