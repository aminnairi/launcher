import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Alert,
  Button,
  ButtonBase,
  IconButton,
  Stack,
  TextField,
  Tooltip,
} from '@mui/material';
import Login from '@mui/icons-material/Login';
import Logout from '@mui/icons-material/Logout';
import { vibrate } from './vibrate.ts';

/** Email/password login form for `auth: { type: "local" }` (verified server-side). */
export const LocalLoginForm = ({ initialEmail }: { initialEmail?: string }) => {
  const [email, setEmail] = useState(initialEmail ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (): Promise<void> => {
    setSubmitting(true);
    setError(undefined);
    try {
      const response = await fetch('/auth/local-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `Login failed (${response.status})`);
      }
      window.location.assign('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Login failed');
      setSubmitting(false);
    }
  };

  return (
    <Stack
      component="form"
      spacing={2}
      sx={{ width: '100%', maxWidth: 340 }}
      onSubmit={(event) => {
        event.preventDefault();
        vibrate();
        void submit();
      }}
    >
      <TextField
        label="Email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
        fullWidth
        size="small"
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
        fullWidth
        size="small"
      />
      {error !== undefined && <Alert severity="error">{error}</Alert>}
      <Button type="submit" variant="contained" size="large" disabled={submitting}>
        {submitting ? 'Signing in…' : 'Sign in'}
      </Button>
    </Stack>
  );
};

interface PublicOidcSettings {
  label: string;
}

interface SessionUser {
  name?: string | undefined;
  email?: string | undefined;
}

/**
 * OIDC sign-in/out icon for the app bar.
 * The authorization flow runs entirely on the server
 * (GET /auth/login, GET /auth/callback, POST /auth/logout).
 * The login gate/redirect itself lives in App; this component only
 * renders the icon corresponding to the current session state.
 */
const AuthButton = ({
  oidc,
  user,
}: {
  oidc: PublicOidcSettings | undefined;
  user: SessionUser | null;
}) => {
  const queryClient = useQueryClient();
  if (oidc === undefined) return null;

  if (user !== null) {
    const displayName = user.name ?? user.email ?? 'Signed in';
    const logout = async (): Promise<void> => {
      try {
        const response = await fetch('/auth/logout', { method: 'POST' });
        const data = (await response.json()) as { endSessionUrl: string | null };
        if (data.endSessionUrl !== null) {
          window.location.assign(data.endSessionUrl);
        } else {
          await queryClient.invalidateQueries({ queryKey: ['auth.me'] });
          window.location.assign('/');
        }
      } catch {
        await queryClient.invalidateQueries({ queryKey: ['auth.me'] });
      }
    };

    return (
      <Tooltip title={`Sign out (${displayName})`}>
        <IconButton
          color="inherit"
          aria-label="Sign out"
          onClick={() => {
            vibrate();
            void logout();
          }}
        >
          <Logout />
        </IconButton>
      </Tooltip>
    );
  }

  return (
    <Tooltip title={oidc.label}>
      <ButtonBase
        component="a"
        href="/auth/login"
        aria-label={oidc.label}
        onClick={() => vibrate()}
        sx={{ borderRadius: 2, p: 1 }}
      >
        <Login />
      </ButtonBase>
    </Tooltip>
  );
};

export default AuthButton;
