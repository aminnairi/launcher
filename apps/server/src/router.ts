import { readFile, writeFile } from 'node:fs/promises';
import { TRPCError, initTRPC } from '@trpc/server';
import { z } from 'zod';
import {
  ConfigurationError,
  getAuthSettings,
  getConfigurationPath,
  readConfiguration,
  settingsUpdateSchema,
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
        if (inputData.weather !== undefined) mergedSettings['weather'] = inputData.weather;
        if (inputData.clocks !== undefined) mergedSettings['clocks'] = inputData.clocks;
        if (inputData.applications !== undefined) {
          raw['applications'] = inputData.applications;
        }
        // `auth` / `oidc` in the file are left untouched on purpose.

        const next = { ...raw, settings: mergedSettings };
        try {
          await writeFile(path, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
        } catch (cause) {
          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: `Could not write the configuration file at ${path}: ${
              cause instanceof Error ? cause.message : String(cause)
            }`,
            cause,
          });
        }
        return { ok: true as const, config: await readSanitizedConfiguration() };
        },
      ),
  }),
});

export type AppRouter = typeof appRouter;
