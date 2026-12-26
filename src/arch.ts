import * as THREE from 'three';
import { Kit } from './kit';
import { C, RGB, V3, mul } from './util';

// 常用色
export const TILE = 0x64728a, TILE_G = 0x3f7a58, TILE_J = 0x5c7d6a, WHITE = 0xf1ece0, WOOD = 0xb5692e, WOOD_D = 0x7a3f1d, RED = 0xb5301f, STONE = 0xb9b4a6, GOLD = 0xe0ab3f, SAND = 0xe0a857;

/** 花窗 */
export function windowAt(k: Kit, x: number, y: number, z: number, w: number, h: number, frame: number, pane = 0x3a2a20, face: 1 | -1 = 1) {
  const d = 0.03 * face;
  k.box(w, h, 0.05, x, y, z, frame);
  k.box(w * 0.8, h * 0.8, 0.05, x, y + h * 0.1, z + d * 0.5, pane);
  for (const i of [-1.5, -0.5, 0.5, 1.5]) k.box(w * 0.032, h * 0.8, 0.05, x + i * w * 0.17, y + h * 0.1, z + d * 0.9, frame);
  for (const i of [1, 2, 3]) k.box(w * 0.8, h * 0.032, 0.05, x, y + h * (0.1 + 0.2 * i), z + d * 0.9, frame);
}
export function doorAt(k: Kit, x: number, y: number, z: number, w: number, h: number, c: number, trim: number, face: 1 | -1 = 1) {
  const d = 0.03 * face;
  k.box(w * 1.2, h * 1.1, 0.06, x, y, z, trim);
  k.box(w * 0.48, h, 0.06, x - w * 0.25, y, z + d, c); k.box(w * 0.48, h, 0.06, x + w * 0.25, y, z + d, c);
  for (const s of [-1, 1]) k.ball(w * 0.05, x + s * w * 0.09, y + h * 0.5, z + d * 2, GOLD, { d: 0 });
}

