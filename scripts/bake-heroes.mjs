// 角色塑像：用距離場（SDF）塑形，再轉成網格，輸出 src/heroes.bin
// 執行：node scripts/bake-heroes.mjs
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const { sin, cos, abs, min, max, sqrt, hypot, atan2, pow, PI, floor, round } = Math;
const cl = (v, a = 0, b = 1) => min(b, max(a, v)), lp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const hsh = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
const ns = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z), u = ss(0, 1, x - i), v = ss(0, 1, y - j), w = ss(0, 1, z - k); const g = (a, b, c) => hsh(i + a, j + b, k + c); return lp(lp(lp(g(0, 0, 0), g(1, 0, 0), u), lp(g(0, 1, 0), g(1, 1, 0), u), v), lp(lp(g(0, 0, 1), g(1, 0, 1), u), lp(g(0, 1, 1), g(1, 1, 1), u), v), w); };
const el = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = hypot(a, b, c), k1 = hypot(a / rx, b / ry, c / rz); return k1 < 1e-9 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
const rc = (x, y, z, A, B, ra, rb) => { const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], t = cl(((x - A[0]) * dx + (y - A[1]) * dy + (z - A[2]) * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(x - A[0] - dx * t, y - A[1] - dy * t, z - A[2] - dz * t) - lp(ra, rb, t); };
const hex = h => [(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map(v => (v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)));
const mx = (a, b, t) => a.map((v, i) => lp(v, b[i], t)), ml = (a, f) => a.map(v => v * f);
/** 剖面表：[y, rx, rz, zc]，Catmull-Rom 內插 */
const prof = T => y => { let i = 0; while (i < T.length - 2 && y < T[i + 1][0]) i++; const a = T[max(0, i - 1)], b = T[i], c = T[i + 1], d = T[min(T.length - 1, i + 2)], t = cl((b[0] - y) / (b[0] - c[0])); return [1, 2, 3].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)); };
const bez = (P, n) => Array.from({ length: n + 1 }, (_, i) => { let q = P.map(p => p.slice()); const t = i / n; while (q.length > 1) q = q.slice(1).map((p, k) => p.map((v, j) => lp(q[k][j], v, t))); return q[0]; });

// ───── 網格輸出 ─────
class Out {
  parts = [];
  /** 表面網（surface nets） */
  sdf({ bb, vox, f, col, rm = [0.85, 0], face = false, fine = false }) {
    vox *= fine ? 0.92 : face ? 1.12 : vox < 0.0065 ? 1.2 : 1.42; // 控制面數
    const [a, b] = bb, n = [0, 1, 2].map(i => Math.ceil((b[i] - a[i]) / vox) + 2), [X, Y, Z] = n, V = new Float32Array(X * Y * Z), id = (i, j, k) => i + X * (j + Y * k), px = i => a[0] + (i - 0.5) * vox, py = i => a[1] + (i - 0.5) * vox, pz = i => a[2] + (i - 0.5) * vox;
    for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) V[id(i, j, k)] = f(px(i), py(j), pz(k));
    const map = new Int32Array(X * Y * Z).fill(-1), pos = [], nor = [], clr = [], ix = [];
    for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
      let m = 0; const c = []; for (let q = 0; q < 8; q++) { const v = V[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; c.push(v); if (v < 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (let q = 0; q < 8; q++) for (const s of [1, 2, 4]) if (!(q & s)) { const r = q | s; if ((c[q] < 0) !== (c[r] < 0)) { const t = c[q] / (c[q] - c[r]); sx += (q & 1) + (s === 1 ? t : 0); sy += ((q >> 1) & 1) + (s === 2 ? t : 0); sz += (q >> 2) + (s === 4 ? t : 0); cnt++; } }
      const x = px(i) + (sx / cnt) * vox, y = py(j) + (sy / cnt) * vox, z = pz(k) + (sz / cnt) * vox, e = vox * 0.6;
      let nx = f(x + e, y, z) - f(x - e, y, z), ny = f(x, y + e, z) - f(x, y - e, z), nz = f(x, y, z + e) - f(x, y, z - e); const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      map[id(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(nx, ny, nz); clr.push(...col(x, y, z, nx, ny, nz));
    }
    const q4 = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? ix.push(a, c, b, a, d, c) : ix.push(a, b, c, a, c, d); };
    for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
      const s = V[id(i, j, k)] < 0;
      if (s !== V[id(i + 1, j, k)] < 0) q4(map[id(i, j - 1, k - 1)], map[id(i, j, k - 1)], map[id(i, j, k)], map[id(i, j - 1, k)], !s);
      if (s !== V[id(i, j + 1, k)] < 0) q4(map[id(i - 1, j, k - 1)], map[id(i - 1, j, k)], map[id(i, j, k)], map[id(i, j, k - 1)], !s);
      if (s !== V[id(i, j, k + 1)] < 0) q4(map[id(i - 1, j - 1, k)], map[id(i, j - 1, k)], map[id(i, j, k)], map[id(i - 1, j, k)], !s);
    }
    this.add(pos, nor, clr, ix, rm, face);
  }
  add(pos, nor, clr, ix, rm, face = false) { if (pos.length / 3 > 65535) throw new Error('part too big ' + pos.length / 3); if (ix.length) this.parts.push({ pos, nor, clr, ix, rm, face }); }
  /** 沿路徑的橢圓管 */
  tube(P, R, c, rm, seg = 8, fl = 1, up = [0, 1, 0]) {
    const pos = [], nor = [], clr = [], ix = [], n = P.length; let U = up;
    P.forEach((p, i) => {
      const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)]; let t = b.map((v, k) => v - a[k]); const l = hypot(...t); t = t.map(v => v / l);
      let s = [t[1] * U[2] - t[2] * U[1], t[2] * U[0] - t[0] * U[2], t[0] * U[1] - t[1] * U[0]]; let q = hypot(...s); if (q < 1e-3) { s = [1, 0, 0]; q = 1; } s = s.map(v => v / q); const w = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]; U = w;
      const r = typeof R === 'function' ? R(i / (n - 1)) : R, k = typeof c === 'function' ? c(i / (n - 1)) : c;
      for (let j = 0; j < seg; j++) { const h = (j / seg) * 2 * PI, C = cos(h), S = sin(h); for (let d = 0; d < 3; d++) pos.push(p[d] + r * (s[d] * C + w[d] * S * fl)); const m = [0, 1, 2].map(d => s[d] * C * fl + w[d] * S), z = hypot(...m); nor.push(...m.map(v => v / z)); clr.push(...k); }
      if (i) for (let j = 0; j < seg; j++) { const A = (i - 1) * seg + j, B = (i - 1) * seg + ((j + 1) % seg); ix.push(A, B, B + seg, A, B + seg, A + seg); }
    });
    for (const [e, sg] of [[0, 1], [n - 1, -1]]) for (let j = 1; j < seg - 1; j++) sg > 0 ? ix.push(e * seg, e * seg + j + 1, e * seg + j) : ix.push(e * seg, e * seg + j, e * seg + j + 1);
    this.add(pos, nor, clr, ix, rm);
  }
  /** 飄帶：side 為寬度方向 */
  ribbon(P, w, c, side, rm = [0.7, 0], tip = null) {
    const pos = [], nor = [], clr = [], ix = [], n = P.length, W = 4;
    P.forEach((p, i) => { const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], t = b.map((v, k) => v - a[k]), u = i / (n - 1), s = typeof side === 'function' ? side(u) : side; let m = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]]; const l = hypot(...m) || 1; m = m.map(v => v / l); const ww = typeof w === 'function' ? w(u) : w;
      for (let j = 0; j <= W; j++) { const q = j / W - 0.5, bow = (0.25 - q * q) * ww * 0.35; pos.push(...p.map((v, k) => v + s[k] * q * ww + m[k] * bow)); const nn = m.map((v, k) => v - s[k] * q * -0.7), z = hypot(...nn); nor.push(...nn.map(v => v / z)); clr.push(...(tip && u > 0.9 ? tip : abs(q) > 0.4 && tip ? tip : ml(c, 0.9 + 0.14 * sin(u * 9 + q * 3)))); }
      if (i) for (let j = 0; j < W; j++) { const A = (i - 1) * (W + 1) + j; ix.push(A, A + 1, A + W + 2, A, A + W + 2, A + W + 1); } });
    this.add(pos, nor, clr, ix, rm);
  }
  bin() {
    const bufs = []; let vt = 0, tr = 0; const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v); bufs.push(b); }; u32(this.parts.length);
    for (const p of this.parts) {
      const n = p.pos.length / 3; vt += n; tr += p.ix.length / 3; u32(n); u32(p.ix.length); u32((p.face ? 1 : 0) | (round(p.rm[0] * 255) << 8) | (round(p.rm[1] * 255) << 16));
      // 座標量化到 0.05 mm；分軸存放以利壓縮
      const P = new Int16Array(n * 3), N = new Int8Array(n * 3), C = new Uint8Array(n * 3); for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { P[k * n + i] = round(p.pos[i * 3 + k] * 16000); N[k * n + i] = round(cl(p.nor[i * 3 + k], -1, 1) * 127); C[k * n + i] = round(sqrt(cl(p.clr[i * 3 + k])) * 255); }
      // 索引存差值
      const I = new Int32Array(p.ix.length); let last = 0; p.ix.forEach((v, i) => { I[i] = v - last; last = v; }); const Z = new Uint16Array(I.length); I.forEach((v, i) => (Z[i] = v & 0xffff));
      for (const a of [P, Z, N, C]) { const b = Buffer.from(a.buffer); bufs.push(b); const pad = (4 - (b.length % 4)) % 4; if (pad) bufs.push(Buffer.alloc(pad)); }
    }
    return { buf: Buffer.concat(bufs), vt, tr };
  }
}

