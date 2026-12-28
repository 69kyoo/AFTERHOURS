import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { matchMaker } from 'colyseus';
import { ROOM } from '../shared/protocol.ts';
import { ApiError, type Store, type User } from './db.ts';

/** Small fixed-window limiter for the endpoints that create accounts or test passwords. */
function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; t: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now(), k = req.ip ?? '?';
    let h = hits.get(k);
    if (!h || now - h.t > windowMs) hits.set(k, (h = { n: 0, t: now }));
    if (hits.size > 5000) for (const [i, v] of hits) if (now - v.t > windowMs) hits.delete(i);
    if (++h.n > max) { res.status(429).json({ error: 'Too many attempts, wait a minute' }); return; }
    next();
  };
}

export function mountApi(app: Express, store: Store, opts: { authLimit?: number } = {}) {
  const origins = (process.env.CLIENT_ORIGINS ?? '').split(',').filter(Boolean), dev = process.env.NODE_ENV !== 'production';
  // Colyseus answers preflights itself and by default echoes any origin, so the allow-list has to be installed there.
  const ctl = matchMaker.controller; (ctl as any).DEFAULT_CORS_HEADERS = {};
  ctl.getCorsHeaders = (headers: Headers) => {
    const o = headers.get('origin');
    if (!o || !(origins.includes(o) || (dev && /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(o)))) return { Vary: 'Origin' } as any;
    return { 'Access-Control-Allow-Origin': o, Vary: 'Origin', 'Access-Control-Allow-Headers': 'content-type, authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE' } as any;
  };
  app.use('/api', (req, res, next) => {
    if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
    next();
  }, express.json({ limit: '32kb' }));

  const bearer = (req: Request) => (req.headers.authorization ?? '').replace(/^Bearer /, '');
  const profile = (u: User) => ({ user: u, garage: store.garage(u.id), saved: store.saved(u.id) });
  const h = (fn: (req: Request, res: Response) => unknown) => async (req: Request, res: Response) => {
    try { res.json((await fn(req, res)) ?? { ok: true }); } catch (e) {
      if (e instanceof ApiError) res.status(e.status).json({ error: e.message }); else { console.error('[api]', e); res.status(500).json({ error: 'Server error' }); }
    }
  };
  const authed = (fn: (u: User, req: Request) => unknown) => h((req) => { const u = store.byToken(bearer(req)); if (!u) throw new ApiError(401, 'Not signed in'); return fn(u, req); });
  const strict = limiter(opts.authLimit ?? 20, 60_000);

  app.get('/api/health', h(() => ({ ok: true })));
  app.get('/api/rooms', h(async () => (await matchMaker.query({ name: ROOM })).map((r) => ({ id: r.roomId, clients: r.clients, max: r.maxClients }))));
  app.post('/api/guest', strict, h(() => { const u = store.guest(); return { token: store.issueToken(u.id), ...profile(u) }; }));
  app.post('/api/register', strict, h(async (req) => { const u = await store.register(req.body?.name, req.body?.password); return { token: store.issueToken(u.id), ...profile(u) }; }));
  app.post('/api/login', strict, h(async (req) => { const u = await store.login(req.body?.name, req.body?.password); return { token: store.issueToken(u.id), ...profile(u) }; }));
  app.post('/api/claim', strict, authed(async (u, req) => profile(await store.claim(u.id, req.body?.name, req.body?.password))));
  app.post('/api/logout', authed((_u, req) => store.revoke(bearer(req))));
  app.get('/api/me', authed((u) => profile(u)));
  app.put('/api/look', authed((u, req) => ({ look: store.setLook(u.id, req.body) })));
  app.put('/api/car', authed((u, req) => store.selectCar(u.id, req.body?.car)));
  app.put('/api/garage', authed((u, req) => ({ build: store.setGarage(u.id, req.body) })));
  app.post('/api/builds', authed((u, req) => store.saveBuild(u.id, req.body)));
  app.delete('/api/builds/:id', authed((u, req) => { if (!store.deleteBuild(u.id, Number(req.params.id))) throw new ApiError(404, 'No such build'); }));
  app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found' }); });
  app.use('/api', (_e: unknown, _req: Request, res: Response, _n: NextFunction) => { res.status(400).json({ error: 'Bad request' }); });
}
