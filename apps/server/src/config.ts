import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';

/** Human-readable description of every field, shown when validation fails. */
export const FIELD_DESCRIPTIONS = {
  root: 'The root of the configuration file. It must be a JSON object.',
  applications:
    'applications: an array (possibly empty) of applications to display in the launcher grid.',
  'applications[].name':
    'applications[].name: the display name of the application. A non-empty string, e.g. "Visual Studio Code".',
  'applications[].icon':
    'applications[].icon: the absolute http(s) URL of the icon image to display, e.g. "https://www.google.com/s2/favicons?domain=example.com&sz=128".',
  'applications[].url':
    'applications[].url: the absolute URL opened when the application is clicked, e.g. "https://example.com". It must start with http:// or https://.',
  'applications[].applications':
    'applications[].applications: for a folder, a nested array of applications ({ name, icon, url }) grouped inside it. A folder entry has "type": "folder", "name", and this array instead of a "url". Folders contain apps only — they cannot be nested (one level deep maximum).',
  'settings.background.image':
    'settings.background.image: optional http(s) URL of a background image. When omitted, a random Unsplash mountain photo is used.',
  'settings.background.blur':
    'settings.background.blur: boolean — when true, the background image is blurred behind the app.',
  'settings.weather.latitude':
    'settings.weather.latitude: latitude (-90 to 90) of the location whose weather is shown, e.g. 48.8566 for Paris. Defaults to Paris.',
  'settings.weather.longitude':
    'settings.weather.longitude: longitude (-180 to 180) of the location whose weather is shown, e.g. 2.3522 for Paris. Defaults to Paris.',
  'settings.weather.label':
    'settings.weather.label: optional display name for the weather location, e.g. "Paris".',
  'settings.clocks[].name':
    'settings.clocks[].name: display name of a world clock shown in the clocks drawer, e.g. "Paris".',
  'settings.clocks[].timeZone':
    'settings.clocks[].timeZone: IANA timezone id of a world clock, e.g. "Europe/Paris", "Asia/Tokyo", "Africa/Tunis".',
  'settings.oidc.issuer':
    'settings.oidc.issuer: base URL of the OpenID Connect provider (IdP), e.g. "https://accounts.google.com" or your own Keycloak/Authentik issuer. Must be a valid http(s) URL. Omit settings.oidc to disable login.',
  'settings.oidc.redirectUri':
    'settings.oidc.redirectUri: the full OAuth redirect URI registered with the provider, INCLUDING the protocol, e.g. "http://localhost:8000/auth/callback". It is used verbatim (the server does not add a protocol or path).',
  'settings.oidc.clientId':
    'settings.oidc.clientId: the OAuth2/OIDC client id registered with the provider for this app.',
  'settings.oidc.clientSecret':
    'settings.oidc.clientSecret: optional client secret sent at the token endpoint (client_secret_post). Only for confidential clients / testing (e.g. oidcmock.dev default "test-client-secret"); public PKCE clients normally omit it.',
  'settings.oidc.scope':
    'settings.oidc.scope: optional space-separated OIDC scopes requested at login. Defaults to "openid profile email".',
  'settings.oidc.label':
    'settings.oidc.label: optional label shown on the login button, e.g. "Sign in". Defaults to "Sign in".',
  'settings.searchEngine':
    'settings.searchEngine: URL template opened (in a new tab) when Enter is pressed in the search bar and no app matches. It must contain the placeholder {query}, e.g. "https://www.google.com/search?q={query}".',
} as const;

export const DEFAULT_SEARCH_ENGINE = 'https://www.google.com/search?q={query}';