export interface HouseO { w: number; d: number; h: number; wall?: number; roof?: number; trim?: number; rh?: number; chim?: boolean; horse?: boolean; door?: number }
/** 民居：白牆黛瓦或木屋 */
/** 房屋佔地（世界座標）：供 scripts/check-tiles.js 檢查重疊和懸空 */
export const feet: { x: number; y: number; z: number; ry: number; w: number; d: number; kind: string }[] = [];
const foot = (k: Kit, w: number, d: number, kind: string) => { const e = k.m.elements; feet.push({ x: e[12], y: e[13], z: e[14], ry: Math.atan2(-e[2], e[0]), w, d, kind }); };
export function house(k: Kit, x: number, z: number, ry: number, o: HouseO, y = 0) {
  const wall = o.wall ?? WHITE, trim = o.trim ?? WOOD_D, wood = wall !== WHITE, rh = o.rh ?? o.d * 0.45;
  k.at(x, y, z, ry, 1, () => {
    foot(k, o.w + 0.3, o.d + 0.3, 'house'); k.box(o.w + 0.16, 0.14, o.d + 0.16, 0, -0.02, 0, STONE, { bev: 0.04 });
    k.box(o.w, o.h, o.d, 0, 0.1, 0, wall, { grad: 0.22 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.09, o.h, 0.09, sx * o.w / 2, 0.1, sz * o.d / 2, trim);
    if (wood) for (const s of [-1, 1]) { k.box(o.w, 0.06, 0.05, 0, 0.1 + o.h * 0.42, s * o.d / 2, trim); for (let i = 1; i < 6; i++) k.box(0.025, o.h, 0.03, -o.w / 2 + (o.w * i) / 6, 0.1, s * o.d / 2, mul(C(wall), 0.7)); }
    else k.box(o.w + 0.02, 0.16, o.d + 0.02, 0, 0.1, 0, 0x9a978d);
    const dw = Math.min(0.36, o.w * 0.24);
    doorAt(k, 0, 0.1, o.d / 2 + 0.01, dw, o.h * 0.68, o.door ?? 0x6a3a1e, trim);
    for (const s of [-1, 1]) { windowAt(k, s * o.w * 0.31, 0.1 + o.h * 0.34, o.d / 2 + 0.01, o.w * 0.2, o.h * 0.4, trim); windowAt(k, s * o.w * 0.24, 0.1 + o.h * 0.36, -o.d / 2 - 0.01, o.w * 0.2, o.h * 0.36, trim, undefined, -1); }
    k.gableRoof({ w: o.w + 0.36, d: o.d + 0.55, h: rh, y: 0.1 + o.h, c: o.roof ?? TILE, ribs: Math.round(o.w * 5.5), wall, over: 0.18 });
    if (o.horse) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { // 馬頭牆
      const dd = (o.d + 0.5) * (1 - i * 0.31), yy = 0.1 + o.h + rh * (0.2 + i * 0.36);
      k.box(0.12, yy, dd, s * (o.w / 2 + 0.12), 0.02, 0, wall, { grad: 0.2 }); k.box(0.24, 0.08, dd + 0.1, s * (o.w / 2 + 0.12), yy, 0, TILE, { bev: 0.02 });
    }
    if (o.chim) { k.box(0.17, 0.5, 0.17, o.w * 0.28, 0.1 + o.h + rh * 0.3, -o.d * 0.16, 0x9c8f80, { bev: 0.02 }); k.box(0.23, 0.07, 0.23, o.w * 0.28, 0.6 + o.h + rh * 0.3, -o.d * 0.16, 0x6d655c); }
  });
}

/** 欄杆 */
export function rail(k: Kit, w: number, d: number, y: number, c: number, h = 0.2) {
  for (const s of [-1, 1]) {
    k.box(w, 0.04, 0.04, 0, y + h, s * d / 2, c); k.box(0.04, 0.04, d, s * w / 2, y + h, 0, c); k.box(w, 0.03, 0.03, 0, y + h * 0.45, s * d / 2, c); k.box(0.03, 0.03, d, s * w / 2, y + h * 0.45, 0, c);
    const n = Math.max(2, Math.round(w / 0.3)), m = Math.max(2, Math.round(d / 0.3));
    for (let i = 0; i <= n; i++) k.box(0.05, h + 0.07, 0.05, -w / 2 + (w * i) / n, y, s * d / 2, c);
    for (let i = 1; i < m; i++) k.box(0.05, h + 0.07, 0.05, s * w / 2, y, -d / 2 + (d * i) / m, c);
  }
}

export interface HallO { w: number; d: number; h: number; roof?: number; wall?: number; col?: number; tiers?: number; rh?: number; plinth?: number; kind?: 'xie' | 'pyr'; lift?: number; shrink?: number; rail?: number; bays?: number }
/** 殿閣樓塔：多層腰簷加屋頂。回傳總高 */
export function hall(k: Kit, x: number, z: number, ry: number, o: HallO, y = 0) {
  const roof = o.roof ?? TILE, wall = o.wall ?? 0x9c3320, colc = o.col ?? RED, T = o.tiers ?? 1, ph = o.plinth ?? 0.3, shr = o.shrink ?? 0.8, rh = o.rh ?? o.d * 0.5;
  let top = 0;
  k.at(x, y, z, ry, 1, () => {
    foot(k, o.w + 1.12, o.d + 1.12, 'hall'); k.box(o.w + 1, ph, o.d + 1, 0, 0, 0, STONE, { bev: 0.05, grad: 0.25, top: 0xd2ccbc });
    k.box(o.w + 1.12, 0.08, o.d + 1.12, 0, 0, 0, 0x8f897c, { bev: 0.02 });
    if (ph > 0.1) for (let i = 0; i < 3; i++) k.box(o.w * 0.34, ph * (1 - i / 3), 0.13, 0, 0, o.d / 2 + 0.56 + i * 0.13, 0xc9c3b2);
    let yy = ph, w = o.w, d = o.d;
    for (let t = 0; t < T; t++) {
      const h = o.h * Math.pow(0.86, t), last = t === T - 1, ov = 0.2 + w * 0.17;
      k.box(w, h, d, 0, yy, 0, wall, { grad: 0.3 });
      const nx = o.bays ?? Math.max(3, Math.round(w / 0.62)), nz = Math.max(2, Math.round(d / 0.62));
      for (const s of [-1, 1]) {
        for (let i = 0; i <= nx; i++) k.cyl(0.055, 0.05, h, -w / 2 + (w * i) / nx, yy, s * (d / 2 + 0.05), colc, 7);
        for (let i = 1; i < nz; i++) k.cyl(0.055, 0.05, h, s * (w / 2 + 0.05), yy, -d / 2 + (d * i) / nz, colc, 7);
        for (let i = 0; i < nx; i++) {
          const cx = -w / 2 + (w * (i + 0.5)) / nx, bw = (w / nx) * 0.74;
          if (t === 0 && s > 0 && Math.abs(cx) < w / nx * 0.6) doorAt(k, cx, yy, d / 2 + 0.02, bw * 0.9, h * 0.74, 0x7d1f14, GOLD);
          else windowAt(k, cx, yy + h * 0.3, s * (d / 2 + 0.01), bw, h * 0.46, WOOD_D, 0xf0c46a, s as 1 | -1);
        }
        for (let i = 0; i < nz; i++) k.box(0.05, h * 0.46, (d / nz) * 0.7, s * (w / 2 + 0.01), yy + h * 0.3, -d / 2 + (d * (i + 0.5)) / nz, 0xd9a552);
        k.box(w + 0.12, 0.1, 0.08, 0, yy + h - 0.1, s * (d / 2 + 0.06), 0x2f6a5c); k.box(0.08, 0.1, d + 0.12, s * (w / 2 + 0.06), yy + h - 0.1, 0, 0x2f6a5c);
        // 斗拱
        for (let i = 0; i <= nx * 2; i++) k.box(0.07, 0.1, 0.16, -w / 2 + (w * i) / (nx * 2), yy + h, s * (d / 2 + 0.06), i % 2 ? 0x2f6a5c : GOLD);
      }
      yy += h + 0.07;
      if (last) {
        if (o.kind === 'xie') { k.xieRoof({ w: w + ov * 2, d: d + ov * 2, h: rh, y: yy, c: roof, ribs: Math.round((w + ov * 2) * 4), lift: o.lift }); yy += rh; }
        else { k.hipRoof({ iw: 0.12, id: 0.12, ow: w + ov * 2, od: d + ov * 2, h: rh, y: yy, c: roof, ribs: Math.round((w + ov * 2) * 3.4), lift: o.lift ?? rh * 0.24 }); yy += rh; }
      } else {
        const nw = w * shr, nd = d * shr, sh = 0.34 + w * 0.05;
        k.hipRoof({ iw: nw + 0.1, id: nd + 0.1, ow: w + ov * 2, od: d + ov * 2, h: sh, y: yy, c: roof, ribs: Math.round((w + ov * 2) * 3.8), lift: o.lift ? o.lift * 0.8 : 0.16 + w * 0.03, cap: false });
        yy += sh;
        if (o.rail) { k.box(nw + 0.36, 0.05, nd + 0.36, 0, yy - 0.05, 0, WOOD_D); k.at(0, 0, 0, 0, 1, () => rail(k, nw + 0.32, nd + 0.32, yy, o.rail!, 0.16)); }
        w = nw; d = nd;
      }
    }
    top = yy;
  });
  return top;
}

/** 牆段加垛口 */
export function wall(k: Kit, a: V3, b: V3, h: number, t: number, c: number, o: { cren?: number; line?: boolean } = {}) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx);
  k.at((a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2, ry, 1, () => {
    k.box(L, h, t, 0, 0, 0, c, { grad: 0.3, top: mul(C(c), 1.15) });
    if (o.line === undefined && k.tris < 0) { // 磚縫改由材質畫出
      const R = k.rand, n = Math.round(h / 0.3);
      for (const s of [-1, 1]) for (let j = 0; j < n; j++) for (let i = 0; i < L / 0.9; i++) if (R() < 0.42) k.box(0.3 + R() * 0.22, 0.14, 0.03, -L / 2 + 0.3 + R() * (L - 0.6), (j + 0.4) * (h / n), s * t / 2, mul(C(c), 0.8 + R() * 0.34));
    }
    k.box(L, 0.1, t + 0.12, 0, h - 0.05, 0, mul(C(c), 0.86));
    const cs = o.cren ?? 0.5, n = Math.max(1, Math.round(L / cs));
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) k.box((L / n) * 0.58, 0.26, 0.14, -L / 2 + (L * (i + 0.5)) / n, h + 0.05, s * (t / 2 - 0.05), c, { bev: 0.02, top: mul(C(c), 1.2) });
  });
}

