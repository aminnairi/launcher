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
    'settings.weather.label: required display name for the weather location, e.g. "Paris". Must not be empty.',
  'settings.clocks[].name':
    'settings.clocks[].name: display name of a world clock shown in the clocks drawer, e.g. "Paris".',
  'settings.clocks[].timeZone':
    'settings.clocks[].timeZone: IANA timezone id of a world clock, e.g. "Europe/Paris", "Asia/Tokyo", "Africa/Tunis".',
  'settings.auth.local.email':
    'settings.auth.email (type "local"): the login email address. Must be a valid email.',
  'settings.auth.local.password':
    'settings.auth.password (type "local"): the login password. Stored server-side only, never sent to the browser.',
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
  'settings.topbar.weather':
    'settings.topbar.*: boolean flags for top-bar elements (weather, clocks, calendar, online, battery, theme). Omit a flag or set true to show it, false to hide it. Hiding an element never disables its keyboard shortcut.',
  'settings.searchEngine':
    'settings.searchEngine: URL template opened (in a new tab) when Enter is pressed in the search bar and no app matches. It must contain the placeholder {query}, e.g. "https://www.google.com/search?q={query}".',
} as const;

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
  applications: z.array(appEntrySchema, {
    message: 'a folder must contain a nested "applications" array of { name, icon, url } objects',
  }),
});

// A grid entry is either a single app or a folder grouping several apps.
// Folder is tried first so entries with a nested "applications" array parse as folders.
export const entrySchema = z.union([folderEntrySchema, appEntrySchema]);

const isValidTimeZone = (timeZone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
};