const searchEngineSchema = z
  .string({ message: 'settings.searchEngine must be a string URL template' })
  .trim()
  .refine((value) => value.includes('{query}'), {
    message: 'settings.searchEngine must contain the {query} placeholder',
  })
  .refine(
    (value) => {
      try {
        const url = new URL(value.replace('{query}', 'test'));
        return url.protocol === 'http:' || url.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'settings.searchEngine must be a valid http(s) URL template' },
  );

const nameSchema = z
  .string({ message: 'name must be a string' })
  .trim()
  .min(1, 'name must not be empty');

const urlSchema = (field: string) =>
  z
    .string({ message: `${field} must be a string` })
    .trim()
    .pipe(
      z.url({
        protocol: /^https?$/,
        message: `${field} must be a valid absolute http:// or https:// URL`,
      }),
    );

// Icons are always URLs (real icon images), never built-in icon names.
const iconSchema = urlSchema('icon');

// Apps inside a folder use this schema: they cannot themselves be folders,
// so folders are exactly one level deep.
const appEntrySchema = z.object({
  type: z.literal('app', {
    message: 'type must be "app": folders cannot be nested inside a folder (only one level deep)',
  }).default('app'),
  name: nameSchema,
  icon: iconSchema,
  url: urlSchema('url'),
});

const folderEntrySchema = z.object({
  type: z.literal('folder'),
  name: nameSchema,
  icon: iconSchema.default('https://www.google.com/s2/favicons?domain=example.com&sz=128'),
  applications: z.array(appEntrySchema, {
    message: 'a folder must contain a nested "applications" array of { name, icon, url } objects',
  }),
});

// A grid entry is either a single app or a folder grouping several apps.
// Folder is tried first so entries with a nested "applications" array parse as folders.
const entrySchema = z.union([folderEntrySchema, appEntrySchema]);

const isValidTimeZone = (timeZone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
};

const clockSchema = z.object({
  name: z
    .string({ message: 'clock name must be a string' })
    .trim()
    .min(1, 'clock name must not be empty'),
  timeZone: z
    .string({ message: 'clock timeZone must be a string' })
    .trim()
    .refine(isValidTimeZone, {
      message: 'clock timeZone must be a valid IANA timezone id, e.g. "Europe/Paris"',
    }),
});

export const DEFAULT_CLOCKS = [
  { name: 'Paris', timeZone: 'Europe/Paris' },
  { name: 'Tokyo', timeZone: 'Asia/Tokyo' },
  { name: 'Tunisia', timeZone: 'Africa/Tunis' },
] as const;

const weatherSettingsSchema = z.object({
  latitude: z
    .number({ message: 'weather latitude must be a number' })
    .min(-90, 'weather latitude must be between -90 and 90')
    .max(90, 'weather latitude must be between -90 and 90')
    .prefault(48.8566),
  longitude: z
    .number({ message: 'weather longitude must be a number' })
    .min(-180, 'weather longitude must be between -180 and 180')
    .max(180, 'weather longitude must be between -180 and 180')
    .prefault(2.3522),
  label: z.string({ message: 'weather label must be a string' }).trim().min(1).optional(),
});

const oidcSettingsSchema = z.object({
  issuer: urlSchema('settings.oidc.issuer'),
  redirectUri: urlSchema('settings.oidc.redirectUri'),
  clientId: z
    .string({ message: 'settings.oidc.clientId must be a string' })
    .trim()
    .min(1, 'settings.oidc.clientId must not be empty'),
  clientSecret: z.string().trim().min(1).optional(),
  scope: z.string().trim().min(1).prefault('openid profile email'),
  label: z.string().trim().min(1).prefault('Sign in'),
});

export const configurationSchema = z.object({
  settings: z
    .object({
      // Optional OIDC registration; absent means login is disabled (no button shown).
      oidc: oidcSettingsSchema.optional(),
      searchEngine: searchEngineSchema.default(DEFAULT_SEARCH_ENGINE),
      // One location object or several; always normalized to an array.
      weather: z
        .union([weatherSettingsSchema, z.array(weatherSettingsSchema).min(1)])
        .transform((value) => (Array.isArray(value) ? value : [value]))
        .prefault({}),
      // World clocks are defined here (settings), never added from the UI.
      clocks: z.array(clockSchema).prefault([...DEFAULT_CLOCKS]),
      background: z
        .object({
          // Optional custom background image URL; when omitted a random
          // Unsplash mountain photo is used.
          image: urlSchema('background.image').optional(),
          // Apply a blur over the background image when true.
          blur: z.boolean().default(false),
        })
        .prefault({}),
    })
    .prefault({}),
  applications: z.array(entrySchema, {
    message:
      'applications must be an array of { name, icon, url } apps or { type: "folder", name, applications: [...] } folders',
  }),
});

export type Configuration = z.infer<typeof configurationSchema>;
export type ApplicationConfiguration = Extract<
  Configuration['applications'][number],
  { type: 'app' }
>;
export type FolderConfiguration = Extract<
  Configuration['applications'][number],
  { type: 'folder' }
>;
export type EntryConfiguration = Configuration['applications'][number];

export class ConfigurationError extends Error {
  readonly errors: ReadonlyArray<string>;

  constructor(message: string, errors: ReadonlyArray<string> = []) {
    super(message);
    this.name = 'ConfigurationError';
    this.errors = errors;
  }
}

const describePath = (path: ReadonlyArray<PropertyKey>): keyof typeof FIELD_DESCRIPTIONS => {
  if (path.length === 0) return 'root';
  if (path[0] === 'applications' && path.length > 1) {
    // Nested inside a folder: applications.<i>.applications.<j>.<field>
    if (path[2] === 'applications') {
      const field = path[4];
      if (field === 'name' || field === 'icon' || field === 'url') return `applications[].${field}`;
      return 'applications[].applications';
    }
    const field = path[2];
    if (field === 'name' || field === 'icon' || field === 'url') return `applications[].${field}`;
    if (field === 'applications') return 'applications[].applications';
  }
  if (path[0] === 'settings' && path[1] === 'weather') {
    if (path[2] === 'latitude') return 'settings.weather.latitude';
    if (path[2] === 'longitude') return 'settings.weather.longitude';
    return 'settings.weather.label';
  }
  if (path[0] === 'settings' && path[1] === 'oidc') {
    const field = path[2];
    if (field === 'issuer' || field === 'redirectUri' || field === 'clientId' || field === 'clientSecret' || field === 'scope' || field === 'label') {
      return `settings.oidc.${field}`;
    }
    return 'settings.oidc.issuer';
  }
  if (path[0] === 'settings' && path[1] === 'clocks') {
    return path[3] === 'timeZone' ? 'settings.clocks[].timeZone' : 'settings.clocks[].name';
  }
  if (path[0] === 'settings' && path[1] === 'background') {
    return path[2] === 'blur' ? 'settings.background.blur' : 'settings.background.image';
  }
  if (path[0] === 'settings' && path[1] === 'searchEngine') return 'settings.searchEngine';
  if (path[0] === 'applications') return 'applications';
  return 'root';
};

/** Format Zod issues as readable lines, each followed by the field description. */
export const formatConfigurationErrors = (error: z.ZodError): Array<string> =>
  error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '(root)';
    return `${path}: ${issue.message}\n  → ${FIELD_DESCRIPTIONS[describePath(issue.path)]}`;
  });

