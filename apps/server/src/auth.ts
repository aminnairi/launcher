import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readConfiguration, type Configuration } from './config.ts';

type OidcSettings = NonNullable<Configuration['settings']['oidc']>;

export interface SessionUser {
  subject: string;
  name?: string | undefined;
  email?: string | undefined;
  picture?: string | undefined;
}

interface Session {
  user: SessionUser;
  expiresAt: number;
}

interface DiscoveryDocument {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint?: string;
  end_session_endpoint?: string;
}

const SESSION_COOKIE = 'launcher_session';
const VERIFIER_COOKIE = 'launcher_oidc_verifier';
const STATE_COOKIE = 'launcher_oidc_state';
const NONCE_COOKIE = 'launcher_oidc_nonce';
const SESSION_TTL_MS = 60 * 60 * 1000;
const FLOW_TTL_SECONDS = 600;

const sessions = new Map<string, Session>();
let discoveryCache: { issuer: string; document: DiscoveryDocument } | undefined;

const base64Url = (bytes: Buffer): string => bytes.toString('base64url');
const randomToken = (): string => base64Url(randomBytes(32));

const parseCookies = (request: IncomingMessage): Map<string, string> => {
  const cookies = new Map<string, string>();
  const header = request.headers.cookie;
  if (header === undefined) return cookies;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index > 0) cookies.set(part.slice(0, index).trim(), part.slice(index + 1).trim());
  }
  return cookies;
};

const setCookie = (
  response: ServerResponse,
  name: string,
  value: string,
  maxAgeSeconds: number,
): void => {
  const cookie = `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
  const existing = response.getHeader('Set-Cookie');
  response.setHeader(
    'Set-Cookie',
    existing === undefined
      ? cookie
      : [...(Array.isArray(existing) ? existing : [String(existing)]), cookie],
  );
};

const clearCookie = (response: ServerResponse, name: string): void => {
  setCookie(response, name, '', 0);
};

export const getSessionUser = (request: IncomingMessage): SessionUser | null => {
  const token = parseCookies(request).get(SESSION_COOKIE);
  if (token === undefined) return null;
  const session = sessions.get(token);
  if (session === undefined) return null;
  if (session.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session.user;
};

const discover = async (issuer: string): Promise<DiscoveryDocument> => {
  if (discoveryCache?.issuer === issuer) return discoveryCache.document;
  const response = await fetch(`${issuer.replace(/\/$/u, '')}/.well-known/openid-configuration`);
  if (!response.ok) throw new Error(`OIDC discovery failed (${response.status})`);
  const document = (await response.json()) as DiscoveryDocument;
  discoveryCache = { issuer, document };
  return document;
};

const getOidcSettings = async (): Promise<OidcSettings | undefined> =>
  (await readConfiguration()).settings.oidc;

const originOf = (request: IncomingMessage): string =>
  `http://${request.headers.host ?? 'localhost'}`;

const redirect = (response: ServerResponse, location: string): void => {
  response.writeHead(302, { Location: location });
  response.end();
};

/** GET /auth/login — start the authorization code flow (PKCE, server-side). */
export const handleLogin = async (
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> => {
  const settings = await getOidcSettings();
  if (settings === undefined) {
    response.writeHead(404, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'OIDC is not configured on the server' }));
    return;
  }
  const document = await discover(settings.issuer);
  const verifier = randomToken();
  const state = randomToken();
  const nonce = randomToken();
  const challenge = createHash('sha256').update(verifier).digest('base64url');

  setCookie(response, VERIFIER_COOKIE, verifier, FLOW_TTL_SECONDS);
  setCookie(response, STATE_COOKIE, state, FLOW_TTL_SECONDS);
  setCookie(response, NONCE_COOKIE, nonce, FLOW_TTL_SECONDS);

  const parameters = new URLSearchParams({
    client_id: settings.clientId,
    redirect_uri: `${originOf(request)}/auth/callback`,
    response_type: 'code',
    scope: settings.scope,
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  redirect(response, `${document.authorization_endpoint}?${parameters.toString()}`);
};

/** GET /auth/callback — exchange the code server-side, then set the session cookie. */
export const handleCallback = async (
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> => {
  const settings = await getOidcSettings();
  const fail = (message: string): void => {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(`Login failed: ${message}`);
  };
  if (settings === undefined) return fail('OIDC is not configured on the server');

  const url = new URL(request.url ?? '/', originOf(request));
  const errorParameter = url.searchParams.get('error');
  if (errorParameter !== null) return fail(errorParameter);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(request);
  const verifier = cookies.get(VERIFIER_COOKIE);
  if (code === null || verifier === undefined || state !== cookies.get(STATE_COOKIE)) {
    return fail('invalid callback (missing code or state mismatch)');
  }

  const document = await discover(settings.issuer);
  const tokenResponse = await fetch(document.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${originOf(request)}/auth/callback`,
      client_id: settings.clientId,
      code_verifier: verifier,
      ...(settings.clientSecret !== undefined
        ? { client_secret: settings.clientSecret }
        : {}),
    }),
  });
  if (!tokenResponse.ok) {
    const detail = await tokenResponse.text();
    console.error(
      `[oidc] token exchange failed (${tokenResponse.status}): ${detail} ` +
        `(clientId=${settings.clientId}, secretPresent=${settings.clientSecret !== undefined})`,
    );
    return fail(`token exchange failed (${tokenResponse.status}): ${detail.slice(0, 300)}`);
  }
  const tokens = (await tokenResponse.json()) as {
    access_token: string;
    expires_in?: number;
  };

  let user: SessionUser = { subject: 'unknown' };
  if (document.userinfo_endpoint !== undefined) {
    const userResponse = await fetch(document.userinfo_endpoint, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!userResponse.ok) return fail(`userinfo failed (${userResponse.status})`);
    const info = (await userResponse.json()) as {
      sub: string;
      name?: string;
      email?: string;
      picture?: string;
    };
    user = { subject: info.sub, name: info.name, email: info.email, picture: info.picture };
  }

  const sessionToken = randomToken();
  sessions.set(sessionToken, {
    user,
    expiresAt: Date.now() + (tokens.expires_in ?? 3600) * 1000,
  });
  setCookie(response, SESSION_COOKIE, sessionToken, SESSION_TTL_MS);
  clearCookie(response, VERIFIER_COOKIE);
  clearCookie(response, STATE_COOKIE);
  clearCookie(response, NONCE_COOKIE);
  redirect(response, '/');
};

/** POST /auth/logout — clear the session; returns the IdP end-session URL when available. */
export const handleLogout = async (
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> => {
  const token = parseCookies(request).get(SESSION_COOKIE);
  if (token !== undefined) sessions.delete(token);
  clearCookie(response, SESSION_COOKIE);

  let endSessionUrl: string | null = null;
  try {
    const settings = await getOidcSettings();
    if (settings !== undefined) {
      const document = await discover(settings.issuer);
      if (document.end_session_endpoint !== undefined) {
        const parameters = new URLSearchParams({
          post_logout_redirect_uri: originOf(request),
          client_id: settings.clientId,
        });
        endSessionUrl = `${document.end_session_endpoint}?${parameters.toString()}`;
      }
    }
  } catch {
    endSessionUrl = null;
  }

  response.writeHead(200, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ endSessionUrl }));
};
