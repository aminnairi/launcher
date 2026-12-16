import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  cssVariables: {
    colorSchemeSelector: 'class',
  },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#2563eb' },
        secondary: { main: '#7c3aed' },
        background: { default: '#f8fafc', paper: '#ffffff' },
      },
    },
    dark: {
      palette: {
        primary: { main: '#60a5fa' },
        secondary: { main: '#a78bfa' },
        background: { default: '#0f172a', paper: '#1e293b' },
      },
    },
  },
  typography: {
    fontFamily: '"Inter", "Helvetica", "Arial", sans-serif',
    h1: { fontFamily: '"JetBrains Mono", monospace', fontWeight: 700 },
    h2: { fontFamily: '"JetBrains Mono", monospace', fontWeight: 700 },
    h3: { fontFamily: '"JetBrains Mono", monospace', fontWeight: 600 },
    h4: { fontFamily: '"JetBrains Mono", monospace', fontWeight: 600 },
    h5: { fontFamily: '"JetBrains Mono", monospace', fontWeight: 600 },
    h6: { fontFamily: '"JetBrains Mono", monospace', fontWeight: 600 },
    button: { fontFamily: '"Inter", "Helvetica", "Arial", sans-serif', fontWeight: 500 },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { textTransform: 'none' } },
    },
  },
});
