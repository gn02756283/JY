import * as THREE from 'three';
import { DETAIL, Kit } from './kit';
import { MT } from './surface';
import { C, RGB, V3, lerp, mix, mul, rng } from './util';

const UP = new THREE.Vector3(0, 1, 0);
/** 枝幹：兩點之間的錐形圓柱 */
function limb(k: Kit, a: V3, b: V3, r0: number, r1: number, c: number, seg = 6) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  k.geom(new THREE.CylinderGeometry(r1, r0, h, seg).translate(0, h / 2, 0), { x: a[0], y: a[1], z: a[2], rx: e.x, ry: e.y, rz: e.z }, C(c));
}
const pick = (R: () => number, a: number[]): RGB => mul(C(a[Math.floor(R() * a.length)]), 0.86 + R() * 0.28);

/** 冷杉：層層下垂的針葉枝 */
export function pine(k: Kit, x: number, y: number, z: number, s: number, snow = false) {
  const R = k.rand, g = pick(R, [0x2f6a42, 0x3a7a44, 0x2c5f48, 0x4f8040]), w = 0.82 + R() * 0.3, T = Math.round(11 * Math.sqrt(DETAIL.leaf));
  k.at(x, y, z, R() * 6, s, () => {
    limb(k, [0, -0.05, 0], [0, 1.5, 0], 0.06, 0.012, 0x6b4426);
    k.using(MT.leaf, () => k.geom(new THREE.ConeGeometry(0.26 * w, 1.3, 7).translate(0, 0.65, 0), { y: 0.26 }, mul(g, 0.42)));
    for (let i = 0; i < T; i++) {
      const t = i / T, r = (0.5 * Math.pow(1 - t, 0.85) + 0.045) * w, y0 = 0.3 + t * 1.32, n = Math.max(5, Math.round((14 - t * 8) * Math.sqrt(DETAIL.leaf)));
      for (let j = 0; j < n; j++) {
        const a = (j / n) * 6.283 + i * 1.7 + R() * 0.4, q = r * (0.78 + R() * 0.36), ca = Math.cos(a), sa = Math.sin(a), ww = 0.05 + q * 0.17, dy = q * (0.42 - t * 0.2), o: V3 = [ca * 0.02, y0, sa * 0.02], m: V3 = [ca * q * 0.6, y0 - dy * 0.42, sa * q * 0.6], e: V3 = [ca * q, y0 - dy, sa * q];
        const wh = snow && R() < 0.62, c = wh ? C(0xf4f8fd) : mul(g, 0.8 + R() * 0.55), lo = wh ? mul(C(0xf4f8fd), 0.86) : mul(c, 0.55);
        for (const u of [-1, 1]) { const sd: V3 = [m[0] - sa * ww * u, m[1] - ww * 0.75, m[2] + ca * ww * u], H: V3 = [ca * 0.5 - sa * u * 0.4, 1, sa * 0.5 + ca * u * 0.4]; k.using(wh ? MT.snow : MT.leaf, () => { k.tri(o, m, sd, lo, c, lo, H); k.tri(m, e, sd, c, c, lo, H); }); }
      }
    }
  });
}
/** 闊葉樹：分枝加碎葉團 */
export function tree(k: Kit, x: number, y: number, z: number, s: number, hue?: number) {
  const R = k.rand, g = hue ? mul(C(hue), 0.86 + R() * 0.28) : pick(R, [0x6c9c30, 0x4f8a34, 0x93a836, 0x3f8040, 0x76a83c, 0x5a9438, 0x86a030, 0x468a48, 0xdc9a2c, 0xc8502c, 0x6ea038]);
  k.at(x, y, z, R() * 6.28, s, () => {
    const lx = (R() - 0.5) * 0.18, f: V3 = [lx, 0.42, (R() - 0.5) * 0.12]; limb(k, [0, -0.06, 0], f, 0.075, 0.05, 0x7a4d2a, 7);
    const n = 5 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1)) * 6.283 + R() * 0.8, top = i === n - 1, r = top ? 0.05 : 0.22 + R() * 0.12, p: V3 = [f[0] + Math.cos(a) * r, top ? 0.98 + R() * 0.12 : 0.64 + R() * 0.24, f[2] + Math.sin(a) * r];
      limb(k, f, p, 0.036, 0.012, 0x7a4d2a, 5); k.clump(p[0], p[1], p[2], 0.2 + R() * 0.09, mul(g, 0.88 + R() * 0.26), { sy: 0.78, n: 120, size: 0.036 });
    }
  });
}
/** 古松：虯曲主幹，平展的針葉層 */
export function cloudPine(k: Kit, x: number, y: number, z: number, s: number, snow = false) {
  const R = k.rand, g = pick(R, [0x35703c, 0x4a8040, 0x2f6646]);
  k.at(x, y, z, R() * 6.28, s, () => {
    const p: V3[] = [[0, -0.05, 0], [0.12, 0.34, 0.03], [-0.03, 0.68, 0.07], [0.13, 1.06, 0.01]];
    for (let i = 0; i < 3; i++) limb(k, p[i], p[i + 1], 0.085 - i * 0.022, 0.063 - i * 0.02, 0x6e4526, 7);
    for (const [a, b, c, r, j] of [[0.42, 0.66, 0.1, 0.27, 1], [-0.36, 0.84, -0.08, 0.29, 2], [0.14, 1.14, 0, 0.3, 3], [0.04, 0.94, 0.34, 0.22, 2], [0.3, 0.92, -0.26, 0.2, 2]] as const) {
      limb(k, p[j], [a, b - 0.03, c], 0.034, 0.012, 0x6e4526, 5); k.clump(a, b, c, r, g, { sy: 0.36, n: 120, size: 0.032 }); if (snow) k.using(MT.snow, () => k.ball(r * 0.84, a, b + r * 0.14, c, 0xf4f8fd, { sy: 0.26, d: 2, flat: false }));
    }
  });
}
export function bamboo(k: Kit, x: number, y: number, z: number, s: number) {
  const R = k.rand, h = 1.5 + R() * 1.1, tx = (R() - 0.5) * 0.4, tz = (R() - 0.5) * 0.4, n = Math.round(h / 0.26), g = pick(R, [0x74963e, 0x8ea54a, 0x5f8a42]);
  k.at(x, y, z, 0, s, () => {
    for (let i = 0; i < n; i++) {
      const t = i / n, b = t * t; k.cyl(0.026, 0.023, h / n, tx * b, t * h, tz * b, i % 2 ? g : mul(g, 0.9), 5); k.cyl(0.031, 0.031, 0.016, tx * b, t * h, tz * b, mul(g, 0.6), 5);
      if (t > 0.34) for (let q = 0; q < Math.round(9 * DETAIL.leaf); q++) {
        const a = R() * 6.28, l = 0.16 + R() * 0.2, w = 0.019, st = R() * 0.13, y0 = t * h + 0.05 + R() * 0.2, ca = Math.cos(a), sa = Math.sin(a), ox = tx * b + ca * st, oz = tz * b + sa * st, c = mul(C(0x5c8c3a), 0.7 + R() * 0.7), m: V3 = [ox + ca * l * 0.5, y0 + 0.02, oz + sa * l * 0.5], e: V3 = [ox + ca * l, y0 - 0.12 - R() * 0.06, oz + sa * l];
        k.using(MT.leaf, () => k.quad([ox, y0, oz], [m[0] - sa * w, m[1], m[2] + ca * w], e, [m[0] + sa * w, m[1], m[2] - ca * w], c, [0, 1, 0]));
      }
    }
  });
}
export function cherry(k: Kit, x: number, y: number, z: number, s: number) {
  const R = k.rand;
  k.at(x, y, z, R() * 6.28, s, () => {
    const f: V3 = [0.08, 0.62, 0.02]; limb(k, [0, -0.06, 0], f, 0.14, 0.09, 0x5a3426, 8);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, q = Math.sqrt((i + 0.4) / 13) * 0.86, p: V3 = [Math.cos(a) * q, 1.24 + (1 - q) * 0.5 + (R() - 0.5) * 0.24, Math.sin(a) * q];
      if (i % 2 === 0) { const m: V3 = [lerp(f[0], p[0], 0.5), lerp(f[1], p[1], 0.62), lerp(f[2], p[2], 0.5)]; limb(k, f, m, 0.05, 0.03, 0x5a3426, 5); limb(k, m, p, 0.03, 0.01, 0x5a3426, 5); }
      k.clump(p[0], p[1], p[2], 0.23 + R() * 0.1, mix(C(0xf07a9e), C(0xfbcad8), R()), { sy: 0.74, n: 125, size: 0.032, vary: 0.35 });
    }
  });
}
export function cactus(k: Kit, x: number, z: number, s: number, y = 0) {
  k.at(x, y, z, k.rand() * 6.28, s, () => {
    const g = 0x5f9a42; k.cyl(0.085, 0.08, 0.72, 0, 0, 0, g, 10, { grad: 0.3 }); k.ball(0.08, 0, 0.72, 0, g, { d: 1, flat: false });
    for (const [q, yy, h] of [[1, 0.28, 0.3], [-1, 0.4, 0.22]]) { k.cyl(0.045, 0.045, 0.2, q * 0.2, yy, 0, g, 6, { rz: q * 1.57 }); k.cyl(0.05, 0.045, h, q * 0.2, yy, 0, g, 7); k.ball(0.045, q * 0.2, yy + h, 0, g, { d: 1, flat: false }); }
  });
}
export function bush(k: Kit, x: number, y: number, z: number, s: number) {
  const R = k.rand, g = pick(R, [0x6a9a36, 0x4c8638, 0x92a238]); for (let i = 0; i < 3; i++) k.clump(x + (R() - 0.5) * 0.36 * s, y + 0.07 * s, z + (R() - 0.5) * 0.36 * s, (0.12 + R() * 0.08) * s, mul(g, 0.85 + R() * 0.3), { n: 56, size: 0.032 });
  // 四成矮叢開花；用獨立亂數，不影響其他佈置
  const h = Math.abs(Math.sin(x * 12.99 + z * 78.23) * 43758.5) % 1; if (h > 0.42) return; const F = [0xe8557e, 0xf4b92e, 0xf6efe2, 0xb06ad0, 0xe86a34], fc = C(F[Math.floor(h * 119) % 5]), keep = k.rand; k.rand = rng(Math.floor(h * 1e6));
  for (let i = 0; i < 3; i++) k.clump(x + (k.rand() - 0.5) * 0.34 * s, y + 0.17 * s, z + (k.rand() - 0.5) * 0.34 * s, (0.13 + k.rand() * 0.06) * s, fc, { sy: 0.7, n: 44, size: 0.034, vary: 0.25 }); k.rand = keep;
}
export function stones(k: Kit, x: number, y: number, z: number, s: number, c = 0x9b968c) {
  const R = k.rand; for (let i = 0; i < 3; i++) k.rock(x + (R() - 0.5) * 0.7 * s, y - 0.04, z + (R() - 0.5) * 0.7 * s, (0.12 + R() * 0.15) * s, (0.1 + R() * 0.17) * s, c, { chamfer: 0.6 });
}
