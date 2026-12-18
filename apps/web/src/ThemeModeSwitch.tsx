import { useEffect } from 'react';
import { IconButton, Tooltip } from '@mui/material';
import BrightnessAuto from '@mui/icons-material/BrightnessAuto';
import DarkMode from '@mui/icons-material/DarkMode';
import LightMode from '@mui/icons-material/LightMode';
import { vibrate } from './vibrate.ts';
import { useThemeMode } from './theme.ts';
import type { ThemeMode } from './theme.ts';

const NEXT_MODE: Readonly<Record<ThemeMode, ThemeMode>> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
};

const MODE_LABEL: Readonly<Record<ThemeMode, string>> = {
  light: 'Light mode',
  dark: 'Dark mode',
  system: 'System mode',
};

/**
 * Theme selector shown at the top-right of the app bar.
 * Cycles light → dark → system (auto) on each click or when pressing
 * "T" (unless typing in a text field, e.g. the search bar). All three
 * resolve to the shadcn theme (light/dark token sets). The choice is
 * persisted in localStorage by the provider in main.tsx.
 */
const ThemeModeSwitch = ({
  hidden = false,
}: {
  /** Visually hide the button (settings.topbar.theme=false) without
   *  unmounting: the "T" shortcut must keep working while hidden. */
  hidden?: boolean;
} = {}) => {
  const { mode: currentMode, setMode } = useThemeMode();
  const nextMode = NEXT_MODE[currentMode];
  const label = `Switch to ${MODE_LABEL[nextMode].toLowerCase()} (T)`;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 't' && event.key !== 'T') return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTyping) return;
      setMode(nextMode);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextMode, setMode]);

  if (hidden) return null;

  return (
    <Tooltip title={label} placement="bottom" arrow>
      <IconButton
        color="inherit"
        aria-label={label}
        onClick={() => { vibrate(); setMode(nextMode); }}
      >
        {currentMode === 'dark' ? (
          <DarkMode />
        ) : currentMode === 'system' ? (
          <BrightnessAuto />
        ) : (
          <LightMode />
        )}
      </IconButton>
    </Tooltip>
  );
};

export default ThemeModeSwitch;
