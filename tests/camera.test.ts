import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BangKick } from '../client/src/game/cameras.ts';
const run = (k: BangKick, sec: number, fps = 60) => { let top = 0; for (let i = 0; i < sec * fps; i++) { k.update(1 / fps); top = Math.max(top, k.level); } return top; };

describe('anti-lag camera kick', () => {
  it('moves on a bang and comes back to rest', () => { const k = new BangKick(); expect(run(k, 0.5)).toBe(0); k.hit(1, 0.5); expect(run(k, 0.2)).toBeGreaterThan(0.5); run(k, 1); expect(k.level).toBe(0); });
  it('hits harder with a stronger bang, and the same at any frame rate', () => { const top = (a: number, fps: number) => { const k = new BangKick(); k.hit(a, 0.5); return run(k, 0.3, fps); }; expect(top(1.1, 60)).toBeGreaterThan(top(0.5, 60) * 1.8); expect(top(1, 30) / top(1, 144)).toBeGreaterThan(0.75); expect(top(1, 30) / top(1, 144)).toBeLessThan(1.25); });
  it('stays bounded under machine-gun anti-lag', () => { const k = new BangKick(); let top = 0; for (let i = 0; i < 600; i++) { if (i % 2 === 0) k.hit(1.5); k.update(1 / 60); top = Math.max(top, k.level); } expect(top).toBeLessThan(4.5); });
  it('leaves the camera alone at rest and with camera shake off', () => { const c = new THREE.PerspectiveCamera(), k = new BangKick(), still = () => c.position.length() + Math.abs(c.rotation.x) + Math.abs(c.rotation.z); k.apply(c, 1); expect(still()).toBe(0); k.hit(1, 0.5); k.update(0.03); k.apply(c, 0); expect(still()).toBe(0); k.apply(c, 1); expect(still()).toBeGreaterThan(0.01); });
});
