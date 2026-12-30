import { create } from 'zustand';
import type { Volumes } from '../audio/AudioSystem.ts';

export type Tier = 'low' | 'medium' | 'high';
export interface Preset { scale: number; msaa: number; bloom: boolean; mirror: boolean; particles: number; view: number; detail: number; trees: number; heads: number; voices: number; carLod: number }
export const PRESETS: Record<Tier, Preset> = {
  low: { scale: 0.55, msaa: 0, bloom: true, mirror: false, particles: 0.35, view: 300, detail: 80, trees: 0.7, heads: 2, voices: 3, carLod: 0.55 },
  medium: { scale: 0.75, msaa: 2, bloom: true, mirror: true, particles: 0.7, view: 420, detail: 120, trees: 0.9, heads: 3, voices: 5, carLod: 0.8 },
  high: { scale: 1, msaa: 4, bloom: true, mirror: true, particles: 1, view: 520, detail: 150, trees: 1, heads: 4, voices: 6, carLod: 1 },
};
export const ACTIONS = {
  throttle: ['Accelerate / walk forward', 'KeyW'], brake: ['Brake / reverse / walk back', 'KeyS'], left: ['Steer left', 'KeyA'], right: ['Steer right', 'KeyD'],
  handbrake: ['Handbrake / jump', 'Space'], nitro: ['Nitro / run', 'ShiftLeft'], use: ['Get in / get out', 'KeyE'], rev: ['Rev engine', 'KeyR'], purge: ['Purge nitrous', 'KeyF'],
  camera: ['Change camera', 'KeyC'], launch: ['Launch control (hold, release)', 'KeyG'], horn: ['Horn', 'KeyH'], lights: ['Headlights', 'KeyL'], reset: ['Put car back on the road', 'Backspace'], shop: ['Enter tuning shop', 'KeyV'], open: ['Open doors, bonnet and boot', 'KeyO'],
  emote1: ['Wave', 'Digit1'], emote2: ['Hype', 'Digit2'], emote3: ['Point', 'Digit3'], emote4: ['Dance', 'Digit4'], emote5: ['Respect', 'Digit5'],
  players: ['Player list', 'Tab'], photo: ['Photo mode', 'KeyP'], shot: ['Save screenshot', 'F2'], perf: ['Performance overlay', 'F3'], music: ['Next track', 'KeyM'], pause: ['Pause', 'Escape'],
} as const;
export type Action = keyof typeof ACTIONS;
export type Bindings = Record<Action, string>;
export const defaultBindings = () => Object.fromEntries(Object.entries(ACTIONS).map(([k, v]) => [k, v[1]])) as Bindings;

export interface Settings { quality: Tier | 'auto'; auto: Tier; resolution: number; mirror: 'preset' | 'on' | 'off'; bloom: boolean; ghost: boolean; crt: boolean; fov: number; shake: number; /** How much the camera reacts to a loud engine, 0..1. */ revCam: number; speedBlur: number; crashCam: boolean; kmh: boolean; names: boolean; perf: boolean; track: number; vol: Volumes; keys: Bindings; server: string }
const KEY = 'afterhours.settings';
/** Players who ask their system for less motion start with a steady camera. They can still turn it up. */
const CALM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEF = (): Settings => ({ quality: 'auto', auto: 'medium', resolution: 1, mirror: 'preset', bloom: true, ghost: false, crt: false, fov: 64, shake: CALM ? 0 : 0.7, revCam: CALM ? 0 : 1, speedBlur: 0.7, crashCam: true, kmh: true, names: true, perf: false, track: 1, vol: { master: 0.8, engine: 0.9, effects: 0.9, ambience: 0.6, music: 0.3 }, keys: defaultBindings(), server: '' });
function load(): Settings { const d = DEF(); try { const r = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { ...d, ...r, vol: { ...d.vol, ...r.vol }, keys: { ...d.keys, ...r.keys } }; } catch { return d; } }
export const useSettings = create<Settings & { set: (p: Partial<Settings>) => void; reset: () => void }>((set) => ({ ...load(), set: (p) => set(p), reset: () => set({ ...DEF(), auto: useSettings.getState().auto }) }));
useSettings.subscribe((s) => { try { const { set: _s, reset: _r, ...d } = s; localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ } });
export const tierOf = (s: Settings): Tier => (s.quality === 'auto' ? s.auto : s.quality);
export const keyName = (c: string) => (({ Space: 'Space', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', Escape: 'Esc', Backspace: 'Backspace', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }) as Record<string, string>)[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