// ───── 人體零件 ─────
const HC = 1.615; // 頭部中心高
function head(o, h) {
  const w = h.wide ?? 1, jaw = h.jaw ?? 1, soft = h.soft ?? 0;
  const f = (x, y, z) => {
    const X = abs(x); let d = el(x, y, z, 0, 1.648, -0.014, 0.077 * w, 0.094, 0.097);
    d = smin(d, el(x, y, z, 0, 1.588, 0.024, (0.0605 - soft * 0.0045) * w, 0.083, 0.066), 0.04);
    d = smin(d, el(x, y, z, 0, 1.528, 0.056, 0.022 * jaw, 0.017, 0.021), 0.035);
    if (jaw > 1) d = smin(d, el(X, y, z, 0.043, 1.552, 0.01, 0.018, 0.022, 0.03), 0.03);
    d = smin(d, el(X, y, z, 0.041 * w, 1.597, 0.052, 0.021, 0.017, 0.022), 0.03);
    d = smax(d, -el(X, y, z, 0.032, 1.623, 0.104, 0.021, 0.0125, 0.019), 0.018);
    d = smin(d, el(x, y, z, 0, 1.645, 0.076, 0.048, 0.009, 0.0125 + (jaw > 1 ? 0.003 : 0)), 0.018);
    d = smin(d, el(X, y, z, 0.0315, 1.6205, 0.0765, 0.0165, 0.0098, 0.0125), 0.006);
    d = smin(d, rc(x, y, z, [0, 1.633, 0.083], [0, 1.594, 0.1035], 0.0056, 0.0079 - soft * 0.0014), 0.012);
    d = smin(d, el(X, y, z, 0.0086, 1.5885, 0.0945, 0.0058 - soft * 0.0008, 0.0053, 0.008), 0.007);
    d = smin(d, el(x, y, z, 0, 1.5665, 0.0815, 0.021, 0.0052, 0.0098), 0.007); d = smin(d, el(x, y, z, 0, 1.5575, 0.0798, 0.0172, 0.0058 + soft * 0.001, 0.0102), 0.005);
    d = smax(d, -el(x, y, z, 0, 1.5622, 0.0945, 0.023, 0.0011, 0.006), 0.003);
    d = smin(d, el(X, y, z, 0.079 * w, 1.61, -0.008, 0.0095, 0.029, 0.0165), 0.008);
    return smin(d, rc(x, y, z, [0, 1.54, -0.018], [0, 1.4, -0.026], 0.049 * (jaw > 1 ? 1.12 : 0.88), 0.058 * (jaw > 1 ? 1.12 : 0.9)), 0.03);
  };
  o.sdf({ bb: [[-0.1, 1.39, -0.12], [0.1, 1.755, 0.125]], vox: 0.0046, f, rm: [0.52, 0], face: true, col: () => [1, 1, 1] });
}
/** 包頭的髮，strand 溝紋收向髮髻 */
function hairCap(o, c, { knot = [0, 1.76, -0.05], line = 1.682, thick = 0.013, side = 0.082, nape = 1.53 }) {
  const f = (x, y, z) => {
    let d = el(x, y, z, 0, 1.65, -0.017, 0.077 + thick, 0.094 + thick, 0.099 + thick); d = smin(d, el(x, y, z, 0, 1.585, -0.052, 0.062, 0.07, 0.052), 0.04);
    d = smax(d, -el(x, y, z, 0, line - 0.084, 0.105, side, 0.086, 0.112), 0.012); d = smax(d, nape - y, 0.012);
    const a = atan2(x, z - knot[2]), b = atan2(y - 1.6, z - knot[2]); return d + 0.0021 * sin(a * 44 + ns(x * 20, y * 20, z * 20) * 3) + 0.0012 * sin(a * 91 + b * 5);
  };
  o.sdf({ bb: [[-0.11, nape - 0.02, -0.15], [0.11, 1.775, 0.11]], vox: 0.0058, f, rm: [0.5, 0], col: (x, y, z) => ml(c, 0.75 + 0.5 * ns(x * 90, y * 14, z * 90)) });
}
const strand = (o, c, P, r0, r1, n = 10, fl = 0.55) => o.tube(bez(P, n), t => lp(r0, r1, pow(t, 1.4)) * (0.35 + 0.65 * min(1, t * 6 + 0.2)), t => ml(c, 0.85 + 0.35 * sin(t * 7)), [0.42, 0], 7, fl, [0, 0, 1]);

