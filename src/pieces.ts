import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Kit } from './kit';
import { C, mul, noise, rng } from './util';
import { boat } from './arch';
import packed from './heroes.bin?inline';
import { loadModel, Model } from './model';
import guoBin from './models/guo.bin?inline';
import guoBody from './models/guo-body.webp?inline';
import guoHead from './models/guo-head.webp?inline';
import yangBin from './models/yang.bin?inline';
import yangTex from './models/yang.webp?inline';

export interface Hero { name: string; color: number; css: string; line: string }
export const HEROES: Hero[] = [
  { name: '郭靖', color: 0xc8412b, css: '#c8412b', line: '俠之大者' },
  { name: '黃蓉', color: 0xe9a824, css: '#d8951a', line: '機智無雙' },
  { name: '楊過', color: 0x2f6fae, css: '#2f6fae', line: '神鵰大俠' },
  { name: '小龍女', color: 0x3f9d86, css: '#35907a', line: '清冷出塵' },
];

// ───── 角色塑像：由 scripts/bake-heroes.mjs 塑形，這裡解碼並上色 ─────
interface Figure { body: THREE.BufferGeometry; head?: THREE.BufferGeometry }
const figures: Figure[] = [], models: (Model | undefined)[] = []; // models：由圖片生成的角色，取代程式塑像
export async function loadHeroes() {
  [models[0], models[2]] = await Promise.all([loadModel(guoBin, [guoBody, guoHead]), loadModel(yangBin, [yangTex])]);
  const raw = Uint8Array.from(atob((packed as string).slice((packed as string).indexOf(',') + 1)), c => c.charCodeAt(0));
  const buf = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), dv = new DataView(buf);
  let o = 16;
  for (let h = 0; h < 4; h++) {
    let q = o; o += dv.getUint32(h * 4, true); const parts = dv.getUint32(q, true); q += 4;
    const P: number[] = [], N: number[] = [], K: number[] = [], R: number[] = [], I: number[] = []; let head: THREE.BufferGeometry | undefined, base = 0;
    for (let k = 0; k < parts; k++) {
      const n = dv.getUint32(q, true), m = dv.getUint32(q + 4, true), f = dv.getUint32(q + 8, true); q += 12; const al = (b: number) => (b + 3) & ~3;
      const p = new Int16Array(buf, q, n * 3); q += al(n * 6); const z = new Uint16Array(buf, q, m); q += al(m * 2); const nn = new Int8Array(buf, q, n * 3); q += al(n * 3); const c = new Uint8Array(buf, q, n * 3); q += al(n * 3);
      const idx = new Uint32Array(m); let last = 0; for (let i = 0; i < m; i++) { last = (last + z[i]) & 0xffff; idx[i] = last; }
      if (f & 1) {
        const pp = new Float32Array(n * 3), nr = new Float32Array(n * 3), uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { for (let d = 0; d < 3; d++) { pp[i * 3 + d] = p[d * n + i] / 16000; nr[i * 3 + d] = nn[d * n + i] / 127; } const back = nr[i * 3 + 2] < -0.1 || pp[i * 3 + 2] < 0.0; uv[i * 2] = back ? 0.01 : (pp[i * 3] + 0.1) / 0.2; uv[i * 2 + 1] = back ? 0.99 : (pp[i * 3 + 1] - 1.4) / 0.36; }
        head = new THREE.BufferGeometry(); head.setAttribute('position', new THREE.BufferAttribute(pp, 3)); head.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); head.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); head.setIndex(new THREE.BufferAttribute(idx, 1)); continue;
      }
      for (let i = 0; i < n; i++) { for (let d = 0; d < 3; d++) { P.push(p[d * n + i] / 16000); N.push(nn[d * n + i] / 127); K.push((c[d * n + i] / 255) ** 2); } R.push(((f >> 8) & 255) / 255, ((f >> 16) & 255) / 255); }
      for (let i = 0; i < m; i++) I.push(idx[i] + base); base += n;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aRM', new THREE.Float32BufferAttribute(R, 2)); g.setIndex(I); figures.push({ body: g, head });
  }
}

