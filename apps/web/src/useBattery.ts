import { useEffect, useState } from 'react';

/** Minimal structural typing for the BatteryManager API (not in TS DOM lib everywhere). */
interface BatteryManager extends EventTarget {
  readonly charging: boolean;
  readonly level: number;
  readonly chargingTime: number;
  readonly dischargingTime: number;
}

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<BatteryManager>;
}

export interface BatteryState {
  /** Whether the Battery API is available in this browser. */
  supported: boolean;
  charging: boolean;
  /** Charge level from 0 to 1. */
  level: number;
  /** Seconds until fully charged (Infinity when not charging / unknown). */
  chargingTime: number;
  /** Seconds until empty (Infinity when charging / unknown). */
  dischargingTime: number;
}

const unsupportedState: BatteryState = {
  supported: false,
  charging: false,
  level: 0,
  chargingTime: Number.POSITIVE_INFINITY,
  dischargingTime: Number.POSITIVE_INFINITY,
};

/** Feature-detect the Battery API by checking the property chain / function exists. */
const getBatteryApi = (): NavigatorWithBattery['getBattery'] => {
  if (typeof navigator === 'undefined') return undefined;
  const nav = navigator as NavigatorWithBattery;
  return typeof nav.getBattery === 'function' ? nav.getBattery.bind(navigator) : undefined;
};

const toState = (battery: BatteryManager): BatteryState => ({
  supported: true,
  charging: battery.charging,
  level: battery.level,
  chargingTime: battery.chargingTime,
  dischargingTime: battery.dischargingTime,
});

/**
 * Subscribes to the Web Battery API: resolves the battery once available and
 * keeps state in sync on charge plug/unplug, level changes and time updates.
 * Falls back to `{ supported: false, ... }` where the API is unavailable.
 */
export const useBattery = (): BatteryState => {
  const [state, setState] = useState<BatteryState>(unsupportedState);

  useEffect(() => {
    const getBattery = getBatteryApi();
    if (getBattery === undefined) return undefined;

    let battery: BatteryManager | undefined;
    let cancelled = false;

    const update = (): void => {
      if (battery !== undefined && !cancelled) setState(toState(battery));
    };

    const events = [
      'chargingchange',
      'levelchange',
      'chargingtimechange',
      'dischargingtimechange',
    ] as const;

    getBattery()
      .then((resolved) => {
        if (cancelled) return;
        battery = resolved;
        update();
        for (const event of events) battery.addEventListener(event, update);
      })
      .catch(() => {
        if (!cancelled) setState(unsupportedState);
      });

    return () => {
      cancelled = true;
      if (battery !== undefined) {
        for (const event of events) battery.removeEventListener(event, update);
      }
    };
  }, []);

  return state;
};