/** 上身交領袍 */
function torso(o, h, { T, c, trim, inner, y0 = 1.03, pat }) {
  const P = prof(T), xb = y => lp(0.068, -0.085, (1.475 - y) / 0.34);
  const zone = (x, y, z) => { if (z < 0) return 0; const b = xb(y), i = -b; if (abs(x - b) < 0.0165 && y > y0 + 0.02) return 2; if (x < b && abs(x - i) < 0.0165 && y > 1.24) return 3; if (x < b + 0.002 && x > i && y > 1.3) return 4; if (x < b) return 1; return 0; };
  const f = (x, y, z) => {
    const [rx, rz, zc] = P(cl(y, y0, 1.5)); let d = (hypot(x / rx, (z - zc) / rz) - 1) * min(rx, rz);
    for (const s of [-1, 1]) d = smin(d, rc(x, y, z, [s * 0.075, 1.425, -0.018], [s * h.sh, 1.392, -0.018], 0.052, 0.054 * h.arm), 0.05);
    if (h.bust) for (const s of [-1, 1]) d = smin(d, el(x, y, z, s * 0.052, 1.262, 0.072, 0.05, 0.052, 0.042), 0.045);
    if (z > -0.02) { const b = xb(y), w2 = ss(0.021, 0.013, abs(x - b)) * ss(y0, y0 + 0.03, y), w3 = ss(0.021, 0.013, abs(x + b)) * ss(1.23, 1.25, y) * ss(b + 0.004, b - 0.004, x), v = ss(b - 0.004, b + 0.004, x) * 0 + ss(1.29, 1.31, y) * ss(-b - 0.004, -b + 0.004, x) * ss(b + 0.004, b - 0.004, x); d -= max(0.0055 * w2, 0.003 * w3) - 0.01 * v * (1 - max(w2, w3)); }
    d += 0.0035 * sin(x * 46 + y * 38 + ns(x * 9, y * 9, z * 9) * 6) * ss(1.36, 1.08, y) + 0.003 * sin(abs(x) * 60 - y * 70) * ss(0.09, 0.17, abs(x));
    return smax(smax(d, y0 - y, 0.01), y - 1.468 - 0.02 * ss(0.03, -0.06, z), 0.01);
  };
  o.sdf({ bb: [[-0.27, y0 - 0.02, -0.17], [0.27, 1.51, 0.18]], vox: 0.0078, fine: true, f, rm: [0.86, 0], col: (x, y, z) => { const n = 0.88 + 0.2 * ns(x * 30, y * 30, z * 30); let k = pat ? pat(x, y, z, c) : c; if (z > 0) { const b = xb(y), v = ss(1.29, 1.31, y) * ss(-b - 0.004, -b + 0.004, x) * ss(b + 0.004, b - 0.004, x); k = mx(k, inner, v); k = mx(k, trim, max(ss(0.021, 0.013, abs(x - b)) * ss(y0, y0 + 0.03, y), ss(0.021, 0.013, abs(x + b)) * ss(1.23, 1.25, y) * ss(b + 0.004, b - 0.004, x))); } return ml(k, n); } });
  // 後領
  o.tube(bez([[-0.066, 1.468, 0.03], [-0.085, 1.5, -0.075], [0.085, 1.5, -0.075], [0.066, 1.468, 0.03]], 14), 0.019, trim, [0.86, 0], 8, 0.5);
}
/** 裙擺、袍身：衣褶由腰向下漸大 */
function skirt(o, { T, y0, y1, c, trim, band = 0.05, n = 7, amp = 0.03, open = null, seed = 0, wind = 0, vox = 0.0118, grad = null }) {
  const P = prof(T), fold = (a, y) => { const u = cl((y1 - y) / (y1 - y0)), w = ns(a * 1.2 + seed, y * 1.8, seed) * 2.4; return pow(u, 0.75) * (amp * (pow(abs(sin(a * n * 0.5 + w + seed)), 0.65) - 0.62) + amp * 0.34 * sin(a * n * 1.9 + w * 1.7 + 1.3)); };
  const f = (x, y, z) => { const u = cl((y1 - y) / (y1 - y0)), xx = x - wind * u * u, [rx, rz, zc] = P(cl(y, y0, y1)), a = atan2(xx, z - zc); let d = (hypot(xx / rx, (z - zc) / rz) - 1) * min(rx, rz) - fold(a, y); if (open !== null) { const e = a - open - 0.12 * sin(y * 4), s = ss(-0.015, 0.02, e) * (e < 1.5 ? 1 : 0); d += 0.013 * s * u; } const hem = y0 + 0.012 * sin(a * n + seed); d = smax(d, hem - y, 0.012); return d; };
  const [mxr] = [max(...T.map(t => max(t[1], t[2]))) + amp + abs(wind) + 0.03];
  o.sdf({ bb: [[-mxr, y0 - 0.03, -mxr - 0.03], [mxr, y1 + 0.02, mxr + 0.03]], vox, f, rm: [0.88, 0], col: (x, y, z) => { const u = cl((y1 - y) / (y1 - y0)), a = atan2(x - wind * u * u, z), k = fold(a, y) / amp, s = 0.8 + 0.3 * cl(k + 0.55), isT = y < y0 + band || (open !== null && abs(a - open - 0.12 * sin(y * 4)) < 0.05 / max(0.12, hypot(x, z)) * 0.5); let b = isT ? trim : c; if (grad && !isT) b = mx(c, grad, pow(u, 1.6)); if (y < y0 + band * 1.35 && y > y0 + band) b = ml(trim, 0.7); return ml(b, s * (0.92 + 0.14 * ns(x * 34, y * 34, z * 34))); } });
}
function sash(o, T, y0, y1, c, rim, bulge = 0.012) { const P = prof(T); o.sdf({ bb: [[-0.24, y0 - 0.02, -0.2], [0.24, y1 + 0.02, 0.2]], vox: 0.0085, rm: [0.7, 0], f: (x, y, z) => { const [rx, rz, zc] = P(y); const d = (hypot(x / rx, (z - zc) / rz) - 1) * min(rx, rz) - bulge - 0.0025 * sin(y * 300 + x * 18); return smax(d, abs(y - (y0 + y1) / 2) - (y1 - y0) / 2, 0.012); }, col: (x, y, z) => (y > y1 - 0.013 || y < y0 + 0.013 ? rim : ml(c, 0.85 + 0.25 * ns(x * 30, y * 60, z * 30))) }); }
/** 袖：S 肩、E 肘、W 腕；drape 為袖口下垂長度 */
function sleeve(o, { S, E, W, r0, r1, drape = 0, c, trim, cuff = 0.86, amp = 0.006, vox = 0.0098, seed = 0, fl = 0 }) {
  const path = bez([S, E.map((v, i) => 2 * v - (S[i] + W[i]) / 2), W], 12), segs = path.map((p, i) => { const t = i / 12; return { p, r: lp(r0, r1, t), h: drape * pow(cl((t - 0.3) / 0.7), 1.3) }; });
  const near = (x, y, z) => { let b = 1e9, t = 0; for (let i = 0; i < 12; i++) { const A = path[i], B = path[i + 1], d = B.map((v, k) => v - A[k]), q = cl(((x - A[0]) * d[0] + (max(y, A[1] - 0) - A[1]) * d[1] + (z - A[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)), m = hypot(x - A[0] - d[0] * q, z - A[2] - d[2] * q); const e = hypot(m, (y - A[1] - d[1] * q) * (drape ? 0.12 : 1)); if (e < b) { b = e; t = (i + q) / 12; } } return t; };
  const f = (x, y, z) => { let d = 1e9; for (let i = 0; i < 12; i++) d = smin(d, rc(x, y, z, path[i], path[i + 1], segs[i].r, segs[i + 1].r), 0.012); if (drape) for (const s of segs) if (s.h > 0.01) d = smin(d, rc(x, y, z, s.p, [s.p[0], s.p[1] - s.h, s.p[2] - s.h * 0.06], s.r * 0.74, 0.021), 0.055); return d + amp * 0.55 * sin(y * 74 + abs(x) * 46 + z * 38 + seed + ns(x * 12, y * 12, z * 12) * 5) + amp * 0.4 * sin((x + z) * 120 + seed + ns(x * 20, y * 5, z * 20) * 3); };
  const mn = [0, 1, 2].map(k => min(...segs.map(s => s.p[k])) - max(r0, r1) - 0.02), mxx = [0, 1, 2].map(k => max(...segs.map(s => s.p[k])) + max(r0, r1) + 0.02); mn[1] -= drape + 0.01; mn[2] -= 0.02;
  o.sdf({ bb: [mn, mxx], vox, f, rm: [0.86, 0], col: (x, y, z, nx, ny) => { const t = near(x, y, z); return ml(t > cuff ? trim : c, (0.84 + 0.12 * ny) * (0.9 + 0.2 * ns(x * 32, y * 32, z * 32))); } });
}
/** 握拳的手：U 為握物方向，F 為指節朝向 */
function hand(o, W, H, U, F, skin, s = 1) {
  const nm = v => { const l = hypot(...v); return v.map(q => q / l); }; const u = nm(U); let f = nm(F); const dt = u[0] * f[0] + u[1] * f[1] + u[2] * f[2]; f = nm(f.map((v, i) => v - u[i] * dt)); const r = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]], at = (a, b, c) => H.map((v, i) => v + (r[i] * a + u[i] * b + f[i] * c) * s);
  const pt = [[at(-0.022, 0, -0.004), at(0.016, 0, -0.008)]], fg = [-0.029, -0.0095, 0.0095, 0.028].map((b, i) => [at(0.024, b, 0.012), at(-0.012, b * 0.94, 0.028 - abs(i - 1.5) * 0.002), at(-0.028, b * 0.9, 0.006)]), th = [at(0.02, 0.03, 0.002), at(-0.006, 0.038, 0.034)];
  const sd = (x, y, z) => { let d = rc(x, y, z, pt[0][0], pt[0][1], 0.026 * s, 0.028 * s); d = smin(d, rc(x, y, z, W, H, 0.024 * s, 0.024 * s), 0.02); for (const g of fg) d = min(smin(d, rc(x, y, z, g[0], g[1], 0.0108 * s, 0.0102 * s), 0.004), rc(x, y, z, g[1], g[2], 0.0102 * s, 0.0092 * s)); return smin(d, rc(x, y, z, th[0], th[1], 0.0115 * s, 0.0092 * s), 0.004); };
  o.sdf({ bb: [[0, 1, 2].map(k => min(W[k], H[k]) - 0.06), [0, 1, 2].map(k => max(W[k], H[k]) + 0.06)], vox: 0.0052, f: sd, rm: [0.55, 0], col: (x, y, z) => ml(skin, 0.9 + 0.12 * ns(x * 60, y * 60, z * 60)) });
}
function boots(o, c, sole, y1, L) { for (const [s, x, z, yaw] of L) { const f = (X, y, Z) => { const dx = X - x, dz = Z - z, u = dx * cos(yaw) - dz * sin(yaw), v = dx * sin(yaw) + dz * cos(yaw); let d = el(u, y, v, 0, 0.045, 0.075, 0.042, 0.042, 0.105); d = smin(d, rc(u, y, v, [0, 0.06, -0.005], [s * 0.005, y1, -0.02], 0.045, 0.058), 0.04); return smax(d - 0.0025 * sin(y * 90 + v * 40), 0.004 - y, 0.006); }; o.sdf({ bb: [[x - 0.13, -0.01, z - 0.12], [x + 0.13, y1 + 0.07, z + 0.23]], vox: 0.0095, f, rm: [0.62, 0], col: (a, y) => (y < 0.022 ? sole : c) }); } }