/** 面部彩繪：以公尺座標作畫，正面投影到頭部 */
interface Look { skin: string; brow: number; browAng: number; eye: number; lash: number; lip: string; lipA: number; blush: number; stubble: number }
const LOOKS: Look[] = [
  { skin: '#cf9a74', brow: 0.0052, browAng: 0.04, eye: 0.9, lash: 0.7, lip: '#9a5144', lipA: 0.55, blush: 0.1, stubble: 0.22 },
  { skin: '#ecc4a6', brow: 0.0022, browAng: 0.0, eye: 1.24, lash: 1.35, lip: '#b8433f', lipA: 0.85, blush: 0.26, stubble: 0 },
  { skin: '#d6a785', brow: 0.0044, browAng: 0.19, eye: 0.94, lash: 0.85, lip: '#96534a', lipA: 0.5, blush: 0.05, stubble: 0.1 },
  { skin: '#f0d3c0', brow: 0.0019, browAng: -0.01, eye: 1.18, lash: 1.2, lip: '#b5605c', lipA: 0.75, blush: 0.12, stubble: 0 },
];
function faceTex(l: Look) {
  const W = 1024, H = 1843, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, R = rng(8), s = W / 0.2;
  g.fillStyle = l.skin; g.fillRect(0, 0, W, H); g.setTransform(s, 0, 0, -s, W / 2, 1.76 * s); // x: ±0.1, y: 1.40–1.76
  const soft = (x: number, y: number, rx: number, ry: number, col: string, a: number) => { g.save(); g.translate(x, y); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, col); q.addColorStop(1, col + '00'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  // 皮膚層次
  soft(0, 1.59, 0.016, 0.02, '#b8604a', 0.24); soft(0, 1.69, 0.06, 0.03, '#fff0dc', 0.18); soft(0, 1.51, 0.05, 0.02, '#7a4630', 0.3); soft(0, 1.45, 0.08, 0.05, '#7a4630', 0.25);
  for (const q of [-1, 1]) { soft(q * 0.045, 1.587, 0.026, 0.018, '#d0523f', l.blush); soft(q * 0.032, 1.626, 0.026, 0.0165, '#7a4030', 0.34); soft(q * 0.017, 1.617, 0.011, 0.018, '#6a3626', 0.3); soft(q * 0.0085, 1.583, 0.006, 0.0036, '#4a2018', 0.6); soft(q * 0.075, 1.61, 0.03, 0.09, '#8a4e36', 0.22); }
  if (l.stubble) { soft(0, 1.535, 0.05, 0.03, '#3a3430', l.stubble * 1.2); soft(0, 1.573, 0.026, 0.006, '#3a3430', l.stubble * 1.6); for (let i = 0; i < 1500; i++) { const a = R() * 6.28, r = 0.6 + R() * 0.4, x = Math.cos(a) * 0.052 * r, y = 1.545 + Math.sin(a) * 0.036 * r; if (y > 1.578 || (Math.abs(x) < 0.022 && Math.abs(y - 1.562) < 0.008)) continue; g.fillStyle = `rgba(30,22,18,${l.stubble * 1.3})`; g.fillRect(x, y, 0.0005, 0.0011); } }
  for (let i = 0; i < 2600; i++) { g.fillStyle = R() > 0.5 ? 'rgba(120,60,40,.05)' : 'rgba(255,240,225,.06)'; g.beginPath(); g.arc((R() - 0.5) * 0.2, 1.4 + R() * 0.36, 0.0006 + R() * 0.0012, 0, 7); g.fill(); }
  // 眼
  for (const q of [-1, 1]) {
    g.save(); g.translate(q * 0.0318, 1.6212); g.scale(q, 1); const e = l.eye, w = 0.0142 * e, h = 0.0051 * e;
    const almond = () => { g.beginPath(); g.moveTo(-w, -0.0012); g.bezierCurveTo(-w * 0.55, h * 1.05, w * 0.35, h * 1.35, w, 0.0016); g.bezierCurveTo(w * 0.5, -h * 0.85, -w * 0.45, -h * 0.95, -w, -0.0012); g.closePath(); };
    almond(); g.fillStyle = '#ddd3c8'; g.fill(); g.save(); almond(); g.clip();
    const ir = 0.0058 * Math.sqrt(e), gr = g.createRadialGradient(0.0002, 0, 0, 0.0002, 0, ir); gr.addColorStop(0, '#0a0605'); gr.addColorStop(0.42, '#120a07'); gr.addColorStop(0.5, '#4a2a18'); gr.addColorStop(0.85, '#2c170d'); gr.addColorStop(1, '#120906'); g.fillStyle = gr; g.beginPath(); g.arc(0.0002, 0.0003, ir, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,20,12,.38)'; g.fillRect(-w, h * 0.35, w * 2, h); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(-q * 0.0018, 0.0021, 0.0011, 0, 7); g.fill(); g.fillStyle = 'rgba(200,110,95,.5)'; g.beginPath(); g.arc(-w * 0.93, -0.001, 0.0016, 0, 7); g.fill(); g.restore();
    g.lineCap = 'round'; g.strokeStyle = '#120a08'; g.lineWidth = 0.0013 * l.lash; g.beginPath(); g.moveTo(-w, -0.0012); g.bezierCurveTo(-w * 0.55, h * 1.05, w * 0.35, h * 1.35, w * 1.02, 0.0017); if (l.lash > 1) g.lineTo(w * 1.2, 0.0034); g.stroke();
    g.strokeStyle = 'rgba(70,35,25,.5)'; g.lineWidth = 0.0006; g.beginPath(); g.moveTo(w * 0.98, 0.0008); g.bezierCurveTo(w * 0.5, -h * 0.9, -w * 0.45, -h, -w, -0.0014); g.stroke(); g.strokeStyle = 'rgba(80,40,28,.55)'; g.lineWidth = 0.0007; g.beginPath(); g.moveTo(-w * 0.85, h * 0.75); g.bezierCurveTo(-w * 0.4, h * 1.75, w * 0.45, h * 1.95, w * 1.1, h * 0.9); g.stroke();
    if (l.lash > 1) for (let i = 0; i < 9; i++) { const t = 0.35 + i * 0.075, x = -w + 2 * w * t, y = h * (1.15 - Math.pow(Math.abs(t - 0.55) * 2, 2) * 0.75); g.strokeStyle = '#120a08'; g.lineWidth = 0.00045; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.0012 * (t - 0.2) * 2, y + 0.0023); g.stroke(); }
    g.restore();
    // 眉：一根根描
    g.save(); g.translate(q * 0.0335, 1.6385); g.scale(q, 1); for (let i = 0; i < 190; i++) { const t = R(), x = -0.0185 + t * 0.038, y = x * l.browAng + 0.0042 * Math.sin(t * 2.7) - (t > 0.72 ? (t - 0.72) * 0.014 : 0), th = l.brow * (t < 0.12 ? 0.55 + t * 3.6 : 1 - Math.pow(t, 2.4) * 0.88); g.strokeStyle = `rgba(20,13,11,${0.4 + R() * 0.3})`; g.lineWidth = 0.00055; const y0 = y + (R() - 0.5) * th; g.beginPath(); g.moveTo(x, y0 - 0.0008); g.lineTo(x + 0.0034, y0 + 0.0014 - t * 0.0018); g.stroke(); } g.restore();
  }
  // 唇
  g.globalAlpha = l.lipA; g.fillStyle = l.lip; g.beginPath(); g.moveTo(-0.0205, 1.5622); g.bezierCurveTo(-0.012, 1.5672, -0.0055, 1.5712, -0.0025, 1.5702); g.quadraticCurveTo(0, 1.5688, 0.0025, 1.5702); g.bezierCurveTo(0.0055, 1.5712, 0.012, 1.5672, 0.0205, 1.5622); g.bezierCurveTo(0.012, 1.5538, 0.006, 1.5512, 0, 1.5512); g.bezierCurveTo(-0.006, 1.5512, -0.012, 1.5538, -0.0205, 1.5622); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = 'rgba(70,22,18,.75)'; g.lineWidth = 0.0009; g.beginPath(); g.moveTo(-0.021, 1.5622); g.quadraticCurveTo(-0.008, 1.5612, 0, 1.5626); g.quadraticCurveTo(0.008, 1.5612, 0.021, 1.5622); g.stroke(); soft(0, 1.5555, 0.008, 0.0022, '#ffe6dc', 0.35); soft(0, 1.547, 0.014, 0.0032, '#6a3424', 0.3);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = l.skin; g.fillRect(0, 0, 40, 40);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export interface Piece { hero: Hero; root: THREE.Group; turn: THREE.Group; body: THREE.Group; boat: THREE.Object3D; blob: THREE.Mesh; tileId: number; prev: number | null; yaw: number; slot: THREE.Vector3; chibi: boolean }
/** 布料、頭髮、金屬共用一個材質，粗糙度和金屬度由頂點帶入 */
const pmat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
pmat.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRM;varying vec2 vRM;varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM=aRM;vO=position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;varying vec3 vO;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;')
    .replace('#include <color_fragment>', `#include <color_fragment>
    {float cl=step(.68,vRM.x);vec3 q=vO*620.;float wv=(sin(q.x+q.z)*sin(q.y))*.5+.5;float fd=1.-smoothstep(.4,2.,length(fwidth(q)));diffuseColor.rgb*=mix(1.,.86+.24*wv,cl*fd);}`);
};
const FS = 1.33, FY = 0.13; // 塑像比例、底座高度
export function makePiece(i: number, worldMat: THREE.Material): Piece {
  const hero = HEROES[i], root = new THREE.Group(), turn = new THREE.Group(), body = new THREE.Group(), k = new Kit(), fig = figures[i];
  const lathe = (p: [number, number][]) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), 40);
  k.geom(lathe([[0, 0], [0.55, 0], [0.57, 0.02], [0.57, 0.05], [0.535, 0.065], [0.53, 0.1], [0.505, 0.125], [0, 0.13]]), {}, (x, y, z) => mul(C(0x6d675c), y > 0.12 ? 0.8 + 0.5 * noise(x * 9, z * 9) : 0.85), { flat: false });
  k.geom(new THREE.TorusGeometry(0.555, 0.022, 8, 48), { y: 0.078, rx: 1.5708 }, C(hero.color));
  const base = k.build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); const skin = () => new THREE.MeshPhysicalMaterial({ map: faceTex(LOOKS[i]), roughness: 0.5, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff8a66) });
  const xm = new THREE.MeshBasicMaterial({ color: new THREE.Color(hero.color).multiplyScalar(1.1), depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, opacity: 0.36 });
  body.add(base); base.renderOrder = 3;
  const list: [THREE.BufferGeometry, THREE.Material][] = [[fig.body, pmat]]; if (fig.head) list.push([fig.head, skin()]); if (models[i]) list.push(...models[i]!);
  for (const [g, m] of list) {
    // 被建築擋住時，以玩家顏色的剪影透出
    const x = new THREE.Mesh(g, xm), r = new THREE.Mesh(g, m); x.name = 'xray'; x.renderOrder = 2; r.renderOrder = 3; r.castShadow = r.receiveShadow = true;
    for (const q of [x, r]) { q.scale.setScalar(FS); q.position.y = FY; body.add(q); }
  }
  turn.add(body);
  const bk = new Kit(); boat(bk, 0, 0, -Math.PI / 2, 1.1, {}, 0); const b = bk.build(worldMat); b.position.y = -0.22; b.visible = false; turn.add(b); root.add(turn);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.5 }));
  (blob as unknown as { isPoints: boolean }).isPoints = true; blob.renderOrder = 1;
  return { hero, root, turn, body, boat: b, blob, tileId: 0, prev: null, yaw: 0, slot: new THREE.Vector3(), chibi: i === 2 };
}
let bt: THREE.Texture | null = null;
function blobTex() {
  if (bt) return bt; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 6, 32, 32, 32);
  r.addColorStop(0, 'rgba(30,20,10,.9)'); r.addColorStop(0.55, 'rgba(30,20,10,.5)'); r.addColorStop(1, 'rgba(30,20,10,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (bt = new THREE.CanvasTexture(c));
}

