import { clamp } from '@shared/math.ts';
import { BTN, type Input } from '@shared/sim/input.ts';
import { useSettings, type Action } from '../state/settings.ts';

/** Turns keyboard, mouse and gamepad into one Input. Game code only ever asks about actions, never about keys. */
export class Controls {
  private down = new Set<string>(); private taps = new Set<Action>(); private byKey = new Map<string, Action[]>(); private padWas = 0;
  lightsOff = false; /** PANEL bits. */ open = 0; dragX = 0; dragY = 0; wheel = 0; /** set while menus own the keyboard */ blocked = true; dragging = false; onAction: (a: Action) => void = () => {}; onFirst: () => void = () => {};
  constructor(private el: HTMLElement) {
    const map = () => { this.byKey.clear(); for (const [a, k] of Object.entries(useSettings.getState().keys)) this.byKey.set(k, [...(this.byKey.get(k) ?? []), a as Action]); }; map(); useSettings.subscribe((s, p) => { if (s.keys !== p.keys) map(); });
    addEventListener('keydown', (e) => { this.onFirst(); const t = e.target as HTMLElement; if (t.closest?.('input[type=text],input[type=password],[data-capture]')) return; const as = this.byKey.get(e.code); if (!as) return; if (!this.blocked || as.some((a) => a === 'perf' || a === 'shot')) e.preventDefault(); if (!e.repeat) { this.down.add(e.code); for (const a of as) { if (!this.blocked) this.taps.add(a); this.onAction(a); } } });
    addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => this.clear()); addEventListener('pointerdown', () => this.onFirst());
    el.addEventListener('pointerdown', (e) => { this.dragging = true; el.setPointerCapture(e.pointerId); }); el.addEventListener('pointerup', () => (this.dragging = false)); el.addEventListener('pointercancel', () => (this.dragging = false));
    el.addEventListener('pointermove', (e) => { if (this.dragging || document.pointerLockElement === el) { this.dragX += e.movementX; this.dragY += e.movementY; } }); el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false }); el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  clear() { this.down.clear(); this.taps.clear(); this.dragging = false; }
  held(a: Action) { return !this.blocked && (this.down.has(useSettings.getState().keys[a]) || this.taps.has(a)); }
  /** Taps shorter than a tick stay pressed until the simulation has seen them once. */
  consumed() { this.taps.clear(); }
  lock(on: boolean) { if (on) { try { void (this.el.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* denied: drag still works */ } } else if (document.pointerLockElement) document.exitPointerLock(); }
  /** Standard-mapping gamepad: triggers drive, left stick steers, A handbrake, X nitro, Y use, B horn, LB purge, RB camera. */
  private pad() {
    const g = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard'); if (!g || this.blocked) return null; const b = (i: number) => g.buttons[i]?.value ?? 0, ax = (i: number) => { const v = g.axes[i] ?? 0; return Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86; };
    const mask = g.buttons.reduce((m, x, i) => m | (x.pressed ? 1 << i : 0), 0), hit = mask & ~this.padWas; this.padWas = mask; if (hit & (1 << 5)) this.onAction('camera'); if (hit & (1 << 9)) this.onAction('pause'); if (hit & (1 << 15)) this.onAction('open'); this.dragX += ax(2) * 14; this.dragY += ax(3) * 9;
    return { t: b(7), b: b(6), s: ax(0), y: ax(1), btn: (b(0) ? BTN.HANDBRAKE | BTN.JUMP : 0) | (b(2) ? BTN.NITRO | BTN.RUN : 0) | (b(3) ? BTN.USE : 0) | (b(1) ? BTN.HORN : 0) | (b(4) ? BTN.PURGE : 0) | (b(10) ? BTN.REV : 0) | (b(12) ? BTN.LAUNCH : 0) | (b(8) ? BTN.RESET : 0) };
  }
  read(look: number, foot: boolean): Input {
    const h = (a: Action) => (this.held(a) ? 1 : 0), p = this.pad(); let buttons = this.lightsOff ? BTN.LIGHTS : 0; if (h('handbrake')) buttons |= foot ? BTN.JUMP : BTN.HANDBRAKE; if (h('nitro')) buttons |= foot ? BTN.RUN : BTN.NITRO;
    if (h('use')) buttons |= BTN.USE; if (h('rev')) buttons |= BTN.REV; if (h('purge')) buttons |= BTN.PURGE; if (h('launch')) buttons |= BTN.LAUNCH; if (h('horn')) buttons |= BTN.HORN; if (h('reset')) buttons |= BTN.RESET; buttons |= this.open << 11; if (p) buttons |= p.btn;
    const st = foot && p ? { t: Math.max(0, -p.y), b: Math.max(0, p.y) } : { t: p?.t ?? 0, b: p?.b ?? 0 };
    return { throttle: Math.max(h('throttle'), st.t), brake: Math.max(h('brake'), st.b), steer: clamp(h('right') - h('left') + (p?.s ?? 0), -1, 1), buttons, look };
  }
}
