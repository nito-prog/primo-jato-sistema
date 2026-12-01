import { NextFunction, Request, Response } from 'express';
import { createHash } from 'crypto';
type Entry = { expiresAt: number; value: unknown };
const cache = new Map<string, Entry>();
const MAX_ENTRIES = 500;

export function shortCache(seconds = 30) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || req.headers['cache-control']?.includes('no-cache')) return next();
    const authScope = createHash('sha256').update(req.headers.authorization ?? 'public').digest('hex').slice(0, 16);
    const key = `${authScope}:${req.originalUrl}`;
    const hit = cache.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      res.setHeader('X-Cache', 'HIT');
      res.json(hit.value);
      return;
    }
    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
        cache.set(key, { expiresAt: Date.now() + seconds * 1000, value: body });
      }
      res.setHeader('X-Cache', 'MISS');
      return originalJson(body);
    }) as Response['json'];
    next();
  };
}

export function invalidateCache(_req: Request, _res: Response, next: NextFunction) {
  cache.clear();
  next();
}