/** 城門墩，帶拱門洞 */
export function gateBlock(k: Kit, w: number, h: number, d: number, c: number, pw: number, ph: number) {
  const S = 8, D = d / 2;
  k.box((w - pw) / 2, h, d, -(w + pw) / 4, 0, 0, c, { grad: 0.3 }); k.box((w - pw) / 2, h, d, (w + pw) / 4, 0, 0, c, { grad: 0.3 });
  const r = pw / 2, y0 = ph - r, kc = C(c), dk = mul(kc, 0.45), hi = mul(kc, 1.05);
  for (let i = 0; i < S; i++) {
    const a = Math.PI * (i / S), b = Math.PI * ((i + 1) / S), p: V3 = [Math.cos(a) * r, y0 + Math.sin(a) * r, 0], q: V3 = [Math.cos(b) * r, y0 + Math.sin(b) * r, 0];
    for (const s of [-1, 1]) {
      k.quad([p[0], p[1], s * D], [q[0], q[1], s * D], [q[0], h, s * D], [p[0], h, s * D], kc, [0, 0, s]);
      const e = 1.2, P: V3 = [p[0] * e, y0 + (p[1] - y0) * e, s * (D + 0.04)], Q: V3 = [q[0] * e, y0 + (q[1] - y0) * e, s * (D + 0.04)];
      k.quad([p[0], p[1], s * (D + 0.04)], [q[0], q[1], s * (D + 0.04)], Q, P, hi, [0, 0, s]);
    }
    k.quad([p[0], p[1], -D], [q[0], q[1], -D], [q[0], q[1], D], [p[0], p[1], D], dk, [-(p[0] + q[0]), -1, 0]);
  }
  k.quad([-pw / 2, h, -D], [pw / 2, h, -D], [pw / 2, h, D], [-pw / 2, h, D], hi, [0, 1, 0]);
}

