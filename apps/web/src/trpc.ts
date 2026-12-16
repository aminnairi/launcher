import { createTRPCClient, httpBatchLink } from '@trpc/client';
import type { AppRouter } from '@aminnairi/launcher-server/router';

export const trpc = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      // Relative URL: the server serves the app and tRPC on the same origin.
      url: '/trpc',
    }),
  ],
});