// ───── 骰子 ─────
const FACE: Record<number, [THREE.Vector3, THREE.Vector3]> = {
  1: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1)], 6: [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1)],
  2: [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)], 5: [new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)],
  3: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)], 4: [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)],
};
const PIPS: Record<number, [number, number][]> = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]], 6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]] };
export function makeDie() {
  const g = new THREE.Group();
  const cube = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 6, 0.17), new THREE.MeshPhysicalMaterial({ color: 0xe6dcc4, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.2 })); cube.castShadow = true; g.add(cube);
  const red = new THREE.MeshStandardMaterial({ color: 0xc4261a, roughness: 0.4 }), blk = new THREE.MeshStandardMaterial({ color: 0x23201e, roughness: 0.4 });
  for (let v = 1; v <= 6; v++) {
    const [n, u] = FACE[v], r = new THREE.Vector3().crossVectors(u, n), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    for (const [a, b] of PIPS[v]) { const R = v === 1 ? 0.17 : 0.095, p = new THREE.Mesh(new THREE.CircleGeometry(R, 22), v === 1 || v === 4 ? red : blk); p.position.copy(n).multiplyScalar(0.503).addScaledVector(r, a * 0.235).addScaledVector(u, b * 0.235); p.quaternion.copy(q); g.add(p); }
  }
  return g;
}
/** 令點數 v 正對方向 dir 的姿態 */
export function dieFacing(v: number, dir: THREE.Vector3, up: THREE.Vector3) {
  const [n, u] = FACE[v], r = new THREE.Vector3().crossVectors(u, n), d = dir.clone().normalize(), R = new THREE.Vector3().crossVectors(up, d).normalize(), U = new THREE.Vector3().crossVectors(d, R);
  const L = new THREE.Matrix4().makeBasis(r, u, n), W = new THREE.Matrix4().makeBasis(R, U, d);
  return new THREE.Quaternion().setFromRotationMatrix(W.multiply(L.transpose()));
}