/** 拱橋 */
export function bridge(k: Kit, a: [number, number], b: [number, number], h: number, w = 1.5) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), n = 18;
  k.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry, 1, () => {
    const Y = (t: number) => h * Math.sin(Math.PI * t) + 0.02, X = (t: number) => (t - 0.5) * L;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.box((L / n) * 0.94, 0.1, w, X(t), Y(t) - 0.02, 0, i % 2 ? 0xa86a35 : 0xbd7c42, { bev: 0.02 }); }
    for (const s of [-1, 1]) {
      const p = (o: number): V3[] => Array.from({ length: n + 1 }, (_, i) => [X(i / n), Y(i / n) + o, s * w / 2]);
      k.sweep(p(-0.2), 0.13, 0.26, WOOD_D); k.sweep(p(0.42), 0.09, 0.08, 0x8f4f24); k.sweep(p(0.24), 0.05, 0.05, 0x8f4f24);
      for (let i = 0; i <= n; i += 2) { const t = i / n, e = i % 6 === 0; k.box(e ? 0.13 : 0.07, e ? 0.64 : 0.46, e ? 0.13 : 0.07, X(t), Y(t), s * w / 2, 0x8f4f24, { bev: 0.015 }); if (e) k.ball(0.085, X(t), Y(t) + 0.69, s * w / 2, 0xc98a4a, { d: 1 }); }
      for (const t of [0.3, 0.7]) k.box(0.16, Y(t) + 1.2, 0.16, X(t), -1.2, s * w * 0.4, WOOD_D);
    }
  });
}