const SK = hex(0xe0ac85), SKF = hex(0xeec3a4);
// ───── 郭靖 ─────
function guo() {
  const o = new Out(), hr = hex(0x17110e), robe = hex(0x7a5a3c), dk = hex(0x3b2a1e), red = hex(0x7d2a20), lea = hex(0x4a2e1c), metal = hex(0x9a8a62);
  head(o, { jaw: 1.35, wide: 1.05 }); const h = { sh: 0.174, arm: 1.0 };
  const T = [[1.5, 0.075, 0.075, -0.02], [1.43, 0.15, 0.09, -0.018], [1.34, 0.176, 0.116, -0.004], [1.22, 0.166, 0.115, 0], [1.1, 0.148, 0.108, 0], [1.03, 0.15, 0.112, 0]];
  torso(o, h, { T, c: robe, trim: dk, inner: hex(0xcfc6b4) });
  skirt(o, { T: [[1.06, 0.152, 0.114, 0], [0.95, 0.175, 0.135, 0], [0.7, 0.205, 0.165, 0], [0.45, 0.24, 0.2, 0]], y0: 0.45, y1: 1.06, c: robe, trim: dk, n: 6, amp: 0.024, open: 0.3, band: 0.035, seed: 2 });
  for (const s of [-1, 1]) o.sdf({ bb: [[s * 0.1 - 0.12, 0.28, -0.13], [s * 0.1 + 0.12, 0.66, 0.14]], vox: 0.011, f: (x, y, z) => rc(x, y, z, [s * 0.085, 0.66, 0], [s * 0.108, 0.34, s * 0.02], 0.085, 0.07) + 0.006 * sin(y * 70 + x * 40 + z * 20), rm: [0.9, 0], col: (x, y, z) => ml(hex(0x4c4136), 0.85 + 0.3 * ns(x * 30, y * 30, z * 30)) });
  boots(o, lea, hex(0x1c1613), 0.37, [[-1, -0.11, -0.02, -0.3], [1, 0.11, 0.02, 0.3]]);
  sash(o, T, 1.0, 1.085, lea, metal, 0.016); o.sdf({ bb: [[-0.06, 0.98, 0.09], [0.06, 1.1, 0.17]], vox: 0.006, f: (x, y, z) => max(hypot(x, y - 1.042) - 0.036, abs(z - 0.128) - 0.011) + 0.002 * cos(atan2(x, y - 1.042) * 8), rm: [0.38, 0.8], col: () => metal });
  // 獸皮披肩
  o.sdf({ bb: [[-0.27, 1.3, -0.16], [0.27, 1.52, 0.14]], vox: 0.0085, f: (x, y, z) => { let d = min(...[-1, 1].map(s => rc(x, y, z, [s * 0.09, 1.452, -0.03], [s * 0.19, 1.412, -0.025], 0.05, 0.066))); d = smin(d, rc(x, y, z, [-0.1, 1.45, -0.075], [0.1, 1.45, -0.075], 0.048, 0.048), 0.04); d = smax(d, -(hypot(x, (z - 0.02) * 1) - 0.072), 0.02); return d - 0.006 * ns(x * 130, y * 60, z * 130); }, rm: [0.98, 0], col: (x, y, z) => mx(hex(0x4f3a29), hex(0x8b6f52), ns(x * 110, y * 45, z * 110)) });
  const wl = [0.352, 1.04, 0.19], wr = [-0.215, 1.05, 0.15];
  sleeve(o, { S: [0.19, 1.39, -0.015], E: [0.3, 1.16, -0.03], W: wl, r0: 0.054, r1: 0.038, c: robe, trim: lea, cuff: 0.7 }); sleeve(o, { S: [-0.19, 1.39, -0.015], E: [-0.335, 1.17, -0.04], W: wr, r0: 0.054, r1: 0.038, c: robe, trim: lea, cuff: 0.7, seed: 2 });
  hand(o, wl, [0.366, 1.012, 0.232], [0.05, 1, 0.1], [0.3, 0, 1], SK, 1.12); hand(o, wr, [-0.176, 1.036, 0.165], [0.2, 1, 0.1], [0.6, 0, 1], SK, 1.12);
  // 弓、箭囊
  const B = bez([[0.33, 0.28, 0.12], [0.4, 0.45, 0.42], [0.36, 0.9, 0.18], [0.37, 1.05, 0.27], [0.36, 1.2, 0.2], [0.4, 1.62, 0.44], [0.33, 1.78, 0.14]], 40); o.tube(B, t => 0.0125 + 0.006 * sin(t * PI) + (abs(t - 0.5) < 0.06 ? 0.004 : 0), t => (abs(t - 0.5) < 0.07 ? red : ml(hex(0x5a3218), 0.8 + 0.4 * ns(t * 40, 0, 0))), [0.45, 0], 8); o.tube([[0.33, 0.29, 0.12], [0.332, 1, 0.124], [0.33, 1.77, 0.14]], 0.0022, hex(0xcfc6b0), [0.8, 0], 5);
  o.tube([[0.09, 0.98, -0.17], [-0.12, 1.42, -0.175]], t => 0.047 + 0.008 * t, t => (t > 0.85 || t < 0.1 ? metal : lea), [0.6, 0], 12); for (let i = 0; i < 6; i++) { const a = i * 1.1, q = [-0.12 + cos(a) * 0.026, 1.42, -0.175 + sin(a) * 0.026], e = [q[0] - 0.075, q[1] + 0.16 + i * 0.006, q[2] - 0.004]; o.tube([q, e], 0.0035, hex(0x9a7b4c), [0.7, 0], 5); o.ribbon([e.map((v, k) => lp(v, q[k], 0.4)), e.map((v, k) => lp(v, q[k], 0.2)), e], 0.022, hex(0xb9ae98), [cos(a), 0.2, sin(a)], [0.9, 0]); }
  o.tube(bez([[0.15, 1.42, 0.05], [0.0, 1.28, 0.16], [-0.14, 1.12, 0.12]], 12), 0.0135, lea, [0.6, 0], 7, 0.4);
  hairCap(o, hr, { line: 1.69, thick: 0.01, side: 0.08, nape: 1.545 });
  o.sdf({ bb: [[-0.06, 1.72, -0.1], [0.06, 1.84, 0.03]], vox: 0.006, f: (x, y, z) => smin(el(x, y, z, 0, 1.79, -0.04, 0.036, 0.032, 0.038), el(x, y, z, 0, 1.752, -0.036, 0.024, 0.02, 0.025), 0.014) + 0.002 * sin(atan2(x, z + 0.04) * 22 + y * 60), rm: [0.5, 0], col: () => hr }); o.tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * 2 * PI; return [cos(a) * 0.026, 1.756, -0.037 + sin(a) * 0.026]; }), 0.0075, red, [0.75, 0], 7); o.tube([[-0.058, 1.782, -0.04], [0.058, 1.79, -0.04]], 0.0042, metal, [0.35, 0.8], 6);
  const hb = Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * 2 * PI; return [sin(a) * 0.0915, 1.69 - 0.012 * (1 - cos(a)), -0.0165 + cos(a) * 0.1045]; }); o.tube(hb, 0.0042, red, [0.8, 0], 8, 2.5);
  for (const s of [-1, 1]) { strand(o, hr, [[s * 0.076, 1.68, 0.045], [s * 0.088, 1.62, 0.04], [s * 0.078, 1.565, 0.036]], 0.009, 0.002); o.ribbon(bez([[s * 0.012, 1.675, -0.12], [s * 0.05, 1.62, -0.17], [s * 0.03 + 0.04, 1.5, -0.17], [s * 0.05 + 0.05, 1.4, -0.2]], 14), 0.022, red, [1, 0, 0.2]); }
  return o;
}
// ───── 黃蓉 ─────
function huang() {
  const o = new Out(), hr = hex(0x1d1410), c = hex(0xd2a457), tr = hex(0xa9563c), inn = hex(0xf0e4cf), sk = hex(0xe9cf98), gd = hex(0xb9913f);
  head(o, { soft: 1, wide: 0.97 }); const h = { sh: 0.128, arm: 0.74, bust: 1 };
  const T = [[1.5, 0.062, 0.066, -0.02], [1.43, 0.108, 0.072, -0.018], [1.34, 0.138, 0.092, -0.004], [1.22, 0.126, 0.09, 0], [1.13, 0.107, 0.082, 0], [1.03, 0.124, 0.098, 0]];
  torso(o, h, { T, c, trim: tr, inner: inn, pat: (x, y, z, k) => (((floor(x * 28) + floor(y * 28)) & 1) && hypot((x * 28) % 1 - (x < 0 ? -0.5 : 0.5), (y * 28) % 1 - 0.5) < 0.2 ? ml(k, 1.35) : k) });
  skirt(o, { T: [[1.12, 0.112, 0.088, 0], [1, 0.146, 0.118, 0], [0.7, 0.196, 0.172, -0.005], [0.35, 0.25, 0.235, -0.02], [0.035, 0.305, 0.3, -0.04]], y0: 0.035, y1: 1.12, c: sk, trim: tr, n: 11, amp: 0.026, band: 0.04, seed: 4, wind: 0.03, grad: c });
  skirt(o, { T: [[1.1, 0.122, 0.098, 0], [0.95, 0.166, 0.138, 0], [0.74, 0.212, 0.19, 0]], y0: 0.74, y1: 1.1, c, trim: tr, n: 8, amp: 0.02, band: 0.022, seed: 1, vox: 0.0105 });
  boots(o, tr, inn, 0.1, [[-1, -0.06, 0.1, -0.15], [1, 0.08, 0.14, 0.2]]);
  sash(o, T, 1.045, 1.145, tr, gd, 0.021); o.ribbon(bez([[0.02, 1.08, 0.115], [0.05, 0.9, 0.19], [0.0, 0.7, 0.2], [0.07, 0.45, 0.27]], 20), 0.036, tr, [1, 0, -0.1], [0.75, 0], gd); o.ribbon(bez([[0.0, 1.08, 0.116], [-0.03, 0.9, 0.18], [-0.01, 0.72, 0.21], [-0.05, 0.56, 0.24]], 18), 0.034, ml(tr, 0.85), [1, 0, 0.15], [0.75, 0], gd);
  const wr = [-0.27, 1.17, 0.18], wl = [0.105, 1.13, 0.185];
  sleeve(o, { S: [-0.136, 1.39, -0.015], E: [-0.205, 1.17, -0.03], W: wr, r0: 0.039, r1: 0.04, drape: 0.17, c, trim: tr, cuff: 0.9 }); sleeve(o, { S: [0.136, 1.39, -0.015], E: [0.198, 1.15, 0.0], W: wl, r0: 0.039, r1: 0.04, drape: 0.17, c, trim: tr, cuff: 0.9, seed: 3 });
  hand(o, wr, [-0.285, 1.165, 0.222], [0, 1, 0], [0.3, 0, 1], SKF, 0.9); hand(o, wl, [0.066, 1.125, 0.2], [0.2, 1, 0.1], [-0.6, 0, 1], SKF, 0.88);
  // 打狗棒
  const G = hex(0x3f6b3c), G2 = hex(0x274a2a); o.tube(Array.from({ length: 61 }, (_, i) => [-0.284 + 0.004 * sin(i * 0.5), 0.02 + (i / 60) * 1.78, 0.232]), t => 0.0105 + (abs(((t * 9) % 1) - 0.5) > 0.46 ? 0.0032 : 0), t => (abs(((t * 9) % 1) - 0.5) > 0.45 ? G2 : ml(G, 0.85 + 0.4 * ns(t * 60, 1, 1))), [0.3, 0], 9);
  hairCap(o, hr, { line: 1.684, thick: 0.012, side: 0.079, nape: 1.54 });
  // 雙環髻、珠花
  for (const s of [-1, 1]) { const L = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 2 * PI; return [s * (0.052 + 0.03 * (1 - cos(a))) , 1.755 + 0.045 * sin(a) + 0.02 * (1 - cos(a)), -0.045 - 0.012 * sin(a)]; }); o.tube(L, 0.0165, hr, [0.4, 0], 9); o.sdf({ bb: [[s * 0.05 - 0.045, 1.69, -0.09], [s * 0.05 + 0.045, 1.785, 0.0]], vox: 0.006, f: (x, y, z) => el(x, y, z, s * 0.05, 1.738, -0.045, 0.03, 0.03, 0.03) + 0.0018 * sin(atan2(y - 1.738, x - s * 0.05) * 18), rm: [0.5, 0], col: () => hr });
    for (let i = 0; i < 5; i++) { const a = i * 1.257; o.sdf({ bb: [[s * 0.072 + cos(a) * 0.011 - 0.012, 1.722 + sin(a) * 0.011 - 0.012, 0.0], [s * 0.072 + cos(a) * 0.011 + 0.012, 1.722 + sin(a) * 0.011 + 0.012, 0.024]], vox: 0.004, f: (x, y, z) => el(x, y, z, s * 0.072 + cos(a) * 0.011, 1.722 + sin(a) * 0.011, 0.012, 0.0085, 0.0085, 0.006), rm: [0.5, 0], col: () => hex(0xd98a86) }); }
    o.ribbon(bez([[s * 0.07, 1.72, -0.06], [s * 0.13, 1.66, -0.09], [s * 0.1, 1.5, -0.1], [s * 0.15, 1.36, -0.13]], 14), 0.017, tr, [1, 0, 0.3]);
    strand(o, hr, [[s * 0.072, 1.67, 0.05], [s * 0.092, 1.6, 0.05], [s * 0.076, 1.52, 0.058], [s * 0.092, 1.45, 0.08], [s * 0.074, 1.4, 0.1]], 0.0085, 0.002, 18); strand(o, hr, [[s * 0.012, 1.707, 0.066], [s * 0.042, 1.69, 0.092], [s * 0.066, 1.66, 0.075]], 0.0105, 0.003); }
  o.sdf({ bb: [[-0.09, 1.12, -0.17], [0.09, 1.62, -0.04]], vox: 0.0088, f: (x, y, z) => { const u = cl((1.6 - y) / 0.46); return rc(x, y, z, [0, 1.58, -0.085], [0.01, 1.17, -0.125], 0.05, 0.016) + 0.0032 * sin(x * 210 + u * 4 + ns(x * 20, y * 8, 0) * 4) + abs(x) * 0.0; }, rm: [0.5, 0], col: (x, y, z) => ml(hr, 0.8 + 0.6 * ns(x * 90, y * 10, z * 50)) });
  return o;
}
// ───── 楊過 ─────
function yang() {
  const o = new Out(), hr = hex(0x0f0d0e), c = hex(0x2e3a48), dk = hex(0x171c23), inn = hex(0x9ba5ae), iron = hex(0x33363b), lea = hex(0x2c221c);
  head(o, { jaw: 1.15, wide: 1.0 }); const h = { sh: 0.168, arm: 0.94 };
  const T = [[1.5, 0.07, 0.072, -0.02], [1.43, 0.142, 0.086, -0.018], [1.34, 0.166, 0.108, -0.004], [1.22, 0.152, 0.104, 0], [1.1, 0.132, 0.096, 0], [1.03, 0.138, 0.104, 0]];
  torso(o, h, { T, c, trim: dk, inner: inn });
  skirt(o, { T: [[1.06, 0.14, 0.105, 0], [0.95, 0.166, 0.13, 0], [0.65, 0.2, 0.168, -0.01], [0.3, 0.25, 0.22, -0.03], [0.09, 0.285, 0.26, -0.045]], y0: 0.09, y1: 1.06, c, trim: dk, n: 7, amp: 0.03, open: 0.22, band: 0.05, seed: 7, wind: -0.05 });
  boots(o, hex(0x1b1715), hex(0x0c0a09), 0.3, [[-1, -0.09, 0.05, -0.25], [1, 0.1, 0.12, 0.25]]);
  sash(o, T, 1.0, 1.09, lea, hex(0x6d6a60), 0.014); o.ribbon(bez([[-0.03, 1.04, 0.115], [-0.06, 0.85, 0.2], [-0.05, 0.68, 0.2], [-0.12, 0.46, 0.27]], 18), 0.034, dk, [1, 0, 0.1], [0.8, 0], inn);
  // 披風
  const zs = (x, y) => { const u = (1.46 - y) / 1.3; return -0.095 - 0.2 * u * u - 0.05 * u - 0.028 * u * sin(x * 24 + u * 3) - 0.012 * u * sin(x * 51 + 1) + 0.35 * x * x; }, wd = y => 0.17 + 0.15 * ss(1.46, 0.3, y), sx = y => -0.09 * pow((1.46 - y) / 1.3, 2);
  o.sdf({ bb: [[-0.5, 0.12, -0.46], [0.4, 1.52, 0.0]], vox: 0.0088, rm: [0.92, 0], f: (x, y, z) => { const xx = x - sx(y); return max(abs(z - zs(xx, y)) * 0.8 - 0.0095, abs(xx) - wd(y), y - 1.475, 0.16 + 0.03 * ns(x * 24, 0, 0) - y); }, col: (x, y, z) => ml(hex(0x20262e), 0.7 + 0.5 * cl(0.5 + 0.5 * sin((x - sx(y)) * 24 + ((1.46 - y) / 1.3) * 3 + PI)) + 0.15 * ns(x * 30, y * 30, z * 30)) });
  o.tube(bez([[-0.17, 1.44, -0.07], [-0.12, 1.5, 0.03], [0, 1.4, 0.115], [0.12, 1.5, 0.03], [0.17, 1.44, -0.07]], 20), 0.021, hex(0x20262e), [0.92, 0], 8, 0.7);
  const wl = [0.285, 1.07, 0.18]; sleeve(o, { S: [0.182, 1.39, -0.015], E: [0.3, 1.18, -0.02], W: wl, r0: 0.054, r1: 0.044, drape: 0.09, c, trim: dk, cuff: 0.86 });
  // 右臂空袖，袖尾束進腰帶
  sleeve(o, { S: [-0.182, 1.39, -0.015], E: [-0.255, 1.2, 0.0], W: [-0.165, 1.02, 0.07], r0: 0.055, r1: 0.024, c: ml(c, 0.92), trim: dk, cuff: 0.95, amp: 0.01, seed: 5 });
  hand(o, wl, [0.292, 1.052, 0.222], [0.02, 1, 0], [0.2, 0, 1], SK, 1.08);
  // 玄鐵重劍，拄地
  const X = 0.292, Z = 0.226; o.sdf({ bb: [[X - 0.12, 0, Z - 0.05], [X + 0.12, 1.17, Z + 0.05]], vox: 0.0088, rm: [0.46, 0.85], f: (x, y, z) => { const dx = abs(x - X), dz = abs(z - Z), w = 0.048 - 0.006 * cl((0.5 - y) * 2); let d = max(dx / 1 + dz * 1.6 - w, dz - 0.0155, y - 0.94, 0.012 + dx * 0.35 - y) - 0.002; d = min(d, max(dx - 0.092, abs(y - 0.95) - 0.014, dz - 0.021) - 0.004, max(hypot(dx, dz) - 0.0165, abs(y - 1.05) - 0.1), hypot(dx, (y - 1.145) * 1.2, dz) - 0.026); return d + 0.0012 * ns(x * 120, y * 60, z * 120); }, col: (x, y, z) => (y > 0.965 && y < 1.125 ? lea : ml(iron, 0.7 + 0.7 * ns(x * 40, y * 22, z * 40))) });
  hairCap(o, hr, { line: 1.69, thick: 0.013, side: 0.078, nape: 1.52 });
  o.sdf({ bb: [[-0.05, 1.7, -0.14], [0.05, 1.82, -0.02]], vox: 0.006, f: (x, y, z) => el(x, y, z, 0, 1.765, -0.075, 0.027, 0.032, 0.03) + 0.002 * sin(atan2(x, z + 0.075) * 20 + y * 70), rm: [0.5, 0], col: () => hr }); o.tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 2 * PI; return [cos(a) * 0.022, 1.742, -0.072 + sin(a) * 0.022]; }), 0.007, inn, [0.7, 0], 6);
  o.sdf({ bb: [[-0.12, 1.12, -0.22], [0.12, 1.66, -0.03]], vox: 0.009, f: (x, y, z) => { const u = cl((1.62 - y) / 0.46); return smin(rc(x, y, z, [-0.03, 1.58, -0.085], [-0.055, 1.18, -0.175], 0.055, 0.014), rc(x, y, z, [0.03, 1.58, -0.085], [0.02, 1.2, -0.17], 0.055, 0.014), 0.05) + 0.004 * sin(x * 190 + u * 6 + ns(x * 18, y * 8, 0) * 4); }, rm: [0.5, 0], col: (x, y, z) => ml(hr, 0.8 + 0.6 * ns(x * 90, y * 10, z * 50)) });
  const wh = hex(0xb9bcc0); for (const s of [-1, 1]) { strand(o, wh, [[s * 0.075, 1.675, 0.042], [s * 0.092, 1.6, 0.048], [s * 0.082, 1.53, 0.052], [s * 0.094, 1.47, 0.066]], 0.009, 0.002, 14); strand(o, hr, [[s * 0.02, 1.712, 0.062], [s * 0.056, 1.69, 0.098], [s * 0.07, 1.625, 0.086], [s * 0.064, 1.55, 0.082]], 0.0105, 0.002, 12); strand(o, hr, [[s * 0.074, 1.68, 0.02], [s * 0.1, 1.6, 0.02], [s * 0.09, 1.52, 0.02], [s * 0.11, 1.44, 0.03]], 0.014, 0.003, 14); }
  strand(o, hr, [[0.012, 1.715, 0.066], [-0.012, 1.7, 0.108], [-0.026, 1.655, 0.102], [-0.016, 1.62, 0.106]], 0.0075, 0.0015, 12);
  return o;
}
// ───── 小龍女 ─────
function long() {
  const o = new Out(), hr = hex(0x0e0c0e), c = hex(0xe4e6e4), c2 = hex(0xc3d0d0), tr = hex(0xa9bfbe), inn = hex(0xf4f4f0), sv = hex(0xb4bcc0);
  head(o, { soft: 1, wide: 0.95 }); const h = { sh: 0.126, arm: 0.72, bust: 1 };
  const T = [[1.5, 0.06, 0.064, -0.02], [1.43, 0.106, 0.07, -0.018], [1.34, 0.134, 0.09, -0.004], [1.22, 0.122, 0.088, 0], [1.13, 0.102, 0.078, 0], [1.03, 0.12, 0.094, 0]];
  torso(o, h, { T, c, trim: tr, inner: inn });
  skirt(o, { T: [[1.13, 0.106, 0.083, 0], [1, 0.138, 0.112, 0], [0.7, 0.188, 0.166, -0.008], [0.35, 0.255, 0.245, -0.035], [0.03, 0.335, 0.335, -0.08]], y0: 0.03, y1: 1.13, c, trim: tr, n: 12, amp: 0.028, band: 0.025, seed: 9, wind: 0.05, grad: c2 });
  skirt(o, { T: [[1.11, 0.117, 0.094, 0], [0.9, 0.172, 0.146, 0], [0.6, 0.225, 0.205, -0.02], [0.42, 0.262, 0.25, -0.04]], y0: 0.42, y1: 1.11, c: inn, trim: c2, n: 9, amp: 0.025, band: 0.014, seed: 3, open: 0.5, wind: 0.035 });
  boots(o, inn, sv, 0.08, [[-1, -0.05, 0.16, -0.1], [1, 0.08, 0.2, 0.2]]);
  sash(o, T, 1.05, 1.15, c2, sv, 0.02); o.ribbon(bez([[0.015, 1.09, 0.105], [0.03, 0.85, 0.2], [0.05, 0.6, 0.22], [0.14, 0.3, 0.32]], 22), 0.034, inn, [1, 0, -0.15], [0.7, 0], tr); o.ribbon(bez([[0.0, 1.09, 0.106], [-0.03, 0.85, 0.19], [0.0, 0.62, 0.23], [0.04, 0.38, 0.29]], 20), 0.03, c2, [1, 0, 0.1], [0.7, 0], tr);
  const wr = [-0.262, 1.0, 0.13], wl = [0.11, 1.17, 0.19];
  sleeve(o, { S: [-0.134, 1.39, -0.015], E: [-0.198, 1.16, -0.03], W: wr, r0: 0.038, r1: 0.044, drape: 0.32, c, trim: tr, cuff: 0.93, vox: 0.0105 }); sleeve(o, { S: [0.134, 1.39, -0.015], E: [0.196, 1.16, 0.0], W: wl, r0: 0.038, r1: 0.044, drape: 0.36, c, trim: tr, cuff: 0.93, seed: 3, vox: 0.0105 });
  hand(o, wr, [-0.27, 0.978, 0.166], [-0.12, 0.8, -0.5], [0, 0.4, 1], SKF, 0.88); hand(o, wl, [0.07, 1.172, 0.212], [0.3, 1, 0.1], [-0.6, 0.2, 1], SKF, 0.86);
  // 長劍
  const A = [-0.27, 0.978, 0.168], D = [-0.115, -0.79, 0.6], at = t => A.map((v, i) => v + D[i] * t); o.tube([at(-0.07), at(0.08)], 0.0095, hex(0x5a6e70), [0.6, 0], 8); o.tube([at(-0.095), at(-0.06)], t => 0.012 + 0.004 * sin(t * PI), hex(0xa58a4a), [0.35, 0.8], 8); o.ribbon([at(0.075), at(0.09), at(0.105)], 0.075, hex(0xa58a4a), [0.98, -0.14, 0], [0.35, 0.8]); o.tube([at(0.1), at(0.5), at(0.86), at(0.93)], t => 0.0155 * (t > 0.95 ? 0.05 : 1), hex(0xc6ced4), [0.16, 0.95], 6, 0.24, [0, 0.6, 0.8]);
  // 披帛
  const sh = bez([[-0.2, 0.62, 0.28], [-0.36, 0.95, 0.1], [-0.26, 1.32, -0.12], [0, 1.3, -0.3], [0.26, 1.32, -0.12], [0.38, 1.0, 0.02], [0.3, 0.7, 0.12], [0.46, 0.4, -0.1]], 46); o.ribbon(sh, t => 0.075 + 0.02 * sin(t * 12), c2, t => [0.2 * sin(t * 6), 0.95, 0.3 * cos(t * 6)], [0.6, 0], inn);
  hairCap(o, hr, { line: 1.686, thick: 0.011, side: 0.0775, nape: 1.52 });
  o.sdf({ bb: [[-0.14, 0.78, -0.24], [0.14, 1.68, -0.02]], vox: 0.0098, f: (x, y, z) => { const u = cl((1.62 - y) / 0.8), w = lp(0.074, 0.06, u) * (y < 0.98 ? 0.4 + 0.6 * cl((y - 0.8) / 0.18) : 1), d = (hypot((x - 0.025 * u * u) / w, (z + 0.075 + 0.085 * ss(0.05, 0.4, u) + 0.0 * u) / 0.036) - 1) * 0.034; return smax(smax(d, y - 1.655, 0.03), 0.79 - y, 0.02) + 0.0036 * sin(x * 200 + u * 5 + ns(x * 18, y * 6, 0) * 4); }, rm: [0.38, 0], col: (x, y, z) => ml(hr, 0.8 + 0.7 * ns(x * 90, y * 8, z * 50)) });
  o.sdf({ bb: [[-0.06, 1.72, -0.11], [0.06, 1.85, 0.02]], vox: 0.006, f: (x, y, z) => smin(el(x, y, z, 0, 1.795, -0.05, 0.03, 0.028, 0.026), el(x, y, z, 0, 1.755, -0.045, 0.036, 0.02, 0.034), 0.012) + 0.0018 * sin(atan2(x, z + 0.05) * 20 + y * 60), rm: [0.4, 0], col: () => hr }); o.tube([[-0.07, 1.772, -0.045], [0.075, 1.782, -0.045]], 0.0036, sv, [0.25, 0.85], 6); o.tube(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * 2 * PI; return [sin(a) * 0.0925, 1.69 - 0.01 * (1 - cos(a)), -0.0165 + cos(a) * 0.1065]; }), 0.0028, inn, [0.6, 0], 6, 2.4);
  for (const s of [-1, 1]) { strand(o, hr, [[s * 0.012, 1.71, 0.066], [s * 0.05, 1.692, 0.09], [s * 0.07, 1.655, 0.07]], 0.0105, 0.003); strand(o, hr, [[s * 0.072, 1.67, 0.046], [s * 0.09, 1.58, 0.046], [s * 0.074, 1.5, 0.062], [s * 0.09, 1.42, 0.09], [s * 0.07, 1.34, 0.105]], 0.009, 0.002, 22); o.ribbon(bez([[s * 0.01, 1.7, -0.125], [s * 0.06, 1.55, -0.2], [s * 0.04 + 0.03, 1.3, -0.2], [s * 0.09 + 0.05, 1.02, -0.26]], 20), 0.019, inn, [1, 0, 0.25], [0.6, 0]); }
  return o;
}

const t0 = Date.now(), all = [guo, huang, yang, long].map(fn => { const r = fn().bin(); console.log(fn.name, r.vt, 'verts', r.tr, 'tris', (r.buf.length / 1024) | 0, 'KB'); return r.buf; });
const hd = Buffer.alloc(16); all.forEach((b, i) => hd.writeUInt32LE(b.length, i * 4)); const gz = gzipSync(Buffer.concat([hd, ...all]), { level: 9 });
writeFileSync(fileURLToPath(new URL('../src/heroes.bin', import.meta.url)), gz); console.log('heroes.bin', (gz.length / 1024) | 0, 'KB', Date.now() - t0, 'ms');
