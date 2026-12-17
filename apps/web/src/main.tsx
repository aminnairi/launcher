import { StrictMode, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider, useMediaQuery } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import './viewTransitions.css';
import App from './App.tsx';
import { THEMES, ThemeModeContext, loadThemeMode, storeThemeMode } from './theme.ts';
import type { ConcreteThemeMode, ThemeMode } from './theme.ts';

const queryClient = new QueryClient();

/** Holds the selected theme mode (persisted in localStorage), resolves
 *  `system` against the OS preference, and provides the concrete theme. */
const AppThemeProvider = ({ children }: { children: ReactNode }) => {
  const [mode, setModeState] = useState<ThemeMode>(loadThemeMode);
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const setMode = (next: ThemeMode): void => {
    setModeState(next);
    storeThemeMode(next);
  };
  const resolved: ConcreteThemeMode = mode === 'system'
    ? (prefersDark ? 'dark' : 'light')
    : mode;
  const contextValue = useMemo(() => ({ mode, setMode }), [mode]);
  return (
    <ThemeModeContext.Provider value={contextValue}>
      <ThemeProvider theme={THEMES[resolved]}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ThemeModeContext.Provider>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppThemeProvider>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </AppThemeProvider>
  </StrictMode>,
);
