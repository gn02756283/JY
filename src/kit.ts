import * as THREE from 'three';
import { C, RGB, V3, clamp, fbm, lerp, mix, mul, noise, rng, tagOf } from './util';
import { MT } from './surface';

interface Place { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; s?: number }
type Col = RGB | number;
const col = (c: Col): RGB => (typeof c === 'number' ? C(c) : c);

/** 手機用較低細緻度 */
export const DETAIL = { leaf: 1, rock: 1 };

/** 幾何收集器：把所有零件合成一個帶頂點色的網格，減少繪製次數 */
export class Kit {
  private pos = new Float32Array(1 << 18);
  private nor = new Float32Array(1 << 18);
  private clr = new Float32Array(1 << 18);
  private n = 0;
  private mts = new Uint8Array(1 << 17);
  /** 目前建材；null 表示由顏色推定 */
  mt: number | null = null;
  private cur = 0;
  using(mt: number, fn: () => void) { const o = this.mt; this.mt = mt; fn(); this.mt = o; }
  private pickMat(c: unknown) { this.cur = this.mt ?? (typeof c === 'function' ? 0 : tagOf(col(c as Col)) ?? 0); }
  m = new THREE.Matrix4();
  rand = rng(7);
  /** 石階通道：岩石和山坡會自動讓開 */
  cuts: { a: V3; b: V3; w: number }[] = [];
  private lane(c: { a: V3; b: V3 }, x: number, z: number) { const dx = c.b[0] - c.a[0], dz = c.b[2] - c.a[2], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, px = x - c.a[0], pz = z - c.a[2]; return { L, ux, uz, s: px * ux + pz * uz, v: px * -uz + pz * ux }; }
  private trim(p: V3, cx: number, cz: number): V3 {
    for (const c of this.cuts) {
      const q = this.lane(c, p[0], p[2]); if (q.s < -0.5 || q.s >= q.L || p[1] < c.b[1] * clamp(q.s / q.L) - 0.15) continue;
      const o = this.lane(c, cx, cz); let { s, v } = q;
      if (o.s > q.L - 0.05) { if (Math.abs(v) > c.w / 2 + 0.65) continue; s = q.L; } // 平台主岩：沿梯頂切平
      else { const m = c.w / 2 + 0.32; if (Math.abs(v) > m) continue; v = o.v < 0 ? -m : m; } // 旁邊的石：推到梯外
      p = [c.a[0] + q.ux * s - q.uz * v, p[1], c.a[2] + q.uz * s + q.ux * v];
    }
    return p;
  }
  get tris() { return this.n / 9; }

  private room(k: number) {
    if (this.n + k <= this.pos.length) return;
    const up = (a: Float32Array) => { const b = new Float32Array(Math.max(a.length * 2, this.n + k)); b.set(a); return b; };
    this.pos = up(this.pos); this.nor = up(this.nor); this.clr = up(this.clr); const t = new Uint8Array(this.pos.length / 3 + 3); t.set(this.mts); this.mts = t;
  }