export const getConfigurationPath = (): string =>
  resolve(process.env['CONFIG_PATH'] ?? resolve(process.cwd(), 'config.json'));

/**
 * Read, parse and validate the JSON configuration file.
 * The file is re-read on every call so edits are picked up without a restart.
 */
export const readConfiguration = async (
  path: string = getConfigurationPath(),
): Promise<Configuration> => {
  let raw: string;
  try {
    raw = await readFile(path, 'utf8');
  } catch (cause) {
    throw new ConfigurationError(
      `Could not read the configuration file at ${path}. ` +
        'Create it (see the example in config.example.json) or set the CONFIG_PATH environment variable.',
      [cause instanceof Error ? cause.message : String(cause)],
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (cause) {
    throw new ConfigurationError(
      `The configuration file at ${path} is not valid JSON: ${cause instanceof Error ? cause.message : String(cause)}`,
    );
  }

  // Explicit one-level-deep guard: a folder's nested entries must be apps,
  // never folders themselves. Checked on the raw JSON so the error is clear
  // (a plain union mismatch would only report "Invalid input").
  if (typeof parsed === 'object' && parsed !== null && 'applications' in parsed) {
    const entries: unknown = (parsed as { applications: unknown }).applications;
    if (Array.isArray(entries)) {
      const nestedErrors: Array<string> = [];
      entries.forEach((entry, folderIndex) => {
        if (typeof entry !== 'object' || entry === null || !('applications' in entry)) return;
        const nested: unknown = (entry as { applications: unknown }).applications;
        if (!Array.isArray(nested)) return;
        nested.forEach((child, childIndex) => {
          if (
            typeof child === 'object' &&
            child !== null &&
            (('type' in child &&
              (child as { type: unknown }).type === 'folder') ||
              'applications' in child)
          ) {
            nestedErrors.push(
              `applications.${folderIndex}.applications.${childIndex}: folders cannot be nested inside a folder (only one level deep)`,
            );
          }
        });
      });
      if (nestedErrors.length > 0) {
        throw new ConfigurationError(
          `The configuration file at ${path} does not match the expected schema:\n${nestedErrors.join('\n')}`,
          nestedErrors,
        );
      }
    }
  }

  const result = configurationSchema.safeParse(parsed);
  if (result.success) {
    // Environment overrides (useful in containers): OIDC_ISSUER / OIDC_CLIENT_ID /
    // OIDC_CLIENT_SECRET / OIDC_SCOPE / OIDC_LABEL replace the file configuration.
    const envIssuer = process.env['OIDC_ISSUER'];
    const envClientId = process.env['OIDC_CLIENT_ID'];
    if (envIssuer !== undefined || envClientId !== undefined) {
      const current = result.data.settings.oidc;
      const overridden = {
        issuer: envIssuer ?? current?.issuer ?? '',
        redirectUri: process.env['OIDC_REDIRECT_URI'] ?? current?.redirectUri ?? '',
        clientId: envClientId ?? current?.clientId ?? '',
        ...((process.env['OIDC_CLIENT_SECRET'] ?? current?.clientSecret) !== undefined
          ? { clientSecret: process.env['OIDC_CLIENT_SECRET'] ?? current?.clientSecret }
          : {}),
        scope: process.env['OIDC_SCOPE'] ?? current?.scope ?? 'openid profile email',
        label: process.env['OIDC_LABEL'] ?? current?.label ?? 'Sign in',
      };
      const reparsed = configurationSchema.safeParse({
        ...result.data,
        settings: { ...result.data.settings, oidc: overridden },
      });
      if (!reparsed.success) {
        const errors = formatConfigurationErrors(reparsed.error);
        throw new ConfigurationError(
          `OIDC environment configuration is invalid:\n${errors.join('\n')}`,
          errors,
        );
      }
      return reparsed.data;
    }
    return result.data;
  }
  const errors = formatConfigurationErrors(result.error);
  throw new ConfigurationError(
    `The configuration file at ${path} does not match the expected schema:\n${errors.join('\n')}`,
    errors,
  );
};
