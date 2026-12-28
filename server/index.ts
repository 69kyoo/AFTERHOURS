import { Encoder } from '@colyseus/schema';
import RAPIER from '@dimforge/rapier3d-compat';
import { defineRoom, defineServer } from 'colyseus';
import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOM } from '../shared/protocol.ts';
import { mountApi } from './api.ts';
import { Store } from './db.ts';
import { StreetRoom } from './room.ts';

Encoder.BUFFER_SIZE = 128 * 1024; // sixteen players' builds and outfits outgrow the 8 KB default

export async function startServer(port: number, dbFile: string, opts: { authLimit?: number } = {}) {
  await RAPIER.init();
  const store = (StreetRoom.store = new Store(dbFile));
  const server = defineServer({
    rooms: { [ROOM]: defineRoom(StreetRoom) },
    express: (app) => {
      if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
      mountApi(app as any, store, opts);
      const dist = resolve(import.meta.dirname, '../dist');
      if (existsSync(dist)) { app.use('/assets', express.static(dist + '/assets', { immutable: true, maxAge: '1y' })); app.use(express.static(dist)); }
    },
  });
  await server.listen(port);
  return { server, store };
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const port = Number(process.env.PORT ?? 2567);
  await startServer(port, process.env.DB_FILE ?? resolve(import.meta.dirname, '../data/afterhours.db'));
  console.log(`AFTERHOURS server on http://localhost:${port}`);
}