/** 木船 */
export function boat(k: Kit, x: number, z: number, ry: number, s: number, o: { mast?: boolean; hut?: boolean } = {}, y = -0.44) {
  k.at(x, y, z, ry, s, () => {
    const n = 10, W = (t: number) => 0.46 * Math.pow(Math.sin(Math.PI * (0.06 + t * 0.88)), 0.6), Y = (t: number) => 0.34 + 0.42 * Math.pow(Math.abs(t * 2 - 1), 3), X = (t: number) => (t - 0.5) * 2.6;
    const kc = C(0x9a5a2b), kd = C(0x5f3316), ki = C(0xc48a50);
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      for (const q of [-1, 1]) {
        k.quad([X(a), Y(a), q * W(a)], [X(b), Y(b), q * W(b)], [X(b) * 0.9, -0.12, q * W(b) * 0.6], [X(a) * 0.9, -0.12, q * W(a) * 0.6], [kc, kc, kd, kd], [0, -0.2, q]);
        k.quad([X(a), Y(a), q * W(a)], [X(b), Y(b), q * W(b)], [X(b) * 0.92, 0.12, q * W(b) * 0.72], [X(a) * 0.92, 0.12, q * W(a) * 0.72], kd, [0, 0.4, -q]);
      }
      k.quad([X(a) * 0.92, 0.14, -W(a) * 0.76], [X(b) * 0.92, 0.14, -W(b) * 0.76], [X(b) * 0.92, 0.14, W(b) * 0.76], [X(a) * 0.92, 0.14, W(a) * 0.76], i % 2 ? ki : mul(ki, 0.88), [0, 1, 0]);
    }
    for (const q of [-1, 1]) k.sweep(Array.from({ length: n + 1 }, (_, i) => [X(i / n), Y(i / n) - 0.02, q * W(i / n)] as V3), 0.08, 0.07, 0x7a4420);
    if (o.hut) for (let i = 0; i < 6; i++) { // 烏篷
      const a = (Math.PI * i) / 6, b = (Math.PI * (i + 1)) / 6, p = (q: number, xx: number): V3 => [xx, 0.2 + Math.sin(q) * 0.52, Math.cos(q) * 0.4];
      k.quad(p(a, -0.55), p(b, -0.55), p(b, 0.4), p(a, 0.4), i % 2 ? C(0x8d7a4a) : C(0x75653b), [0, Math.sin((a + b) / 2), Math.cos((a + b) / 2)]);
      k.quad(p(a, -0.55), p(b, -0.55), [-0.55, 0.2, 0], [-0.55, 0.2, 0], C(0x3b2f1c), [-1, 0, 0]);
      k.quad(p(a, 0.4), p(b, 0.4), [0.38, 0.2, 0], [0.38, 0.2, 0], C(0x3b2f1c), [1, 0, 0]);
    }
    if (o.mast) {
      k.cyl(0.05, 0.03, 2.1, 0.45, 0.1, 0, WOOD_D, 6);
      const sl = C(0xe6d3a3), sd = C(0xcbb27c);
      for (let i = 0; i < 5; i++) { const y0 = 0.62 + i * 0.27, w0 = 0.62 - i * 0.05, w1 = 0.62 - (i + 1) * 0.05; k.quad([0.5, y0, -w0], [0.5, y0, w0 * 0.6], [0.5, y0 + 0.27, w1 * 0.6], [0.5, y0 + 0.27, -w1], i % 2 ? sl : sd, [1, 0, 0]); k.quad([0.47, y0, -w0], [0.47, y0, w0 * 0.6], [0.47, y0 + 0.27, w1 * 0.6], [0.47, y0 + 0.27, -w1], i % 2 ? sl : sd, [-1, 0, 0]); k.box(0.04, 0.03, w0 * 1.65, 0.49, y0, -w0 * 0.2, WOOD_D); }
    }
  });
}

/** 燈籠柱 */
export function lantern(k: Kit, x: number, y: number, z: number, h = 0.9) {
  k.cyl(0.035, 0.03, h, x, y, z, WOOD_D, 6); k.box(0.34, 0.035, 0.035, x + 0.12, y + h - 0.04, z, WOOD_D);
  k.ball(0.12, x + 0.26, y + h - 0.2, z, 0xff4a2a, { d: 1, sy: 1.05, flat: false }); k.cyl(0.05, 0.05, 0.03, x + 0.26, y + h - 0.09, z, GOLD, 8); k.cyl(0.05, 0.05, 0.03, x + 0.26, y + h - 0.34, z, GOLD, 8);
}
/** 牌坊 */
export function paifang(k: Kit, x: number, y: number, z: number, ry: number, w: number, h: number, roof: number) {
  k.at(x, y, z, ry, 1, () => {
    for (const s of [-1, 1]) { k.box(0.24, 0.24, 0.3, s * w / 2, 0, 0, STONE, { bev: 0.04 }); k.cyl(0.08, 0.07, h, s * w / 2, 0.1, 0, RED, 8); }
    k.box(w + 0.4, 0.12, 0.13, 0, h * 0.74, 0, 0x2f6a5c); k.box(w * 0.5, 0.26, 0.09, 0, h * 0.8, 0, 0x23211f); k.box(w * 0.44, 0.18, 0.11, 0, h * 0.8 + 0.04, 0, GOLD); k.box(w + 0.6, 0.12, 0.13, 0, h, 0, RED);
    k.gableRoof({ w: w + 1, d: 0.72, h: 0.3, y: h + 0.12, c: roof, ribs: Math.round(w * 5), wall: 0x9c3320, over: 0.12, lift: 0.14 });
  });
}
export type { RGB }; void THREE;