export const clockSchema = z.object({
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

export const weatherSettingsSchema = z.object({
  latitude: z
    .number({ message: 'weather latitude must be a number' })
    .min(-90, 'weather latitude must be between -90 and 90')
    .max(90, 'weather latitude must be between -90 and 90'),
  longitude: z
    .number({ message: 'weather longitude must be a number' })
    .min(-180, 'weather longitude must be between -180 and 180')
    .max(180, 'weather longitude must be between -180 and 180'),
  label: z
    .string({ message: 'weather label must be a string' })
    .trim()
    .min(1, 'weather label must not be empty'),
});

const oidcSettingsSchema = z.object({
  issuer: urlSchema('settings.oidc.issuer'),
  redirectUri: urlSchema('settings.oidc.redirectUri'),
  clientId: z
    .string({ message: 'settings.oidc.clientId must be a string' })
    .trim()
    .min(1, 'settings.oidc.clientId must not be empty'),
  clientSecret: z.string().trim().min(1).optional(),
  scope: z.string().trim().min(1),
  label: z.string().trim().min(1),
});

const oidcAuthSchema = oidcSettingsSchema.extend({
  type: z.literal('oidc'),
});

const localAuthSchema = z.object({
  type: z.literal('local'),
  email: z.email({ message: 'settings.auth.email must be a valid email address' }),
  password: z
    .string({ message: 'settings.auth.password must be a string' })
    .min(1, 'settings.auth.password must not be empty'),
});

/** Authentication settings: exactly one of OIDC or local email/password. */
export const authSettingsSchema = z.discriminatedUnion('type', [
  oidcAuthSchema,
  localAuthSchema,
]);

// No default values anywhere in settings: every field must be explicit in config.json.
export const configurationSchema = z.object({
  settings: z.object({
    // Optional authentication (OIDC or local). Legacy `oidc` is still accepted.
    auth: authSettingsSchema.optional(),
    oidc: oidcSettingsSchema.optional(),
    searchEngine: searchEngineSchema,
    // One location object or several; always normalized to an array.
    weather: z
      .union([weatherSettingsSchema, z.array(weatherSettingsSchema).min(1)])
      .transform((value) => (Array.isArray(value) ? value : [value])),
    // World clocks are defined here (settings), never added from the UI.
    clocks: z.array(clockSchema),
    // Top-bar icon visibility. Every flag is optional: omitted means
    // shown (the client treats undefined as true).
    topbar: z
      .object({
        weather: z.boolean({ message: 'settings.topbar.weather must be a boolean' }).optional(),
        clocks: z.boolean({ message: 'settings.topbar.clocks must be a boolean' }).optional(),
        calendar: z.boolean({ message: 'settings.topbar.calendar must be a boolean' }).optional(),
        online: z.boolean({ message: 'settings.topbar.online must be a boolean' }).optional(),
        battery: z.boolean({ message: 'settings.topbar.battery must be a boolean' }).optional(),
        theme: z.boolean({ message: 'settings.topbar.theme must be a boolean' }).optional(),
      })
      .optional(),
    background: z.object({
      // Optional custom background image URL; when omitted a random
      // Unsplash mountain photo is used.
      image: urlSchema('background.image').optional(),
      // Apply a blur over the background image.
      blur: z.boolean(),
    }),
  }),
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
export type AuthConfiguration = Configuration['settings']['auth'];

/**
 * Settings the in-app Settings screen may change. Deliberately excludes
 * authentication (`auth`/`oidc`): auth can only be configured via the
 * config file / environment on the server, never from the client.
 * Strict: unknown keys (including any auth attempt) are rejected.
 */
export const settingsUpdateSchema = z.strictObject({
  searchEngine: searchEngineSchema.optional(),
  background: z
    .strictObject({
      image: urlSchema('background.image').nullable().optional(),
      blur: z.boolean().optional(),
    })
    .optional(),
  weather: z.array(weatherSettingsSchema).min(1).optional(),
  clocks: z.array(clockSchema).optional(),
  topbar: z
    .strictObject({
      weather: z.boolean().optional(),
      clocks: z.boolean().optional(),
      calendar: z.boolean().optional(),
      online: z.boolean().optional(),
      battery: z.boolean().optional(),
      theme: z.boolean().optional(),
    })
    .optional(),
  applications: z.array(entrySchema).optional(),
});
export type SettingsUpdate = z.infer<typeof settingsUpdateSchema>;

/**
 * Exact settings fields that can fail validation on update, as dotted paths.
 * Template-literal index segments keep per-row fields (weather/clocks) type-safe.
 */
export type SettingsField =
  | 'topbar'
  | 'topbar.weather'
  | 'topbar.clocks'
  | 'topbar.calendar'
  | 'topbar.online'
  | 'topbar.battery'
  | 'topbar.theme'
  | 'searchEngine'
  | 'background'
  | 'background.image'
  | 'background.blur'
  | 'weather'
  | `weather.${number}.latitude`
  | `weather.${number}.longitude`
  | `weather.${number}.label`
  | 'clocks'
  | `clocks.${number}.name`
  | `clocks.${number}.timeZone`
  | 'applications'
  | `applications.${number}.name`
  | `applications.${number}.icon`
  | `applications.${number}.url`
  | `applications.${number}.applications`
  | `applications.${number}.applications.${number}.name`
  | `applications.${number}.applications.${number}.icon`
  | `applications.${number}.applications.${number}.url`;

/** Map of exact field path -> validation message, shared server <-> client. */
export type SettingsFieldErrors = Partial<Record<SettingsField, string>>;

/** Effective auth settings: explicit `auth`, or legacy `oidc` normalized to type "oidc". */
export const getAuthSettings = (
  settings: Configuration['settings'],
): AuthConfiguration => settings.auth ?? (settings.oidc !== undefined ? { ...settings.oidc, type: 'oidc' as const } : undefined);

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
    // path is [..., 'weather', index, field]
    if (path[3] === 'latitude') return 'settings.weather.latitude';
    if (path[3] === 'longitude') return 'settings.weather.longitude';
    return 'settings.weather.label';
  }
  if (path[0] === 'settings' && path[1] === 'auth') {
    const field = path[2];
    if (field === 'email') return 'settings.auth.local.email';
    if (field === 'password') return 'settings.auth.local.password';
    if (field === 'issuer' || field === 'redirectUri' || field === 'clientId' || field === 'clientSecret' || field === 'scope' || field === 'label') {
      return `settings.oidc.${field}`;
    }
    return 'settings.oidc.issuer';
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
  if (path[0] === 'settings' && path[1] === 'topbar') return 'settings.topbar.weather';
  if (path[0] === 'settings' && path[1] === 'searchEngine') return 'settings.searchEngine';
  if (path[0] === 'applications') return 'applications';
  return 'root';
};

/**
 * Locate a Zod issue path in plain language, e.g.
 * `property "url", in item at index 2 of "applications"` or
 * `property "icon", in item at index 0 of "applications" in item at index 1 of "applications"`
 * (outermost container last, reading from the failing property outward).
 */
const describeIssueLocation = (path: ReadonlyArray<string | number | symbol>): string => {
  if (path.length === 0) return 'at the root of the configuration';
  const containers: Array<string> = [];
  let property: string | undefined;
  for (let i = 0; i < path.length; i += 1) {
    const segment = path[i];
    if (typeof segment === 'number') {
      containers.push(`item at index ${segment}`);
    } else if (typeof path[i + 1] === 'number') {
      containers.push(`"${String(segment)}"`);
      // The following index is consumed as this segment's item index on
      // the next iteration, rendered together below.
      containers[containers.length - 1] = `item at index ${String(path[i + 1])} of "${String(segment)}"`;
      i += 1;
    } else if (i === path.length - 1) {
      property = String(segment);
    } else {
      containers.push(`"${String(segment)}"`);
    }
  }
  const location = [...containers].reverse().map((c) => `in ${c}`).join(' ');
  return property !== undefined
    ? `on property "${property}"${location !== '' ? `, ${location}` : ''}`
    : `on ${location}`;
};

/**
 * Format Zod issues as detailed lines:
 * `Error on property "url", in item at index 2 of "applications": <message>`
 * followed by the field description. Used for config-file errors and
 * for validation failures returned by the settings routes.
 */
export const formatConfigurationErrors = (error: z.ZodError): Array<string> =>
  error.issues.map((issue) => {
    const description = FIELD_DESCRIPTIONS[describePath(issue.path)];
    return `Error ${describeIssueLocation(issue.path)}: ${issue.message}\n  → ${description}`;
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
      const current = getAuthSettings(result.data.settings);
      const currentOidc = current?.type === 'oidc' ? current : undefined;
      const overridden = {
        type: 'oidc' as const,
        issuer: envIssuer ?? currentOidc?.issuer ?? '',
        redirectUri: process.env['OIDC_REDIRECT_URI'] ?? currentOidc?.redirectUri ?? '',
        clientId: envClientId ?? currentOidc?.clientId ?? '',
        ...((process.env['OIDC_CLIENT_SECRET'] ?? currentOidc?.clientSecret) !== undefined
          ? { clientSecret: process.env['OIDC_CLIENT_SECRET'] ?? currentOidc?.clientSecret }
          : {}),
        scope: process.env['OIDC_SCOPE'] ?? currentOidc?.scope ?? '',
        label: process.env['OIDC_LABEL'] ?? currentOidc?.label ?? '',
      };
      const reparsed = configurationSchema.safeParse({
        ...result.data,
        settings: { ...result.data.settings, auth: overridden },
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
