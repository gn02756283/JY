import * as THREE from 'three';

export type V3 = [number, number, number];
export type RGB = [number, number, number];

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const hash = (x: number, y: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), a), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), a), b);
}
export const fbm = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + noise(x * 4.3 + 1, y * 4.3 + 9) * 0.15;

const cache = new Map<number, RGB>(), swap = new Map<number, [number, number | undefined]>();
/** 登記實物色；建材編號放在 RGB 的第四格，經 mul、mix 一路帶着 */
export const paint = (from: number, to: number, mt?: number) => { swap.set(from, [to, mt]); };
export const tagOf = (c: RGB) => (c as unknown as number[])[3] as number | undefined;
/** sRGB hex -> linear rgb */
export function C(hex: number): RGB {
  let c = cache.get(hex);
  if (!c) { const w = swap.get(hex), k = new THREE.Color(w ? w[0] : hex); c = [k.r, k.g, k.b]; if (w?.[1] !== undefined) (c as unknown as number[]).push(w[1]); cache.set(hex, c); }
  return c;
}
export const mul = (c: RGB, f: number): RGB => (c.length as number) > 3 ? ([c[0] * f, c[1] * f, c[2] * f, tagOf(c)] as unknown as RGB) : [c[0] * f, c[1] * f, c[2] * f];
export const mix = (a: RGB, b: RGB, t: number): RGB => { const r = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; if ((a.length as number) > 3) r.push(tagOf(a)!); return r as RGB; };

export function inPoly(x: number, z: number, p: [number, number][]) {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  }
  return r;
}
