import { sanitizeBuild, showBuild, type VehicleBuild } from '@shared/build.ts';
import { CAR_IDS, type CarId } from '@shared/cars.ts';
import { defaultCharacter, sanitizeCharacter, type Character } from '@shared/character.ts';
import type { Profile } from '../state/store.ts';

const dev = ['5173', '4173'].includes(location.port);
/** An empty VITE_SERVER means the site is hosted without a game server (GitHub Pages): single-player, and no requests are sent. */
export const SERVER = (import.meta.env.VITE_SERVER as string | undefined) ?? (dev ? `${location.protocol}//${location.hostname}:2567` : location.origin);
const TOKEN = 'afterhours.token', LOCAL = 'afterhours.offline';
export class HttpError extends Error { constructor(readonly status: number, m: string) { super(m); } }
/** Thin client for the account and garage endpoints. Everything it sends is validated again on the server. */
export const api = {
  get token() { try { return localStorage.getItem(TOKEN) ?? ''; } catch { return ''; } },
  setToken(t: string) { try { if (t) localStorage.setItem(TOKEN, t); else localStorage.removeItem(TOKEN); } catch { /* private mode: session only */ } },
  async call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    if (!SERVER) throw new HttpError(0, 'This site has no game server');
    let r: Response; try { r = await fetch(`${SERVER}/api/${path}`, { method, signal: AbortSignal.timeout(6000), headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(api.token ? { authorization: `Bearer ${api.token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); } catch { throw new HttpError(0, 'Server unreachable'); }
    const j = await r.json().catch(() => null); if (!r.ok || !j) throw new HttpError(r.ok ? 0 : r.status, j?.error ?? 'Server unreachable'); return j as T;
  },
  async login(path: 'guest' | 'login' | 'register', body?: unknown): Promise<Profile> { const { token, ...p } = await api.call<Profile & { token: string }>('POST', path, body ?? {}); api.setToken(token); return p; },
};
/** Used only when no server answers. Lives in this browser and never mixes with the online account. */
export function offlineProfile(): Profile {
  let r: any = {}; try { r = JSON.parse(localStorage.getItem(LOCAL) ?? '{}'); } catch { /* start fresh */ }
  const garage = Object.fromEntries(CAR_IDS.map((c) => [c, r.garage?.[c] ? sanitizeBuild(r.garage[c], c) : showBuild(c)])) as Record<CarId, VehicleBuild>;
  return { user: { id: 0, name: 'OFFLINE', guest: true, rep: Number(r.user?.rep) || 0, best: Number(r.user?.best) || 0, car: CAR_IDS.includes(r.user?.car) ? r.user.car : 'raijin', look: r.user?.look ? sanitizeCharacter(r.user.look) : ({ ...defaultCharacter() } as Character) }, garage, saved: Array.isArray(r.saved) ? r.saved.slice(0, 24).map((s: any, i: number) => ({ id: i + 1, build: sanitizeBuild(s.build) })) : [] };
}
export const storeOffline = (p: Profile) => { try { localStorage.setItem(LOCAL, JSON.stringify(p)); } catch { /* private mode */ } };
