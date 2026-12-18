import { readFile, writeFile } from 'node:fs/promises';
import { TRPCError, initTRPC } from '@trpc/server';
import { z } from 'zod';
import {
  ConfigurationError,
  clockSchema,
  formatConfigurationErrors,
  getAuthSettings,
  getConfigurationPath,
  readConfiguration,
  settingsUpdateSchema,
  weatherSettingsSchema,
  type Configuration,
  type SettingsFieldErrors,
} from './config.ts';
import type { SessionUser } from './auth.ts';

const t = initTRPC.context<{ user: SessionUser | null }>().create();

/** Strip every secret from settings before sending them to the browser. */
const toPublicConfiguration = (configuration: Configuration): Configuration => {
  const auth = getAuthSettings(configuration.settings);
  const publicAuth =
    auth === undefined
      ? undefined
      : auth.type === 'oidc'
        ? {
            type: 'oidc' as const,
            issuer: auth.issuer,
            redirectUri: auth.redirectUri,
            clientId: auth.clientId,
            scope: auth.scope,
            label: auth.label,
          }
        : { type: 'local' as const, email: auth.email };

  return {
    ...configuration,
    settings: {
      ...configuration.settings,
      auth: publicAuth,
      oidc: undefined,
    },
  } as Configuration;
};

type MutationResult =
  | { ok: true; config: Configuration }
  | { ok: false; detail: string };