  /** 在局部座標系內建模 */
  at(x: number, y: number, z: number, ry: number, s: number, fn: () => void) {
    const old = this.m.clone();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s)));
    fn();
    this.m = old;
  }

  /** hint：外側方向，用來修正面的朝向 */
  tri(a: V3, b: V3, c: V3, ca: RGB, cb: RGB = ca, cc: RGB = ca, hint?: V3, ns?: V3[]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) return;
    if (hint && nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; if (ns) ns = [ns[0], ns[2], ns[1]]; }
    this.room(9);
    const e = this.m.elements, p = this.pos, i = this.n;
    this.mts.fill(this.mt ?? tagOf(ca) ?? this.cur, i / 3, i / 3 + 3);
    const put = (o: number, v: V3, k: RGB) => {
      p[o] = e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + e[12];
      p[o + 1] = e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13];
      p[o + 2] = e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + e[14];
      this.clr[o] = k[0]; this.clr[o + 1] = k[1]; this.clr[o + 2] = k[2];
    };
    put(i, a, ca); put(i + 3, b, cb); put(i + 6, c, cc);
    const Ux = p[i + 3] - p[i], Uy = p[i + 4] - p[i + 1], Uz = p[i + 5] - p[i + 2], Vx = p[i + 6] - p[i], Vy = p[i + 7] - p[i + 1], Vz = p[i + 8] - p[i + 2];
    let X = Uy * Vz - Uz * Vy, Y = Uz * Vx - Ux * Vz, Z = Ux * Vy - Uy * Vx;
    const l = Math.hypot(X, Y, Z) || 1; X /= l; Y /= l; Z /= l;
    for (let k = 0; k < 9; k += 3) { this.nor[i + k] = X; this.nor[i + k + 1] = Y; this.nor[i + k + 2] = Z; }
    if (ns) for (let k = 0; k < 3; k++) { // 平滑法線混少許面法線，保留岩石稜角
      const s = ns[k], w = 0.3; let x = e[0] * s[0] + e[4] * s[1] + e[8] * s[2] + X * w, y = e[1] * s[0] + e[5] * s[1] + e[9] * s[2] + Y * w, z = e[2] * s[0] + e[6] * s[1] + e[10] * s[2] + Z * w; const q = Math.hypot(x, y, z) || 1; this.nor[i + k * 3] = x / q; this.nor[i + k * 3 + 1] = y / q; this.nor[i + k * 3 + 2] = z / q;
    }
    this.n += 9;
  }
  /** 環形網格的頂點法線 */
  private gridN(G: V3[][], out: (i: number) => V3) {
    const m = G.length - 1, n = G[0].length - 1;
    return G.map((row, l) => row.map((_, i) => {
      const a = row[(i + n - 1) % n], b = row[(i + 1) % n], c = G[Math.max(0, l - 1)][i], d = G[Math.min(m, l + 1)][i], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const q = Math.hypot(x, y, z), h = out(i); if (q < 1e-7) return [0, 1, 0] as V3; const s = x * h[0] + y * h[1] + z * h[2] < 0 ? -1 / q : 1 / q; return [x * s, y * s, z * s] as V3;
    }));
  }
  quad(a: V3, b: V3, c: V3, d: V3, k: RGB | [RGB, RGB, RGB, RGB], hint?: V3, ns?: V3[]) {
    const q = (Array.isArray(k[0]) ? k : [k, k, k, k]) as [RGB, RGB, RGB, RGB];
    this.tri(a, b, c, q[0], q[1], q[2], hint, ns && [ns[0], ns[1], ns[2]]); this.tri(a, c, d, q[0], q[2], q[3], hint, ns && [ns[0], ns[2], ns[3]]);
  }

  /** 加入現成幾何體；grad 令底部較暗，模擬接觸陰影 */
  geom(g: THREE.BufferGeometry, p: Place, c: Col | ((x: number, y: number, z: number) => RGB), o: { flat?: boolean; grad?: number } = {}) {
    this.pickMat(c); const src = g.index ? g.toNonIndexed() : g;
    const s = p.s ?? 1;
    const M = this.m.clone().multiply(new THREE.Matrix4().compose(
      new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)),
      new THREE.Vector3((p.sx ?? 1) * s, (p.sy ?? 1) * s, (p.sz ?? 1) * s)));
    const N = new THREE.Matrix3().getNormalMatrix(M);
    const P = src.attributes.position, Q = src.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
    src.computeBoundingBox();
    const y0 = src.boundingBox!.min.y, yh = Math.max(1e-4, src.boundingBox!.max.y - y0);
    this.room(P.count * 3); this.mts.fill(this.cur, this.n / 3, this.n / 3 + P.count);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      let k = typeof c === 'function' ? c(v.x, v.y, v.z) : col(c);
      if (this.mt === null) this.mts[this.n / 3 + i] = tagOf(k) ?? this.cur;
      if (o.grad) k = mul(k, lerp(1 - o.grad, 1, (v.y - y0) / yh));
      v.applyMatrix4(M); w.fromBufferAttribute(Q, i).applyMatrix3(N).normalize();
      const j = this.n + i * 3;
      this.pos[j] = v.x; this.pos[j + 1] = v.y; this.pos[j + 2] = v.z;
      this.nor[j] = w.x; this.nor[j + 1] = w.y; this.nor[j + 2] = w.z;
      this.clr[j] = k[0]; this.clr[j + 1] = k[1]; this.clr[j + 2] = k[2];
    }
    if (o.flat) for (let i = 0; i < P.count; i += 3) {
      const j = this.n + i * 3, a = this.pos;
      v.set(a[j + 3] - a[j], a[j + 4] - a[j + 1], a[j + 5] - a[j + 2]);
      w.set(a[j + 6] - a[j], a[j + 7] - a[j + 1], a[j + 8] - a[j + 2]);
      v.cross(w).normalize();
      for (let q = 0; q < 9; q += 3) { this.nor[j + q] = v.x; this.nor[j + q + 1] = v.y; this.nor[j + q + 2] = v.z; }
    }
    this.n += P.count * 3;
  }

  /** 倒角方塊，y 是底部高度 */
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: Col, o: { ry?: number; bev?: number; grad?: number; top?: Col } = {}) {
    this.pickMat(c); const k = col(c), b = Math.min(o.bev ?? 0, w * 0.45, h * 0.45, d * 0.45), g = 1 - (o.grad ?? 0), t = o.top !== undefined ? col(o.top) : k;
    const X = w / 2, Z = d / 2, cs = Math.cos(o.ry ?? 0), sn = Math.sin(o.ry ?? 0);
    const T = (a: number, e: number, f: number): V3 => [x + a * cs + f * sn, y + e, z - a * sn + f * cs];
    const H = (a: number, e: number, f: number): V3 => [a * cs + f * sn, e, -a * sn + f * cs];
    const lo = mul(k, g);
    const vx = (sx: number, sy: number, sz: number) => T(sx * X, sy > 0 ? h - b : b, sz * (Z - b));
    const vy = (sx: number, sy: number, sz: number) => T(sx * (X - b), sy > 0 ? h : 0, sz * (Z - b));
    const vz = (sx: number, sy: number, sz: number) => T(sx * (X - b), sy > 0 ? h - b : b, sz * Z);
    this.quad(vy(-1, 1, -1), vy(1, 1, -1), vy(1, 1, 1), vy(-1, 1, 1), t, [0, 1, 0]);
    this.quad(vy(-1, -1, -1), vy(1, -1, -1), vy(1, -1, 1), vy(-1, -1, 1), lo, [0, -1, 0]);
    for (const s of [-1, 1]) {
      this.quad(vx(s, -1, -1), vx(s, -1, 1), vx(s, 1, 1), vx(s, 1, -1), [lo, lo, k, k], H(s, 0, 0));
      this.quad(vz(-1, -1, s), vz(1, -1, s), vz(1, 1, s), vz(-1, 1, s), [lo, lo, k, k], H(0, 0, s));
    }
    if (b > 0) {
      const hi = mul(mix(k, t, 0.5), 1.12);
      for (const s of [-1, 1]) for (const r of [-1, 1]) {
        this.quad(vx(s, -1, r), vz(s, -1, r), vz(s, 1, r), vx(s, 1, r), [lo, lo, k, k], H(s, 0, r));
        this.quad(vx(s, r, -1), vx(s, r, 1), vy(s, r, 1), vy(s, r, -1), r > 0 ? hi : lo, H(s, r, 0));
        this.quad(vz(-1, r, s), vz(1, r, s), vy(1, r, s), vy(-1, r, s), r > 0 ? hi : lo, H(0, r, s));
        for (const q of [-1, 1]) this.tri(vx(s, q, r), vy(s, q, r), vz(s, q, r), q > 0 ? hi : lo, undefined, undefined, H(s, q, r));
      }
    }
  }

  cyl(r0: number, r1: number, h: number, x: number, y: number, z: number, c: Col, seg = 8, o: { flat?: boolean; grad?: number; rx?: number; rz?: number; ry?: number } = {}) {
    this.geom(new THREE.CylinderGeometry(r1, r0, h, seg).translate(0, h / 2, 0), { x, y, z, rx: o.rx, rz: o.rz, ry: o.ry }, c, { flat: o.flat ?? false, grad: o.grad });
  }
  ball(r: number, x: number, y: number, z: number, c: Col, o: { sx?: number; sy?: number; sz?: number; d?: number; flat?: boolean; grad?: number; ry?: number } = {}) {
    this.geom(new THREE.IcosahedronGeometry(r, o.d ?? 1), { x, y, z, sx: o.sx, sy: o.sy, sz: o.sz, ry: o.ry }, c, { flat: o.flat ?? true, grad: o.grad });
  }

  /** 沿折線掃出方形截面：屋脊、欄杆、扶手 */
  sweep(pts: V3[], w: number, h: number, c: Col) {
    this.pickMat(c);
    const k = col(c), hi = mul(k, 1.18), lo = mul(k, 0.72);
    const L: V3[] = [], R: V3[] = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
      L.push([p[0] - (dz / l) * w / 2, p[1], p[2] + (dx / l) * w / 2]); R.push([p[0] + (dz / l) * w / 2, p[1], p[2] - (dx / l) * w / 2]);
    });
    const up = (p: V3): V3 => [p[0], p[1] + h, p[2]];
    for (let i = 0; i < pts.length - 1; i++) {
      const l: V3 = [L[i][0] - R[i][0], 0, L[i][2] - R[i][2]], r: V3 = [-l[0], 0, -l[2]];
      this.quad(up(L[i]), up(L[i + 1]), up(R[i + 1]), up(R[i]), hi, [0, 1, 0]);
      this.quad(L[i], L[i + 1], up(L[i + 1]), up(L[i]), [lo, lo, k, k], l);
      this.quad(R[i], R[i + 1], up(R[i + 1]), up(R[i]), [lo, lo, k, k], r);
    }
    for (const [i, j] of [[0, 1], [pts.length - 1, pts.length - 2]]) {
      const d: V3 = [pts[i][0] - pts[j][0], 0, pts[i][2] - pts[j][2]];
      this.quad(L[i], R[i], up(R[i]), up(L[i]), k, d);
    }
  }

  /** 四面坡瓦頂（內框→外框），可做廡殿頂、攢尖頂和腰簷 */
  hipRoof(o: { iw: number; id: number; ow: number; od: number; h: number; y: number; lift?: number; c: Col; ridge?: Col; under?: Col; ribs?: number; cap?: boolean }) {
    this.using(MT.tile, () => this.hipRoof_(o));
  }
  private hipRoof_(o: Parameters<Kit['hipRoof']>[0]) {
    this.cur = MT.tile; const c = col(o.c), lift = (o.lift ?? o.h * 0.3) * 0.72, S = 6, ridge = col(o.ridge ?? mul(c, 0.7)), under = col(o.under ?? 0x6b2e1c);
    const yv = (v: number) => o.y + o.h * Math.pow(1 - v, 1.55);
    for (let side = 0; side < 4; side++) {
      const fb = side < 2, sg = side % 2 ? -1 : 1;
      const iA = (fb ? o.iw : o.id) / 2, oA = (fb ? o.ow : o.od) / 2, iB = (fb ? o.id : o.iw) / 2, oB = (fb ? o.od : o.ow) / 2;
      const K = Math.max(4, Math.round((o.ribs ?? 8) * 1.35 * (fb ? 1 : o.od / o.ow))) * 2;
      const P = (j: number, v: number, dy = 0): V3 => {
        const u = (j / K) * 2 - 1, a4 = Math.pow(Math.abs(u), 4), e = 1 + 0.05 * a4 * v;
        const a = u * lerp(iA, oA, v) * e, b = sg * lerp(iB, oB, v) * e;
        const y = yv(v) + lift * a4 * v * v + (j % 2 ? 0.045 * Math.min(1, o.ow / 2.4) * (0.5 + v * 0.5) : 0) + dy;
        return fb ? [a, y, b] : [b, y, a];
      };
      const hint: V3 = fb ? [0, 1, sg * 0.4] : [sg * 0.4, 1, 0], out: V3 = fb ? [0, 0, sg] : [sg, 0, 0];
      const dark = mul(c, 0.6), hi = mul(c, 1.12), th = 0.05 + o.ow * 0.012;
      for (let j = 0; j < K; j++) {
        const cl = j % 2 ? hi : dark, cr = j % 2 ? dark : hi;
        for (let i = 0; i < S; i++) {
          const f = (i % 2 ? 0.95 : 1.05) * lerp(0.85, 1.05, i / S);
          this.quad(P(j, i / S), P(j + 1, i / S), P(j + 1, (i + 1) / S), P(j, (i + 1) / S), [mul(cl, f), mul(cr, f), mul(cr, f), mul(cl, f)], hint);
        }
        this.quad(P(j, 1), P(j + 1, 1), P(j + 1, 1, -th), P(j, 1, -th), [cl, cr, mul(cr, 0.6), mul(cl, 0.6)], out);
        const q = (jj: number): V3 => { const p = P(jj, 0); return [p[0], o.y - th * 0.2, p[2]]; };
        this.quad(P(j, 1, -th), P(j + 1, 1, -th), q(j + 1), q(j), under, [0, -1, 0]);
      }
    }
    const rw = 0.05 + o.ow * 0.014;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const pts: V3[] = [];
      for (let i = 0; i <= S; i++) { const v = i / S, e = 1 + 0.05 * v; pts.push([sx * lerp(o.iw, o.ow, v) / 2 * e, yv(v) + lift * v * v, sz * lerp(o.id, o.od, v) / 2 * e]); }
      const l = pts[S], p = pts[S - 1];
      pts.push([l[0] + (l[0] - p[0]) * 0.35, l[1] + lift * 0.45 + 0.05, l[2] + (l[2] - p[2]) * 0.35]);
      this.sweep(pts, rw, rw * 1.1, ridge);
    }
    if (o.cap !== false) this.ridgeTop(o.iw, o.y + o.h, rw * 1.3, ridge, o.id);
  }
  private ridgeTop(w: number, y: number, t: number, c: RGB, d = 0) {
    if (w < 0.25) {
      this.cyl(t * 1.8, t * 1.1, t * 1.6, 0, y - t * 0.5, 0, c, 8);
      this.ball(t * 1.25, 0, y + t * 1.9, 0, C(0xd9a441), { d: 1, flat: false });
      this.cyl(t * 0.6, 0.004, t * 3, 0, y + t * 2.6, 0, C(0xd9a441), 6);
      return;
    }
    if (d > 0.3) return;
    const pts: V3[] = [];
    for (let i = 0; i <= 8; i++) { const u = (i / 8) * 2 - 1; pts.push([u * (w / 2 + t * 0.8), y - t * 0.3 + Math.pow(Math.abs(u), 5) * t * 1.4, 0]); }
    this.sweep(pts, t, t * 1.5, c);
    for (const s of [-1, 1]) this.box(t * 0.9, t * 2.2, t * 1.1, s * (w / 2 + t * 0.5), y + t * 0.9, 0, c, { bev: t * 0.25 });
  }

  /** 兩面坡瓦頂，屋脊沿 x */
  gableRoof(o: { w: number; d: number; h: number; y: number; c: Col; ribs?: number; ridge?: Col; wall?: Col; over?: number; under?: Col; lift?: number }) {
    this.using(MT.tile, () => this.gableRoof_(o));
  }
  private gableRoof_(o: Parameters<Kit['gableRoof']>[0]) {
    this.cur = MT.tile; const c = col(o.c), K = Math.max(4, Math.round((o.ribs ?? 8) * 1.35)) * 2, S = 4, ridge = col(o.ridge ?? mul(c, 0.72)), under = col(o.under ?? 0x5a3b28), th = 0.05 + o.d * 0.015, lift = (o.lift ?? 0.06 * o.w) * 0.6;
    const yv = (v: number) => o.h * Math.pow(1 - v, 1.3);
    const dark = mul(c, 0.6), hi = mul(c, 1.12);
    for (const s of [1, -1]) {
      const P = (j: number, v: number, dy = 0): V3 => { const u = (j / K) * 2 - 1; return [u * o.w / 2, o.y + yv(v) + lift * Math.pow(Math.abs(u), 3) + (j % 2 ? 0.045 * Math.min(1, o.w / 1.8) : 0) + dy, s * v * o.d / 2]; };
      for (let j = 0; j < K; j++) {
        const cl = j % 2 ? hi : dark, cr = j % 2 ? dark : hi;
        for (let i = 0; i < S; i++) {
          const f = (i % 2 ? 0.95 : 1.05) * lerp(0.88, 1.05, i / S);
          this.quad(P(j, i / S), P(j + 1, i / S), P(j + 1, (i + 1) / S), P(j, (i + 1) / S), [mul(cl, f), mul(cr, f), mul(cr, f), mul(cl, f)], [0, 1, s * 0.4]);
        }
        this.quad(P(j, 1), P(j + 1, 1), P(j + 1, 1, -th), P(j, 1, -th), [cl, cr, mul(cr, 0.6), mul(cl, 0.6)], [0, 0, s]);
        this.quad(P(j, 1, -th), P(j + 1, 1, -th), P(j + 1, 0, -th), P(j, 0, -th), under, [0, -1, -s * 0.4]);
      }
      for (const e of [-1, 1]) {
        const pts: V3[] = []; for (let i = 0; i <= S; i++) { const p = P(e < 0 ? 0 : K, i / S, -th * 0.6); pts.push(p); }
        const t = 0.05 + o.w * 0.012; this.sweep(pts, t * 1.4, th + t, ridge);
      }
    }
    const ov = o.over ?? 0.12, wl = col(o.wall ?? 0xe9e4d8);
    const keep = this.mt; this.mt = null; this.cur = MT.plaster;
    for (const e of [-1, 1]) {
      const x = e * (o.w / 2 - ov); let last: V3 | null = null;
      for (let i = 0; i <= 8; i++) { const z = (i / 8) * 2 - 1, p: V3 = [x, o.y + yv(Math.abs(z)) - th * 0.4, z * o.d / 2 * 0.9]; if (last) this.quad([x, o.y - 0.12, last[2]], [x, o.y - 0.12, p[2]], p, last, wl, [e, 0, 0]); last = p; }
    }
    this.mt = keep; this.cur = MT.tile; const t = 0.05 + o.w * 0.02, pts: V3[] = [];
    for (let i = 0; i <= 8; i++) { const u = (i / 8) * 2 - 1; pts.push([u * (o.w / 2 + t * 0.6), o.y + o.h - t * 0.25 + (lift + t * 0.9) * Math.pow(Math.abs(u), 3), 0]); }
    this.sweep(pts, t, t * 1.3, ridge);
  }

  /** 歇山頂：上半人字、下半四面坡 */
  xieRoof(o: { w: number; d: number; h: number; y: number; c: Col; ribs?: number; ridge?: Col; wall?: Col; lift?: number; under?: Col }) {
    const iw = o.w * 0.72, id = o.d * 0.5;
    this.hipRoof({ iw, id, ow: o.w, od: o.d, h: o.h * 0.42, y: o.y, c: o.c, ribs: o.ribs, lift: o.lift ?? o.h * 0.22, ridge: o.ridge, under: o.under, cap: false });
    this.gableRoof({ w: iw * 1.04, d: id * 1.12, h: o.h * 0.62, y: o.y + o.h * 0.4, c: o.c, ribs: Math.round((o.ribs ?? 8) * 0.8), ridge: o.ridge, wall: o.wall ?? 0x9c3a22, over: 0.1, lift: 0.02 });
  }

  /** 單片葉：法線取自樹冠球面，受光較自然 */
  leaf(p: V3, n: V3, size: number, k: RGB, long = 1) {
    this.room(18); const R = this.rand, a = R() * 6.28, b = (R() - 0.5) * 2.4, ux = Math.cos(a) * size, uy = Math.sin(b) * size * 0.7, uz = Math.sin(a) * size, vx = -Math.sin(a) * size * long * Math.cos(b), vy = size * long * (0.35 + R() * 0.5), vz = Math.cos(a) * size * long * Math.cos(b);
    const q: V3[] = [[p[0] - ux, p[1] - uy, p[2] - uz], [p[0] + vx * 0.35, p[1] - vy, p[2] + vz * 0.35], [p[0] + ux, p[1] + uy, p[2] + uz], [p[0] - vx, p[1] + vy, p[2] - vz]], e = this.m.elements, l = Math.hypot(e[0], e[1], e[2]);
    const N: V3 = [(e[0] * n[0] + e[4] * n[1] + e[8] * n[2]) / l, (e[1] * n[0] + e[5] * n[1] + e[9] * n[2]) / l, (e[2] * n[0] + e[6] * n[1] + e[10] * n[2]) / l];
    // 三角形朝向與法線一致，雙面材質才不會反光
    const w = [0, 1, 2, 0, 2, 3], A = q[0], B = q[1], D = q[2], cx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), cy = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), cz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (cx * n[0] + cy * n[1] + cz * n[2] < 0) w.reverse();
    this.mts.fill(MT.leaf, this.n / 3, this.n / 3 + 6);
    for (const i of w) { const v = q[i], o = this.n; for (let d = 0; d < 3; d++) { this.pos[o + d] = e[d] * v[0] + e[4 + d] * v[1] + e[8 + d] * v[2] + e[12 + d]; this.nor[o + d] = N[d]; this.clr[o + d] = k[d]; } this.n += 3; }
  }
  /** 一團枝葉 */
  clump(x: number, y: number, z: number, r: number, c: Col, o: { sy?: number; n?: number; size?: number; vary?: number; core?: number } = {}) {
    const R = this.rand, k = col(c), sy = o.sy ?? 0.8, n = Math.round((o.n ?? 60) * DETAIL.leaf);
    this.using(MT.leaf, () => this.geom(new THREE.IcosahedronGeometry(r * (o.core ?? 0.5), 0), { x, y, z, sy, ry: R() * 6 }, mul(k, 0.3), { flat: false, grad: 0.4 }));
    for (let i = 0; i < n; i++) {
      const t = 1 - ((i + 0.5) / n) * 1.72, a = i * 2.39996 + R(), q = Math.sqrt(Math.max(0, 1 - t * t)), d = 0.5 + Math.sqrt(R()) * 0.6, N: V3 = [Math.cos(a) * q, t, Math.sin(a) * q];
      const sh = (0.62 + 0.42 * (t * 0.5 + 0.5)) * (1 + (R() - 0.5) * (o.vary ?? 0.5)) * lerp(0.42, 1.12, (d - 0.5) / 0.6);
      this.leaf([x + N[0] * r * d, y + N[1] * r * sy * d, z + N[2] * r * d], N, (o.size ?? 0.075) * (0.7 + R() * 0.6) / Math.sqrt(DETAIL.leaf), mul(k, sh));
    }
  }

  /** 岩體：不規則側面，帶崩塌稜角和層理；頂部收平以承托建築 */
  rock(x: number, y: number, z: number, r: number, h: number, c: Col, o: { n?: number; sx?: number; sz?: number; top?: Col; taper?: number; chamfer?: number; tint?: number; dark?: number; mt?: number; topMt?: number } = {}) {
    for (const q of this.cuts) { const l = this.lane(q, x, z); if (l.s > -0.4 && l.s < l.L - 0.05 && Math.abs(l.v) < q.w / 2 + 0.1) return; }
    const k = col(c), top = col(o.top ?? mul(k, 1.08)), R = this.rand, tp = o.taper ?? 0.8, ch = o.chamfer ?? 0.72, sd = R() * 90, small = Math.max(r, h * 0.5) < 0.6;
    const n = small ? 8 : Math.round(clamp(r * 13 * DETAIL.rock, 12, 46)), m = small ? 3 : Math.round(clamp(h * 6.5 * DETAIL.rock, 4, 26)), mt = o.mt ?? (k[0] > k[2] * 2 ? MT.strata : MT.rock);
    const ridge = Array.from({ length: 9 }, () => 0.86 + R() * 0.24);
    const P = (i: number, l: number): V3 => {
      const a = ((i % n) / n) * 6.2832, t = l / m, ca = Math.cos(a), sa = Math.sin(a), fr = ((a / 6.2832) * 9) % 9, i0 = Math.floor(fr), rr = lerp(ridge[i0], ridge[(i0 + 1) % 9], Math.abs(((fr - i0) * 2) - 1) < 0.35 ? 0.5 : fr - i0 < 0.5 ? 0.12 : 0.88);
      const cr = 1 - Math.abs(2 * noise(sd + ca * 2.4 + t * h * 0.35, sd + sa * 2.4 + t * h * 0.12) - 1), ledge = ((t * h * 1.15 + noise(sd + ca, sa + sd) * 1.4) % 1) * 0.07;
      const pr = lerp(1.08, tp, Math.pow(t, 0.75)) * (t > 0.88 ? lerp(1, ch, Math.pow((t - 0.88) / 0.12, 1.4)) : 1), q = r * rr * pr * (1 + (cr - 0.6) * 0.2 * (1 - t * 0.55) - ledge * (1 - t) + (fbm(sd + a * 4, t * h * 2.2) - 0.5) * 0.13 * (t > 0.99 ? 0.3 : 1));
      return this.trim([x + ca * q * (o.sx ?? 1), y + h * Math.min(1, t + (l && l < m ? (noise(i * 1.7 + sd, l * 1.3) - 0.5) * 0.5 / m : 0)), z + sa * q * (o.sz ?? 1)], x, z);
    };
    this.cur = mt; const G = Array.from({ length: m + 1 }, (_, l) => Array.from({ length: n + 1 }, (_, i) => P(i, l))), sh = 1 + (R() - 0.5) * (o.tint ?? 0.16), Nn = this.gridN(G, i => [Math.cos((i / n) * 6.2832), 0.15, Math.sin((i / n) * 6.2832)]);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 6.2832, H: V3 = [Math.cos(a), 0.15, Math.sin(a)];
      for (let l = 0; l < m; l++) { const d0 = lerp(o.dark ?? 0.72, 1.02, l / m) * sh, d1 = lerp(o.dark ?? 0.72, 1.02, (l + 1) / m) * sh; this.quad(G[l][i], G[l][i + 1], G[l + 1][i + 1], G[l + 1][i], [mul(k, d0), mul(k, d0), mul(k, d1), mul(k, d1)], H, small ? undefined : [Nn[l][i], Nn[l][i + 1], Nn[l + 1][i + 1], Nn[l + 1][i]]); }
    }
    this.cur = o.topMt ?? (typeof o.top === 'number' ? (tagOf(top) ?? (top[1] > top[0] ? MT.grass : mt)) : mt); const cen: V3 = [x, y + h, z];
    for (let i = 0; i < n; i++) this.tri(G[m][i], G[m][i + 1], cen, top, undefined, undefined, [0, 1, 0]);
  }

  /** 山峰：極座標高度場，脊線分叉、溝壑侵蝕；snow 為雪線比例 */
  peak(x: number, z: number, r: number, h: number, o: { woods?: number; c: Col; c2?: Col; snow?: number; n?: number; dome?: number; sx?: number; sz?: number; y?: number }) {
    const R = this.rand, k = col(o.c), k2 = col(o.c2 ?? mul(k, 0.7)), sd = R() * 200, n = Math.round((o.dome ? 40 : 68) * DETAIL.rock), m = Math.round((o.dome ? 18 : 30) * DETAIL.rock), y0 = o.y ?? 0, nr = 5 + Math.floor(R() * 3), ph = R() * 6.28;
    const P = (i: number, l: number): V3 => {
      const a = ((i % n) / n) * 6.2832, s = 1 - Math.pow(l / m, o.dome ? 0.8 : 1.12), ca = Math.cos(a), sa = Math.sin(a);
      const wob = noise(sd + ca * 1.5 + s, sd + sa * 1.5) * 1.6, rd = 1 - Math.abs(Math.sin(a * nr * 0.5 + ph + wob + s * 0.9)), sub = 1 - Math.abs(2 * noise(sd + ca * s * 7, sd + sa * s * 7) - 1), fine = fbm(sd + ca * s * r * 1.6, sd + sa * s * r * 1.6) - 0.5;
      const q = s * r * (1 + (noise(sd + ca * 1.3, sd + sa * 1.3) - 0.5) * 0.3);
      const hh = o.dome ? Math.pow(Math.max(0, 1 - Math.pow(s, 2.3)), 0.72) * (1 + 0.16 * (sub - 0.5) + 0.12 * fine) : Math.pow(1 - s, 1.28) * (1 + 0.3 * fine * s) + s * (1 - s) * (0.62 * (rd - 0.35) + 0.34 * (sub - 0.55));
      const px = x + ca * q * (o.sx ?? 1), pz = z + sa * q * (o.sz ?? 1); let py = y0 + h * Math.max(0, hh) - (l === 0 ? 0.1 : 0);
      for (const c of this.cuts) { const w = this.lane(c, px, pz); if (w.s > -0.7 && w.s < w.L + 1.9 && Math.abs(w.v) < c.w / 2 + 0.6) py = Math.min(py, c.b[1] * clamp(w.s / w.L) - 0.2); }
      return [px, py, pz];
    };
    const G = Array.from({ length: m + 1 }, (_, l) => Array.from({ length: n + 1 }, (_, i) => P(i, l)));
    const Nn = this.gridN(G, i => [Math.cos((i / n) * 6.2832) * 0.5, 1, Math.sin((i / n) * 6.2832) * 0.5]);
    for (let i = 0; i < n; i++) for (let l = 0; l < m; l++) {
      const A = G[l][i], B = G[l][i + 1], Cc = G[l + 1][i + 1], D = G[l + 1][i], a = ((i + 0.5) / n) * 6.2832, H: V3 = [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5];
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2], ny = Math.abs(uz * vx - ux * vz) / (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) + 1e-9), t = ((A[1] + Cc[1]) / 2 - y0) / h, nz = noise(sd + A[0] * 1.7, sd + A[2] * 1.7);
      let f: RGB, green = false;
      if (o.snow) { this.cur = MT.alpine; f = mix(k2, k, clamp(t * 0.7 + nz * 0.4)); }
      else if (o.dome && ny > 0.42 + (nz - 0.5) * 0.3) { green = true; this.cur = MT.rock; f = mix(mix(C(0x6f7268), C(0x8b8d80), nz), C(0x6c7f56), 0.3); }
      else { this.cur = MT.rock; f = o.dome ? mix(C(0x6f7268), C(0x8b8d80), nz) : mix(k2, k, clamp(t * 0.7 + nz * 0.4)); }
      this.quad(A, B, Cc, D, f, H, [Nn[l][i], Nn[l][i + 1], Nn[l + 1][i + 1], Nn[l + 1][i]]);
      // 山坡上的林木
      if (green && o.woods && R() < o.woods) { const s = 0.12 + R() * 0.13; this.clump(A[0], A[1] + s * 0.3, A[2], s, mul(mix(k2, k, R()), 0.85 + R() * 0.4), { sy: 0.95, n: 30, size: 0.042 }); }
    }
  }

  /** 石階，由低點到高點，兩側有垂帶 */
  stairs(a: V3, b: V3, w: number, c: Col, o: { rail?: Col; base?: number; step?: number } = {}) {
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), H = b[1] - a[1], n = Math.max(2, Math.round(H / (o.step ?? 0.17))), ry = Math.atan2(dx, dz), base = o.base ?? a[1] - 0.1, k = col(c), pm = this.mt; this.mt = MT.stone;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, y = a[1] + (H * (i + 1)) / n, yb = base;
      this.box(w + (i % 3 - 1) * 0.012, y - yb, L / n + 0.01, a[0] + dx * t, yb, a[2] + dz * t, mul(k, i % 2 ? 0.95 : 1.04), { ry, top: mul(k, 1.14) });
    }
    const px = Math.cos(ry), pz = -Math.sin(ry);
    for (const s of [-1, 1]) {
      const p = (t: number, d: number): V3 => [a[0] + dx * t + px * s * (w / 2 + 0.09), a[1] + H * t + d, a[2] + dz * t + pz * s * (w / 2 + 0.09)];
      this.sweep([p(-0.02, -0.5), p(1.02, -0.5)], 0.2, 0.86, o.rail ?? mul(k, 0.9));
    }
    this.mt = pm;
  }

  build(mat: THREE.Material) {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n), 3));
    const q = new Int16Array(n), c = new Uint16Array((n / 3) * 4);
    for (let i = 0; i < n; i++) { q[i] = Math.round(clamp(this.nor[i], -1, 1) * 32767); }
    for (let i = 0; i < n / 3; i++) { for (let d = 0; d < 3; d++) c[i * 4 + d] = Math.round(clamp(this.clr[i * 3 + d]) * 65535); c[i * 4 + 3] = Math.round((this.mts[i] / 16) * 65535); }
    g.setAttribute('normal', new THREE.BufferAttribute(q, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    this.pos = this.nor = this.clr = new Float32Array(0);
    return m;
  }
}
