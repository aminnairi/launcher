import { TRPCError, initTRPC } from '@trpc/server';
import { ConfigurationError, readConfiguration, type Configuration } from './config.ts';
import type { SessionUser } from './auth.ts';

const t = initTRPC.context<{ user: SessionUser | null }>().create();

export const appRouter = t.router({
  configuration: t.procedure.query(async (): Promise<Configuration> => {
    try {
      const configuration = await readConfiguration();
      // Never expose the client secret to the browser: OIDC runs server-side.
      return {
        ...configuration,
        settings: {
          ...configuration.settings,
          oidc:
            configuration.settings.oidc === undefined
              ? undefined
              : {
                  issuer: configuration.settings.oidc.issuer,
                  clientId: configuration.settings.oidc.clientId,
                  scope: configuration.settings.oidc.scope,
                  label: configuration.settings.oidc.label,
                },
        },
      } as Configuration;
    } catch (error) {
      if (error instanceof ConfigurationError) {
        // Surface the detailed, descriptive validation errors to the client.
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: error.message, cause: error });
      }
      throw error;
    }
  }),
  auth: t.router({
    me: t.procedure.query(({ ctx }) => ctx.user),
  }),
});

export type AppRouter = typeof appRouter;
