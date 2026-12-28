import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { sanitizeBuild, showBuild, type VehicleBuild } from '../shared/build.ts';
import { CAR_IDS, type CarId } from '../shared/cars.ts';
import { cleanUsername, defaultCharacter, sanitizeCharacter, type Character } from '../shared/character.ts';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const SESSION_MS = 90 * 864e5;
export const MAX_SAVED = 24;

export interface User { id: number; name: string; guest: boolean; rep: number; car: CarId; look: Character; bestDrift: number }
export interface SavedBuild { id: number; build: VehicleBuild }
export class ApiError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }

/** SQLite persistence using Node's built-in driver. Everything read back is re-sanitised, so old rows survive schema changes. */
export class Store {
  private db: DatabaseSync;
  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, salt BLOB, hash BLOB, rep INTEGER NOT NULL DEFAULT 0, best_drift INTEGER NOT NULL DEFAULT 0, car TEXT NOT NULL, look TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS garage (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, car TEXT NOT NULL, build TEXT NOT NULL, PRIMARY KEY (user_id, car));
      CREATE TABLE IF NOT EXISTS saved (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, build TEXT NOT NULL, updated INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS saved_user ON saved(user_id);`);
    this.db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    // Vehicles added in an update appear in every existing garage.
    const add = this.db.prepare('INSERT OR IGNORE INTO garage (user_id, car, build) SELECT id, ?, ? FROM users'); for (const c of CAR_IDS) add.run(c, JSON.stringify(showBuild(c)));
  }
  close() { this.db.close(); }

  private row(r: any): User { return { id: r.id, name: r.name, guest: !r.hash, rep: r.rep, bestDrift: r.best_drift, car: CAR_IDS.includes(r.car) ? r.car : 'kitsune', look: sanitizeCharacter(JSON.parse(r.look)) }; }
  private create(name: string, salt: Buffer | null, hash: Buffer | null): User {
    let id: number;
    try {
      id = Number(this.db.prepare('INSERT INTO users (name, salt, hash, car, look, created) VALUES (?,?,?,?,?,?)').run(name, salt, hash, 'kitsune', JSON.stringify(defaultCharacter()), Date.now()).lastInsertRowid);
    } catch (e) { if (String(e).includes('UNIQUE')) throw new ApiError(409, 'That name is taken'); throw e; }
    // Everyone owns the full starting roster; ownership is still recorded per user so it can become unlockable later.
    const ins = this.db.prepare('INSERT INTO garage (user_id, car, build) VALUES (?,?,?)');
    for (const c of CAR_IDS) ins.run(id, c, JSON.stringify(showBuild(c)));
    return this.user(id)!;
  }
  private static check(name: unknown, password: unknown) {
    const n = cleanUsername(name);
    if (n.length < 3) throw new ApiError(400, 'Name needs 3-16 letters or numbers');
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw new ApiError(400, 'Password needs at least 8 characters');
    return [n, password] as const;
  }
  async register(name: unknown, password: unknown) {
    const [n, pw] = Store.check(name, password), salt = randomBytes(16);
    return this.create(n, salt, await scryptAsync(pw, salt, 32));
  }
  /** Turns a guest profile into a real account without losing any progress. */
  async claim(userId: number, name: unknown, password: unknown) {
    const [n, pw] = Store.check(name, password), salt = randomBytes(16), hash = await scryptAsync(pw, salt, 32);
    try {
      if (!this.db.prepare('UPDATE users SET name=?, salt=?, hash=? WHERE id=? AND hash IS NULL').run(n, salt, hash, userId).changes) throw new ApiError(409, 'Already registered');
    } catch (e) { if (String(e).includes('UNIQUE')) throw new ApiError(409, 'That name is taken'); throw e; }
    return this.user(userId)!;
  }
  async login(name: unknown, password: unknown) {
    const r: any = this.db.prepare('SELECT * FROM users WHERE name = ?').get(cleanUsername(name));
    // Always do the hashing work so response time does not reveal which names exist.
    const h = await scryptAsync(typeof password === 'string' ? password.slice(0, 128) : '', r?.salt ? Buffer.from(r.salt) : Buffer.alloc(16), 32);
    if (!r?.hash || !timingSafeEqual(h, Buffer.from(r.hash))) throw new ApiError(401, 'Wrong name or password');
    return this.row(r);
  }
  guest(): User {
    for (;;) try { return this.create('Racer' + (1000 + Math.floor(Math.random() * 899999)), null, null); } catch (e) { if (!(e instanceof ApiError)) throw e; }
  }
  issueToken(userId: number) {
    const t = randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(sha(t), userId, Date.now() + SESSION_MS);
    return t;
  }
  revoke(token: string) { this.db.prepare('DELETE FROM sessions WHERE token = ?').run(sha(token)); }
  byToken(token: unknown): User | null {
    if (typeof token !== 'string' || token.length > 100) return null;
    const r: any = this.db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?').get(sha(token), Date.now());
    return r ? this.row(r) : null;
  }
  user(id: number): User | null { const r = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id); return r ? this.row(r) : null; }

  garage(id: number): Record<string, VehicleBuild> {
    const o: Record<string, VehicleBuild> = {};
    for (const r of this.db.prepare('SELECT car, build FROM garage WHERE user_id = ?').all(id) as any[]) o[r.car] = { ...sanitizeBuild(JSON.parse(r.build), r.car), car: r.car };
    return o;
  }
  activeBuild(u: User) { return this.garage(u.id)[u.car] ?? showBuild(u.car); }
  setGarage(id: number, raw: unknown): VehicleBuild {
    const b = sanitizeBuild(raw);
    if (!this.db.prepare('UPDATE garage SET build = ? WHERE user_id = ? AND car = ?').run(JSON.stringify(b), id, b.car).changes) throw new ApiError(403, 'You do not own that car');
    return b;
  }
  selectCar(id: number, car: unknown) {
    if (!this.db.prepare('SELECT 1 FROM garage WHERE user_id = ? AND car = ?').get(id, String(car))) throw new ApiError(403, 'You do not own that car');
    this.db.prepare('UPDATE users SET car = ? WHERE id = ?').run(String(car), id);
  }
  setLook(id: number, raw: unknown) { const l = sanitizeCharacter(raw); this.db.prepare('UPDATE users SET look = ? WHERE id = ?').run(JSON.stringify(l), id); return l; }
  addRep(id: number, points: number, best: number) { this.db.prepare('UPDATE users SET rep = rep + ?, best_drift = MAX(best_drift, ?) WHERE id = ?').run(Math.max(0, Math.round(points)), Math.round(best), id); }

  saved(id: number): SavedBuild[] { return (this.db.prepare('SELECT id, build FROM saved WHERE user_id = ? ORDER BY updated DESC').all(id) as any[]).map((r) => ({ id: r.id, build: sanitizeBuild(JSON.parse(r.build)) })); }
  saveBuild(id: number, raw: unknown): SavedBuild {
    if ((this.db.prepare('SELECT COUNT(*) n FROM saved WHERE user_id = ?').get(id) as any).n >= MAX_SAVED) throw new ApiError(400, `Build slots full (${MAX_SAVED})`);
    const build = sanitizeBuild(raw);
    return { id: Number(this.db.prepare('INSERT INTO saved (user_id, build, updated) VALUES (?,?,?)').run(id, JSON.stringify(build), Date.now()).lastInsertRowid), build };
  }
  deleteBuild(id: number, buildId: number) { return this.db.prepare('DELETE FROM saved WHERE id = ? AND user_id = ?').run(buildId, id).changes > 0; }
}
