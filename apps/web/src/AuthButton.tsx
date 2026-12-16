import { useQueryClient } from '@tanstack/react-query';
import { ButtonBase, IconButton, Tooltip } from '@mui/material';
import Login from '@mui/icons-material/Login';
import Logout from '@mui/icons-material/Logout';
import { vibrate } from './vibrate.ts';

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
          window.location.assign('/auth/login');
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
