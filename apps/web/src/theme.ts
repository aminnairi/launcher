import { createContext, useContext } from 'react';
import { createTheme } from '@mui/material/styles';
import type { PaletteOptions, Theme } from '@mui/material/styles';

/**
 * The app theme is shadcn/ui's design system expressed as a full
 * Material UI theme (token values from ui.shadcn.com/docs/theming,
 * oklch converted to exact sRGB hex equivalents because MUI's color
 * parser cannot read oklch()). One factory builds the light and dark
 * variants from shadcn's `:root` / `.dark` token sets; `system`
 * resolves between them via the OS preference in main.tsx. Themes are
 * plain exported constants, so any of them can be preset directly in
 * the provider for testing.
 */
/**
 * The one radius scale for the whole app, in the theme (consumed via
 * `theme.radius.*` by component overrides and `theme.tileRadius` by
 * tiles) instead of per-component constants. Mirrors shadcn's derived
 * scale from `--radius: 0.625rem` (10px = lg): sm 0.6×, md 0.8×,
 * lg 1×, xl 1.4×. Launcher tiles and the speed-dial FAB share `md`.
 */
export interface RadiusScale {
  sm: number;
  md: number;
  lg: number;
  xl: number;
}

export const RADIUS: RadiusScale = { sm: 6, md: 8, lg: 10, xl: 14 };

export const TILE_RADIUS = RADIUS.md;

