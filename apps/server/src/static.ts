import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

/** Directory containing the compiled web app (apps/web/dist by default). */
export const getWebDistPath = (): string =>
  process.env['WEB_DIST_PATH'] !== undefined
    ? resolve(process.env['WEB_DIST_PATH'])
    : fileURLToPath(new URL('../../web/dist', import.meta.url));

const isFile = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
};

const sendFile = (
  response: ServerResponse,
  path: string,
  method: string | undefined,
): void => {
  const extension = extname(path).toLowerCase();
  response.writeHead(200, {
    'Content-Type': MIME_TYPES[extension] ?? 'application/octet-stream',
    'Cache-Control':
      path.includes('/assets/') && extension !== '.html'
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
  });
  if (method === 'HEAD') {
    response.end();
    return;
  }
  createReadStream(path).pipe(response);
};

/**
 * Serve the compiled web app, with SPA fallback: unknown extension-less
 * GET routes return index.html so client-side routing can take over.
 * Returns false when no file (and no fallback) applies.
 */
export const serveStaticApp = async (
  request: IncomingMessage,
  response: ServerResponse,
): Promise<boolean> => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;

  const distPath = getWebDistPath();
  const indexPath = join(distPath, 'index.html');
  if (!(await isFile(indexPath))) {
    if (request.method === 'GET') {
      response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(
        'The web app has not been built yet. Run `npm run build --workspace=@aminnairi/launcher-web` ' +
          '(or `npm run build` at the repository root), then reload.',
      );
    } else {
      response.writeHead(503);
      response.end();
    }
    return true;
  }

  const url = new URL(request.url ?? '/', 'http://localhost');
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Bad request');
    return true;
  }

  // Resolve inside distPath only (guard against ../ traversal).
  const relative = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const candidate = join(distPath, relative === '.' ? 'index.html' : relative);
  if (!candidate.startsWith(distPath)) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Forbidden');
    return true;
  }

  if (await isFile(candidate)) {
    sendFile(response, candidate, request.method);
    return true;
  }

  // SPA fallback: extension-less routes serve index.html.
  if (extname(pathname) === '') {
    sendFile(response, indexPath, request.method);
    return true;
  }

  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end('Not found');
  return true;
};