const readRawConfiguration = async (): Promise<Record<string, unknown>> => {
  const path = getConfigurationPath();
  try {
    return JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
  } catch (cause) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: `Could not read the configuration file at ${path}: ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
      cause,
    });
  }
};

const writeErrorMessage = (path: string, cause: unknown): string => {
  const base = `Could not write the configuration file at ${path}: ${
    cause instanceof Error ? cause.message : String(cause)
  }`;
  const code = cause instanceof Error && 'code' in cause ? String((cause as { code?: unknown }).code) : '';
  // EROFS is the classic symptom of a `:ro` bind mount (the documented
  // compose/docker-run examples used to mount config.json read-only).
  return code === 'EROFS' || code === 'EACCES' || code === 'EPERM'
    ? `${base}. The configuration file is not writable from this container — mount it read-write (remove the ':ro' options from its volume mount) so settings changes can be persisted.`
    : base;
};

const writeRawConfiguration = async (raw: Record<string, unknown>): Promise<void> => {
  const path = getConfigurationPath();
  try {
    await writeFile(path, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
  } catch (cause) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: writeErrorMessage(path, cause),
      cause,
    });
  }
};

const settingsRecordOf = (raw: Record<string, unknown>): Record<string, unknown> => {
  const existing = raw['settings'];
  const settings = typeof existing === 'object' && existing !== null
    ? (existing as Record<string, unknown>)
    : {};
  raw['settings'] = settings;
  return settings;
};

const readSanitizedConfiguration = async (): Promise<Configuration> => {
  try {
    return toPublicConfiguration(await readConfiguration());
  } catch (error) {
    if (error instanceof ConfigurationError) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: error.message,
        cause: error,
      });
    }
    throw error;
  }
};

export const appRouter = t.router({
  configuration: t.procedure.query(async (): Promise<Configuration> =>
    readSanitizedConfiguration(),
  ),
  auth: t.router({
    me: t.procedure.query(({ ctx }) => ctx.user),
  }),
  settings: t.router({
    /**
     * Live-update editable settings (search engine, background, weather,
     * clocks) and persist them to config.json. Authentication settings
     * are intentionally not part of the input schema (strict object):
     * auth can only be changed on the server via config/env.
     */
    update: t.procedure
      .input(z.unknown())
      .mutation(
        async ({
          input,
        }): Promise<
          | { ok: true; config: Configuration }
          | { ok: false; fieldErrors: SettingsFieldErrors }
        > => {
          const parsedInput = settingsUpdateSchema.safeParse(input);
          if (!parsedInput.success) {
            const fieldErrors: SettingsFieldErrors = {};
            for (const issue of parsedInput.error.issues) {
              const field = issue.path.join('.') as keyof SettingsFieldErrors;
              fieldErrors[field] ??= issue.message;
            }
            return { ok: false as const, fieldErrors };
          }
          const inputData = parsedInput.data;
        const path = getConfigurationPath();
        let raw: Record<string, unknown>;
        try {
          raw = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
        } catch (cause) {
          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: `Could not read the configuration file at ${path}: ${
              cause instanceof Error ? cause.message : String(cause)
            }`,
            cause,
          });
        }

        const currentSettings =
          typeof raw['settings'] === 'object' && raw['settings'] !== null
            ? (raw['settings'] as Record<string, unknown>)
            : {};
        // Only merge the editable sections that were actually provided.
        const mergedSettings: Record<string, unknown> = { ...currentSettings };
        if (inputData.searchEngine !== undefined) mergedSettings['searchEngine'] = inputData.searchEngine;
        if (inputData.background !== undefined) {
          const currentBackground =
            typeof currentSettings['background'] === 'object' &&
            currentSettings['background'] !== null
              ? (currentSettings['background'] as Record<string, unknown>)
              : {};
          mergedSettings['background'] = {
            ...currentBackground,
            ...inputData.background,
            ...(inputData.background.image === null ? { image: undefined } : {}),
          };
          if (mergedSettings['background'] !== null &&
              typeof mergedSettings['background'] === 'object' &&
              (mergedSettings['background'] as Record<string, unknown>)['image'] === undefined) {
            delete (mergedSettings['background'] as Record<string, unknown>)['image'];
          }
        }
        if (inputData.topbar !== undefined) {
          const currentTopbar =
            typeof currentSettings['topbar'] === 'object' && currentSettings['topbar'] !== null
              ? (currentSettings['topbar'] as Record<string, unknown>)
              : {};
          mergedSettings['topbar'] = { ...currentTopbar, ...inputData.topbar };
        }
        if (inputData.weather !== undefined) mergedSettings['weather'] = inputData.weather;
        if (inputData.clocks !== undefined) mergedSettings['clocks'] = inputData.clocks;
        if (inputData.applications !== undefined) {
          raw['applications'] = inputData.applications;
        }
        // `auth` / `oidc` in the file are left untouched on purpose.

        const next = { ...raw, settings: mergedSettings };
        await writeRawConfiguration(next);
        return { ok: true as const, config: await readSanitizedConfiguration() };
        },
      ),
    /**
     * Append one world clock (used by the clocks drawer's Add button).
     * Validates with the same schema as the config file; failures return
     * detailed per-property error lines.
     */
    addClock: t.procedure
      .input(z.unknown())
      .mutation(async ({ input }): Promise<MutationResult> => {
        const parsed = clockSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, detail: formatConfigurationErrors(parsed.error).join('\n') };
        }
        const raw = await readRawConfiguration();
        const settings = settingsRecordOf(raw);
        const clocks = Array.isArray(settings['clocks']) ? settings['clocks'] : [];
        clocks.push(parsed.data);
        settings['clocks'] = clocks;
        await writeRawConfiguration(raw);
        return { ok: true, config: await readSanitizedConfiguration() };
      }),
    /** Remove the world clock at `index` (clocks drawer's delete icon). */
    removeClock: t.procedure
      .input(z.unknown())
      .mutation(async ({ input }): Promise<MutationResult> => {
        const parsed = z.object({ index: z.number().int().min(0) }).strict().safeParse(input);
        if (!parsed.success) {
          return { ok: false, detail: formatConfigurationErrors(parsed.error).join('\n') };
        }
        const raw = await readRawConfiguration();
        const settings = settingsRecordOf(raw);
        const clocks = Array.isArray(settings['clocks']) ? settings['clocks'] : [];
        if (parsed.data.index >= clocks.length) {
          return {
            ok: false,
            detail: `Error on property "index": no clock at index ${parsed.data.index} (only ${clocks.length} configured).`,
          };
        }
        clocks.splice(parsed.data.index, 1);
        settings['clocks'] = clocks;
        await writeRawConfiguration(raw);
        return { ok: true, config: await readSanitizedConfiguration() };
      }),
    /**
     * Append one weather location (used by the weather drawer's
     * Add-location button). A single-object `weather` in the file is
     * normalized to an array first.
     */
    addWeatherLocation: t.procedure
      .input(z.unknown())
      .mutation(async ({ input }): Promise<MutationResult> => {
        const parsed = weatherSettingsSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, detail: formatConfigurationErrors(parsed.error).join('\n') };
        }
        const raw = await readRawConfiguration();
        const settings = settingsRecordOf(raw);
        const existing = settings['weather'];
        const locations = Array.isArray(existing)
          ? existing
          : typeof existing === 'object' && existing !== null
            ? [existing]
            : [];
        locations.push(parsed.data);
        settings['weather'] = locations;
        await writeRawConfiguration(raw);
        return { ok: true, config: await readSanitizedConfiguration() };
      }),
    /** Remove the weather location at `index` in settings.weather
     *  (the weather drawer's Remove button). A single-object `weather`
     *  in the file is treated as a one-element list. */
    removeWeatherLocation: t.procedure
      .input(z.unknown())
      .mutation(async ({ input }): Promise<MutationResult> => {
        const parsed = z.object({ index: z.number().int().min(0) }).strict().safeParse(input);
        if (!parsed.success) {
          return { ok: false, detail: formatConfigurationErrors(parsed.error).join('\n') };
        }
        const raw = await readRawConfiguration();
        const settings = settingsRecordOf(raw);
        const existing = settings['weather'];
        const locations = Array.isArray(existing)
          ? existing
          : typeof existing === 'object' && existing !== null
            ? [existing]
            : [];
        if (parsed.data.index >= locations.length) {
          return {
            ok: false,
            detail: `Error on property "index": no weather location at index ${parsed.data.index} (only ${locations.length} configured).`,
          };
        }
        locations.splice(parsed.data.index, 1);
        settings['weather'] = locations;
        await writeRawConfiguration(raw);
        return { ok: true, config: await readSanitizedConfiguration() };
      }),
  }),
});

export type AppRouter = typeof appRouter;
