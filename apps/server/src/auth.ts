import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAuthSettings, readConfiguration, type Configuration } from './config.ts';

type OidcSettings = Extract<NonNullable<Configuration['settings']['auth']>, { type: 'oidc' }>;
type LocalAuthSettings = Extract<
  NonNullable<Configuration['settings']['auth']>,
  { type: 'local' }
>;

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

const getOidcSettings = async (): Promise<OidcSettings | undefined> => {
  const auth = getAuthSettings((await readConfiguration()).settings);
  return auth?.type === 'oidc' ? auth : undefined;
};

const getLocalAuthSettings = async (): Promise<LocalAuthSettings | undefined> => {
  const auth = getAuthSettings((await readConfiguration()).settings);
  return auth?.type === 'local' ? auth : undefined;
};

/** Create a session for a user and set the httpOnly cookie. */
const startSession = (response: ServerResponse, user: SessionUser, ttlMs = SESSION_TTL_MS): void => {
  const token = randomToken();
  sessions.set(token, { user, expiresAt: Date.now() + ttlMs });
  setCookie(response, SESSION_COOKIE, token, Math.floor(ttlMs / 1000));
};

const originOf = (request: IncomingMessage): string =>
  `http://${request.headers.host ?? 'localhost'}`;

const redirect = (response: ServerResponse, location: string): void => {
  response.writeHead(302, { Location: location });
  response.end();
};

/** GET /auth/login — start the authorization code flow (PKCE, server-side). */
export const handleLogin = async (
  _request: IncomingMessage,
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
    // Used verbatim: the configured redirectUri already includes the protocol.
    redirect_uri: settings.redirectUri,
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
      // Used verbatim: the configured redirectUri already includes the protocol.
    redirect_uri: settings.redirectUri,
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

  startSession(response, user, (tokens.expires_in ?? 3600) * 1000);
  clearCookie(response, VERIFIER_COOKIE);
  clearCookie(response, STATE_COOKIE);
  clearCookie(response, NONCE_COOKIE);
  redirect(response, '/');
};

/** POST /auth/logout — clear the local session only.
 * The client then returns to the app's own login page; it deliberately does
 * not redirect to the provider's end-session endpoint. */
export const handleLogout = async (
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> => {
  const token = parseCookies(request).get(SESSION_COOKIE);
  if (token !== undefined) sessions.delete(token);
  clearCookie(response, SESSION_COOKIE);
  response.writeHead(200, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ endSessionUrl: null }));
};

/** POST /auth/local-login — verify email/password against settings.auth (type "local"). */
export const handleLocalLogin = async (
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> => {
  const fail = (status: number, message: string): void => {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: message }));
  };

  let body = '';
  for await (const chunk of request) body += String(chunk);
  let parsed: { email?: unknown; password?: unknown };
  try {
    parsed = JSON.parse(body) as { email?: unknown; password?: unknown };
  } catch {
    return fail(400, 'Invalid JSON body');
  }
  const email = typeof parsed.email === 'string' ? parsed.email.trim().toLowerCase() : '';
  const password = typeof parsed.password === 'string' ? parsed.password : '';

  const auth = await getLocalAuthSettings();
  if (auth === undefined) return fail(404, 'Local authentication is not configured');
  if (email === '' || password === '') return fail(400, 'Email and password are required');

  const hash = (value: string): Buffer => createHash('sha256').update(value).digest();
  const emailOk = timingSafeEqual(hash(email), hash(auth.email.trim().toLowerCase()));
  const passwordOk = timingSafeEqual(hash(password), hash(auth.password));
  if (!emailOk || !passwordOk) return fail(401, 'Invalid email or password');

  startSession(response, { subject: email, email });
  response.writeHead(200, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ ok: true }));
};
