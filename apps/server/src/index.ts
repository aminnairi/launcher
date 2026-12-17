import { createServer } from 'node:http';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { appRouter } from './router.ts';
import { ConfigurationError, readConfiguration } from './config.ts';
import { serveStaticApp } from './static.ts';
import { getSessionUser, handleCallback, handleLocalLogin, handleLogin, handleLogout } from './auth.ts';

const port = Number(process.env['PORT'] ?? 8000);
const host = process.env['HOST'] ?? '0.0.0.0';

// Validate the configuration eagerly so mismatches are reported at startup too.
try {
  const configuration = await readConfiguration();
  console.log(`Configuration loaded: ${configuration.applications.length} application(s).`);
} catch (error) {
  console.error(error instanceof ConfigurationError ? error.message : error);
  console.error('The server will keep running; /trpc/configuration will keep reporting this error.');
}

const server = createServer((request, response) => {
  void (async () => {
    const origin = request.headers.origin;
    response.setHeader('Access-Control-Allow-Origin', origin ?? '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'content-type');

    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      response.end();
      return;
    }

    // Server-side OIDC flow (login/callback/logout), before SPA/tRPC handling.
    if (request.url?.startsWith('/auth/login')) {
      await handleLogin(request, response);
      return;
    }
    if (request.url?.startsWith('/auth/callback')) {
      await handleCallback(request, response);
      return;
    }
    if (request.url?.startsWith('/auth/local-login') && request.method === 'POST') {
      await handleLocalLogin(request, response);
      return;
    }
    if (request.url?.startsWith('/auth/logout') && request.method === 'POST') {
      await handleLogout(request, response);
      return;
    }

    if (!request.url?.startsWith('/trpc')) {
      // Everything else is the compiled web app (SPA static files + fallback).
      const served = await serveStaticApp(request, response);
      if (!served) {
        response.writeHead(404, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ error: 'Not found.' }));
      }
      return;
    }

    const url = new URL(request.url, `http://${request.headers.host ?? 'localhost'}`);
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (typeof value === 'string') headers.set(name, value);
      else if (Array.isArray(value)) headers.set(name, value.join(', '));
    }
    const fetchRequest = new Request(url, {
      method: request.method ?? 'GET',
      headers,
      ...(request.method === 'GET' || request.method === 'HEAD'
        ? {}
        : { body: await new Promise<Buffer>((resolveBody, reject) => {
            const chunks: Array<Buffer> = [];
            request.on('data', (chunk: Buffer) => chunks.push(chunk));
            request.on('end', () => resolveBody(Buffer.concat(chunks)));
            request.on('error', reject);
          }) }),
    });

    const fetchResponse = await fetchRequestHandler({
      endpoint: '/trpc',
      req: fetchRequest,
      router: appRouter,
      createContext: () => ({ user: getSessionUser(request) }),
    });

    response.writeHead(fetchResponse.status, Object.fromEntries(fetchResponse.headers));
    response.end(Buffer.from(await fetchResponse.arrayBuffer()));
  })().catch((error: unknown) => {
    console.error(error);
    if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'Internal server error' }));
  });
});

server.listen(port, host, () => {
  console.log(`launcher server listening on http://${host}:${port}/ (tRPC under /trpc)`);
});