declare module '@mui/material/styles' {
  interface Theme {
    tileRadius: number;
    radius: RadiusScale;
  }
  interface ThemeOptions {
    tileRadius?: number;
    radius?: RadiusScale;
  }
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type ConcreteThemeMode = Exclude<ThemeMode, 'system'>;

const THEME_STORAGE_KEY = 'launcher-theme-mode';

export const isThemeMode = (value: string | null): value is ThemeMode =>
  value === 'light' || value === 'dark' || value === 'system';

export const loadThemeMode = (): ThemeMode => {
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return isThemeMode(stored) ? stored : 'system';
};

export const storeThemeMode = (mode: ThemeMode): void => {
  window.localStorage.setItem(THEME_STORAGE_KEY, mode);
};

interface ThemeModeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

export const ThemeModeContext = createContext<ThemeModeContextValue>({
  mode: 'system',
  setMode: () => undefined,
});

export const useThemeMode = (): ThemeModeContextValue => useContext(ThemeModeContext);

/** shadcn/ui semantic tokens (see ui.shadcn.com/docs/theming). */
interface ShadcnTokens {
  mode: 'light' | 'dark';
  background: string;
  foreground: string;
  card: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  mutedForeground: string;
  accent: string;
  destructive: string;
  border: string;
  input: string;
  ring: string;
  success: string;
  warning: string;
  info: string;
}

/** shadcn `:root` (neutral base color). */
const SHADCN_LIGHT_TOKENS: ShadcnTokens = {
  mode: 'light',
  background: '#ffffff',
  foreground: '#171717',
  card: '#ffffff',
  primary: '#262626',
  primaryForeground: '#fafafa',
  secondary: '#f5f5f5',
  secondaryForeground: '#262626',
  mutedForeground: '#737373',
  accent: '#f5f5f5',
  destructive: '#dc2626',
  border: '#e5e5e5',
  input: '#e5e5e5',
  ring: '#a3a3a3',
  success: '#0d9488',
  warning: '#f59e0b',
  info: '#0284c7',
};

/** shadcn `.dark` (neutral base color). */
const SHADCN_DARK_TOKENS: ShadcnTokens = {
  mode: 'dark',
  background: '#171717',
  foreground: '#fafafa',
  card: '#262626',
  primary: '#e5e5e5',
  primaryForeground: '#262626',
  secondary: '#404040',
  secondaryForeground: '#fafafa',
  mutedForeground: '#a3a3a3',
  accent: '#404040',
  destructive: '#f87171',
  border: 'rgba(255, 255, 255, 0.1)',
  input: 'rgba(255, 255, 255, 0.15)',
  ring: '#737373',
  success: '#2dd4bf',
  warning: '#fbbf24',
  info: '#818cf8',
};

const makeShadcnTheme = (t: ShadcnTokens): Theme => {
  const palette: PaletteOptions = {
    mode: t.mode,
    primary: { main: t.primary, contrastText: t.primaryForeground },
    secondary: { main: t.secondary, contrastText: t.secondaryForeground },
    error: { main: t.destructive },
    warning: { main: t.warning },
    info: { main: t.info },
    success: { main: t.success },
    background: { default: t.background, paper: t.card },
    text: {
      primary: t.foreground,
      secondary: t.mutedForeground,
      disabled: t.mutedForeground,
    },
    divider: t.border,
    action: {
      active: t.primary,
      hover: t.accent,
      selected: t.accent,
      focus: t.ring,
      disabled: t.mutedForeground,
      disabledBackground: t.accent,
    },
  };

  const ringShadow = `0 0 0 3px color-mix(in oklch, ${t.ring} 50%, transparent)`;
  const softShadow = '0 1px 3px rgba(0, 0, 0, 0.1)';

  return createTheme({
    tileRadius: TILE_RADIUS,
    radius: RADIUS,
    palette,
    typography: {
      fontFamily: '"Inter", ui-sans-serif, system-ui, sans-serif',
      fontSize: 16,
      body1: { fontSize: '0.875rem', lineHeight: 1.5 },
      body2: { fontSize: '0.875rem', lineHeight: 1.5 },
      subtitle1: { fontSize: '1rem', fontWeight: 600, letterSpacing: '-0.01em' },
      subtitle2: { fontSize: '0.875rem', fontWeight: 600, letterSpacing: '-0.01em' },
      button: { fontSize: '0.875rem', fontWeight: 500, textTransform: 'none' },
      caption: { fontSize: '0.75rem', lineHeight: 1.33 },
      h1: { fontSize: '1.875rem', fontWeight: 600, letterSpacing: '-0.025em', lineHeight: 1.2 },
      h2: { fontSize: '1.5rem', fontWeight: 600, letterSpacing: '-0.025em', lineHeight: 1.25 },
      h3: { fontSize: '1.25rem', fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.3 },
      h4: { fontSize: '1rem', fontWeight: 600, letterSpacing: '-0.015em', lineHeight: 1.4 },
      h5: { fontSize: '0.875rem', fontWeight: 600, letterSpacing: '-0.01em' },
      h6: { fontSize: '0.875rem', fontWeight: 600, letterSpacing: '-0.01em' },
    },
    // shadcn --radius: 0.625rem = radius-lg; controls use rounded-md
    // (0.8 × radius = 8px), tooltips/badges rounded-sm (0.6 × = 6px).
    shape: { borderRadius: RADIUS.lg },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: { backgroundColor: t.background, color: t.foreground },
          // Round the drawer's outer (screen-facing) corners only.
          '.MuiDrawer-anchorLeft .MuiDrawer-paper': {
            borderTopRightRadius: RADIUS.lg,
            borderBottomRightRadius: RADIUS.lg,
          },
          '.MuiDrawer-anchorRight .MuiDrawer-paper': {
            borderTopLeftRadius: RADIUS.lg,
            borderBottomLeftRadius: RADIUS.lg,
          },
          '.MuiDrawer-anchorTop .MuiDrawer-paper': {
            borderBottomLeftRadius: RADIUS.lg,
            borderBottomRightRadius: RADIUS.lg,
          },
          '.MuiDrawer-anchorBottom .MuiDrawer-paper': {
            borderTopLeftRadius: RADIUS.lg,
            borderTopRightRadius: RADIUS.lg,
          },
        },
      },
      // AppBar is a Paper: keep the shadcn Paper border off the top bar.
      MuiAppBar: {
        styleOverrides: {
          root: { border: 'none', boxShadow: 'none' },
        },
      },
      MuiButtonBase: {
        styleOverrides: {
          root: {
            '&.Mui-focusVisible': {
              outline: `2px solid ${t.ring}`,
              outlineOffset: 2,
            },
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true, disableRipple: true },
        styleOverrides: {
          root: {
            height: 36,
            paddingInline: 16,
            paddingBlock: 8,
            borderRadius: RADIUS.md,
            gap: 8,
            fontSize: '0.875rem',
            fontWeight: 500,
            boxShadow: 'none',
            '&:hover': { boxShadow: 'none' },
            '&:focus-visible': { outline: 'none', boxShadow: ringShadow },
          },
          sizeSmall: { height: 32, paddingInline: 12, fontSize: '0.8125rem' },
          sizeLarge: { height: 40, paddingInline: 24 },
          contained: {
            '&.MuiButton-containedPrimary': {
              backgroundColor: t.primary,
              color: t.primaryForeground,
              '&:hover': {
                backgroundColor: `color-mix(in oklch, ${t.primary} 90%, transparent)`,
              },
            },
            '&.MuiButton-containedSecondary': {
              backgroundColor: t.secondary,
              color: t.secondaryForeground,
              '&:hover': {
                backgroundColor: `color-mix(in oklch, ${t.secondary} 80%, ${t.primary})`,
              },
            },
          },
          outlined: {
            borderColor: t.border,
            backgroundColor: t.background,
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
            '&:hover': {
              borderColor: t.border,
              backgroundColor: t.accent,
            },
          },
          text: {
            '&:hover': { backgroundColor: t.accent },
          },
        },
      },
      MuiIconButton: {
        defaultProps: { disableRipple: true },
        styleOverrides: {
          root: {
            width: 36,
            height: 36,
            borderRadius: RADIUS.md,
            color: t.foreground,
            '&:hover': { backgroundColor: t.accent },
            '&:focus-visible': { outline: 'none', boxShadow: ringShadow },
          },
          sizeSmall: { width: 32, height: 32 },
          sizeLarge: { width: 40, height: 40 },
        },
      },
      MuiFab: {
        defaultProps: { disableRipple: true },
        styleOverrides: {
          root: { borderRadius: TILE_RADIUS, boxShadow: softShadow },
        },
      },
      MuiSpeedDial: {
        styleOverrides: {
          fab: {
            backgroundColor: t.primary,
            color: t.primaryForeground,
            boxShadow: softShadow,
            '&:hover': {
              backgroundColor: `color-mix(in oklch, ${t.primary} 90%, transparent)`,
            },
          },
        },
      },
      MuiSpeedDialAction: {
        styleOverrides: {
          fab: {
            backgroundColor: t.card,
            color: t.foreground,
            border: `1px solid ${t.border}`,
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
            '&:hover': { backgroundColor: t.accent },
          },
          staticTooltipLabel: {
            backgroundColor: t.primary,
            color: t.primaryForeground,
            fontSize: '0.75rem',
            borderRadius: RADIUS.sm,
            padding: '4px 8px',
            whiteSpace: 'nowrap',
          },
        },
      },
      MuiInputBase: {
        styleOverrides: {
          root: {
            minHeight: 36,
            fontSize: '0.875rem',
            color: t.foreground,
          },
          input: {
            padding: '4px 0',
            '&::placeholder': { color: t.mutedForeground, opacity: 1 },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: RADIUS.md,
            backgroundColor: 'transparent',
            '& .MuiOutlinedInput-notchedOutline': { borderColor: t.input },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: t.input },
            '&.Mui-focused': { boxShadow: ringShadow },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: t.ring },
          },
          input: { paddingInline: 12 },
        },
      },
      MuiFormHelperText: {
        styleOverrides: {
          root: { fontSize: '0.6875rem', lineHeight: 1.35 },
        },
      },
      MuiTextField: {
        defaultProps: { size: 'small' },
        styleOverrides: {
          root: {
            '& .MuiInputLabel-root': { color: t.foreground },
            '& .MuiFormHelperText-root': { color: t.mutedForeground },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            border: `1px solid ${t.border}`,
            boxShadow: softShadow,
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: { borderRadius: RADIUS.lg },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: RADIUS.lg,
            boxShadow: '0 10px 36px rgba(0, 0, 0, 0.18)',
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: { borderColor: t.border },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: { borderRadius: RADIUS.lg, boxShadow: '0 8px 28px rgba(0, 0, 0, 0.14)' },
        },
      },
      MuiPopover: {
        styleOverrides: {
          paper: { borderRadius: RADIUS.lg, boxShadow: '0 8px 28px rgba(0, 0, 0, 0.14)' },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: t.primary,
            color: t.primaryForeground,
            fontSize: '0.75rem',
            fontWeight: 500,
            padding: '4px 8px',
            borderRadius: RADIUS.sm,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.16)',
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { height: 24, borderRadius: RADIUS.sm, fontSize: '0.75rem', fontWeight: 600 },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: { borderRadius: RADIUS.md, border: `1px solid ${t.border}` },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          // shadcn switch: track w-11 h-6 (44×24), thumb size-5 (20px)
          // travelling 20px, leaving 2px padding on both ends.
          root: { width: 44, height: 24, padding: 0 },
          switchBase: {
            padding: 2,
            top: 0,
            left: 0,
            '& .MuiSwitch-thumb': {
              width: 20,
              height: 20,
              backgroundColor: t.mode === 'light' ? '#ffffff' : '#fafafa',
              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.2)',
            },
            '&.Mui-checked': {
              transform: 'translateX(20px)',
              // Dark variant: the near-white primary track is too bright
              // when checked; use neutral-600 instead (light thumb stays).
              '& + .MuiSwitch-track': {
                backgroundColor: t.mode === 'dark' ? '#525252' : t.primary,
                opacity: 1,
              },
              '& .MuiSwitch-thumb': { color: t.primary },
            },
          },
          // Dark variant: the accent track reads too light on dark
          // surfaces, so use a subtler 8%-white track there.
          track: {
            width: 44,
            height: 24,
            borderRadius: 9999,
            backgroundColor: t.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : t.accent,
            opacity: 1,
          },
          thumb: { width: 20, height: 20 },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: { minHeight: 36 },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            minHeight: 36,
            paddingInline: 12,
            paddingBlock: 6,
            borderRadius: RADIUS.sm,
            fontSize: '0.875rem',
            fontWeight: 500,
            textTransform: 'none',
            color: t.mutedForeground,
            '&.Mui-selected': { color: t.foreground },
          },
        },
      },
    },
  });
}

/** shadcn light theme — preset/test via `theme={SHADCN_LIGHT_THEME}`. */
export const SHADCN_LIGHT_THEME: Theme = makeShadcnTheme(SHADCN_LIGHT_TOKENS);

/** shadcn dark theme — preset/test via `theme={SHADCN_DARK_THEME}`. */
export const SHADCN_DARK_THEME: Theme = makeShadcnTheme(SHADCN_DARK_TOKENS);

/** The main theme family: light/dark/auto all resolve to shadcn tokens. */
export const LIGHT_THEME: Theme = SHADCN_LIGHT_THEME;
export const DARK_THEME: Theme = SHADCN_DARK_THEME;
export const SHADCN_THEME: Theme = SHADCN_DARK_THEME;

export const THEMES: Record<ConcreteThemeMode, Theme> = {
  light: LIGHT_THEME,
  dark: DARK_THEME,
};
