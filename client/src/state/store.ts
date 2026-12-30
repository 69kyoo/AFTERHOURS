import { create } from 'zustand';
import type { VehicleBuild } from '@shared/build.ts';
import type { CarId } from '@shared/cars.ts';
import type { Character } from '@shared/character.ts';

export type Screen = 'loading' | 'title' | 'menu' | 'garage' | 'tune' | 'driver' | 'settings' | 'credits' | 'account' | 'rooms' | 'play' | 'pause' | 'photo';
export interface User { id: number; name: string; guest: boolean; rep: number; best: number; car: CarId; look: Character }
export interface Profile { user: User; garage: Record<CarId, VehicleBuild>; saved: { id: number; build: VehicleBuild }[] }
export interface Row { sid: string; id: number; name: string; level: number; rep: number; car: CarId; online: boolean; ping: number; me: boolean }
export interface Note { key: number; text: string; tone: 'info' | 'good' | 'bad' }
interface App {
  screen: Screen; /** Where Back goes: the main menu or a paused session. */ inWorld: boolean; load: { k: number; label: string }; fatal: string;
  net: 'offline' | 'idle' | 'joining' | 'online' | 'reconnecting'; profile: Profile | null; players: Row[]; notes: Note[]; roomId: string; tuneTab: string; playersOpen: boolean; audioNote: string; /** a crash is being filmed: bars on, gauges off */ cine: boolean; /** which tuning camera is live, or '' when it follows the part being edited */ view: string; /** Doors, bonnet and boot of the player's car: PANEL bits. */ open: number; /** See through the bodywork while tuning what is under it. */ xray: boolean;
  set: (p: Partial<App>) => void; note: (text: string, tone?: Note['tone']) => void;
}
let nk = 0;
export const useApp = create<App>((set, get) => ({
  screen: 'loading', inWorld: false, load: { k: 0, label: 'STARTING' }, fatal: '', net: 'idle', profile: null, players: [], notes: [], roomId: '', tuneTab: 'BODY', playersOpen: false, audioNote: '', cine: false, view: '', open: 0, xray: true,
  set: (p) => set(p),
  note: (text, tone = 'info') => { const key = ++nk; set({ notes: [...get().notes.slice(-4), { key, text, tone }] }); setTimeout(() => set({ notes: get().notes.filter((n) => n.key !== key) }), 5200); },
}));
export const app = () => useApp.getState();
