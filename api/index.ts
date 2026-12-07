import 'dotenv/config';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../server/app.ts';

const app = createApiApp();

function normalizeVercelApiUrl(rawUrl: string | undefined): string {
  const input = rawUrl || '/api';
  try {
    const parsed = new URL(input, 'http://localhost');
    const routeParam = parsed.searchParams.get('__route');
    if (routeParam !== null) {
      parsed.searchParams.delete('__route');
      const cleanedRoute = routeParam.replace(/^\/+/, '');
      const remainingQuery = parsed.searchParams.toString();
      return `/api/${cleanedRoute}${remainingQuery ? `?${remainingQuery}` : ''}`;
    }
    if (!parsed.pathname.startsWith('/api')) {
      const cleanedPath = parsed.pathname.replace(/^\/+/, '');
      return `/api/${cleanedPath}${parsed.search}`;
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return input.startsWith('/api') ? input : `/api/${input.replace(/^\/+/, '')}`;
  }
}

export default function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  req.url = normalizeVercelApiUrl(req.url);

  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    res.once('finish', done);
    res.once('close', done);
    res.once('error', done);

    app(req as never, res as never, () => {
      if (!res.writableEnded) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: `API endpoint not found: ${req.url}` }));
      }
      done();
    });
  });
}
