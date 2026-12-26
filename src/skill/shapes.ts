import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { col, fxMat, hide } from './glsl';
import { clamp, lerp, rng, smooth } from '../util';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Set1 = Record<string, number | THREE.Color | THREE.Vector3>;
/** 一組可重複使用的同款效果 */
class Pool {
  private i = 0; readonly all: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  constructor(grp: THREE.Group, geo: THREE.BufferGeometry, n: number, make: () => THREE.ShaderMaterial, order = 20) { for (let k = 0; k < n; k++) { const m = hide(new THREE.Mesh(geo, make())); m.visible = false; m.renderOrder = order; grp.add(m); this.all.push(m); } }
  take(u: Set1) { const m = this.all[this.i = (this.i + 1) % this.all.length]; set(m, u); m.visible = true; m.rotation.set(0, 0, 0); m.scale.setScalar(1); return m; }
}
export const set = (m: THREE.Mesh, u: Set1) => { const q = (m.material as THREE.ShaderMaterial).uniforms; for (const k in u) { const v = u[k]; if (typeof v === 'number') q[k].value = v; else (q[k].value as THREE.Color).copy(v as THREE.Color); } };

// ───── 手掌：掌心朝 +z，手指朝上 ─────
/** 以距離場塑形再轉成網格，指縫、掌肉才會自然相連 */
function palmGeo() {
  type P3 = [number, number, number]; const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const cap = (x: number, y: number, z: number, a: P3, b: P3, r0: number, r1: number) => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], t = clamp(((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / (X * X + Y * Y + Z * Z)); return Math.hypot(x - a[0] - X * t, y - a[1] - Y * t, z - a[2] - Z * t) - lerp(r0, r1, t); };
  // 每指三節：根、中、指尖，略向掌心彎
  const F: [P3, P3, P3, P3, number][] = [[[-0.34, 0.36, 0], [-0.41, 0.72, -0.02], [-0.45, 0.98, 0.04], [-0.47, 1.18, 0.12], 0.118], [[-0.12, 0.44, 0], [-0.135, 0.86, -0.03], [-0.145, 1.16, 0.03], [-0.15, 1.38, 0.12], 0.124], [[0.11, 0.42, 0], [0.135, 0.8, -0.02], [0.15, 1.08, 0.04], [0.16, 1.29, 0.13], 0.12], [[0.33, 0.32, 0], [0.41, 0.6, 0], [0.46, 0.8, 0.05], [0.49, 0.95, 0.12], 0.104]];
  const f = (x: number, y: number, z: number) => {
    const w = 0.4 + 0.05 * y, qx = Math.abs(x) - w + 0.13, qy = Math.abs(y + 0.03) - 0.34, qz = Math.abs(z) - 0.03; let d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.13;
    for (const [a, b, c, e, r] of F) { let q = cap(x, y, z, a, b, r * 1.08, r); q = smin(q, cap(x, y, z, b, c, r * 1.02, r * 0.93), 0.03); q = smin(q, cap(x, y, z, c, e, r * 0.95, r * 0.8), 0.03); d = smin(d, q, 0.075); }
    let th = cap(x, y, z, [-0.2, -0.3, 0.06], [-0.55, 0.02, 0.12], 0.2, 0.145); th = smin(th, cap(x, y, z, [-0.55, 0.02, 0.12], [-0.76, 0.34, 0.16], 0.14, 0.105), 0.04); d = smin(d, th, 0.12); d = smin(d, cap(x, y, z, [0.27, -0.28, 0.07], [0.32, 0.02, 0.05], 0.15, 0.12), 0.12);
    return smin(d, cap(x, y, z, [0, -0.45, -0.02], [0, -1.15, -0.05], 0.235, 0.26), 0.2);
  };
  const H = 0.036, O: P3 = [-1.02, -1.3, -0.42], n: P3 = [48, 80, 24], at = (i: number, j: number, k: number) => (k * n[1] + j) * n[0] + i, D = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(D.length).fill(-1), P: number[] = [], I: number[] = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) D[at(i, j, k)] = f(O[0] + i * H, O[1] + j * H, O[2] + k * H);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0; const s: P3 = [0, 0, 0]; for (let a = 0; a < 3; a++) for (let m = 0; m < 4; m++) { const o: P3 = [0, 0, 0], u = (a + 1) % 3, v = (a + 2) % 3; o[u] = m & 1; o[v] = m >> 1; const d0 = D[at(i + o[0], j + o[1], k + o[2])], q: P3 = [...o]; q[a] = 1; const d1 = D[at(i + q[0], j + q[1], k + q[2])]; if (d0 < 0 === d1 < 0) continue; const t = d0 / (d0 - d1); c++; o[a] = t; for (let e = 0; e < 3; e++) s[e] += o[e]; }
    if (!c) continue; id[at(i, j, k)] = P.length / 3; P.push(O[0] + (i + s[0] / c) * H, O[1] + (j + s[1] / c) * H, O[2] + (k + s[2] / c) * H);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let a = 0; a < 3; a++) { const c: P3 = [i, j, k], q: P3 = [i, j, k]; q[a]++; const d0 = D[at(...c)], d1 = D[at(...q)]; if (d0 < 0 === d1 < 0) continue; const u = (a + 1) % 3, v = (a + 2) % 3, g = (x: number, y: number) => { const o: P3 = [i, j, k]; o[u] -= x; o[v] -= y; return id[at(...o)]; }, A = g(0, 0), B = g(1, 0), C1 = g(1, 1), E = g(0, 1); if (d0 < 0) I.push(A, B, C1, A, C1, E); else I.push(A, C1, B, A, E, C1); }
  const N: number[] = [], e = 0.006; for (let i = 0; i < P.length; i += 3) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]], v = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); N.push(v.x, v.y, v.z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); g.setIndex(I); return g;
}
/** 弧光：u 沿弧、v 由內到外 */
function arcGeo(ang: number, r0: number, r1: number) {
  const P: number[] = [], T: number[] = [], I: number[] = [], n = 72; for (let i = 0; i <= n; i++) { const u = i / n, a = (u - 0.5) * ang, w = Math.pow(Math.sin(Math.PI * clamp(u, 0.004, 0.996)), 0.75); for (const v of [0, 1]) { const r = lerp(r1 - (r1 - r0) * w, r1, v); P.push(Math.sin(a) * r, Math.cos(a) * r, 0); T.push(u, v); } if (i < n) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** 地裂紋：黑底白線 */
function crackTex() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!, R = rng(5); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const run = (x: number, y: number, a: number, w: number, len: number, d: number) => {
    const n = Math.round(len / 26); for (let i = 0; i < n; i++) { const b = a + (R() - 0.5) * 1.25, l = 15 + R() * 24, X = x + Math.cos(b) * l, Y = y + Math.sin(b) * l; g.lineWidth = Math.max(1.2, w * (1 - i / n)); g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); x = X; y = Y; if (d < 2 && R() < 0.27) run(x, y, a + (R() > 0.5 ? 1 : -1) * (0.5 + R() * 0.6), w * (1 - i / n) * 0.65, len * 0.42, d + 1); }
  };
  for (let i = 0; i < 11; i++) run(512, 512, (i / 11) * 6.283 + R() * 0.35, 17, 330 + R() * 150, 0);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export function buildShapes(grp: THREE.Group) {
  const C = () => ({ uC0: { value: col(0xffffff) }, uC1: { value: col(0xffffff) } }), K = () => ({ uK: { value: 0 }, uA: { value: 1 }, uS: { value: 0 } });
  const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), up = new THREE.PlaneGeometry(2, 2), tube = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0), palmG = palmGeo();
  const ringFrag = `float r=length(vU*2.-1.),an=atan(vU.y-.5,vU.x-.5);float n=vn(vec3(cos(an)*3.,sin(an)*3.,uS+uK*2.));float e=mix(.12,.95,1.-pow(1.-uK,2.6));float w=mix(.26,.02,uK);float o=e-r+(n-.5)*.07;
    a=smoothstep(-.012,.012,o)*(1.-smoothstep(w*.6,w,o));float hot=1.-smoothstep(0.,w*.45,o);c=mix(uC1,uC0,hot);a=a*(1.-smoothstep(.62,1.,uK))*uA+smoothstep(0.,.5,e-r)*0.;a+=pow(max(0.,1.-abs(o)*5.),3.)*.28*(1.-uK)*uA*step(r,1.);g=.6;`;
  const auraFrag = `float an=vU.x*6.2832;float n=fbm(vec3(cos(an)*4.6,vU.y*1.5-uT*3.2,sin(an)*4.6+uS));float e=n-.30-vU.y*.42-.05*sin(an*3.+uT);a=smoothstep(.0,.05,e)*.20+smoothstep(.13,.17,e)*.34;c=mix(uC1*.9,uC0*.8,smoothstep(.12,.2,e));a*=uA*smoothstep(0.,.10,vU.y)*(1.-smoothstep(.75,1.,vU.y))*smoothstep(.1,.75,abs(dot(normalize(vN),normalize(vV))));g=.9;`;
  const palmFrag = `vec3 N=normalize(vN),E=normalize(vV);float f=1.-abs(dot(N,E));float n=fbm(vL*2.4+vec3(0.,-uT*1.5,uS));float l=N.y*.5+.5;
    c=uC1*mix(.16,.5,smoothstep(.3,.62,n*.55+l*.45));c=mix(c,uC1*1.15,smoothstep(.40,.50,f+(n-.5)*.3));c=mix(c,uC0,smoothstep(.66,.76,f+(n-.5)*.22));
    float q1=abs(vL.y-.16-.30*vL.x*vL.x+vL.x*.10),q2=abs(vL.y-.0-.34*vL.x),q3=abs(length(vL.xy-vec2(-.46,-.36))-.44);float ln=max(max(smoothstep(.022,.006,q1),smoothstep(.02,.005,q2)*step(-.3,vL.x)),smoothstep(.024,.006,q3)*step(vL.x,.05))*step(.06,vL.z)*step(abs(vL.x),.40)*step(-.42,vL.y)*step(vL.y,.4);c=mix(c,uC0,ln*.8);
    a=uA*mix(.80,1.,smoothstep(.3,.6,f));float cut=uK*1.15-.08+smoothstep(-.55,-1.05,vL.y)*.95;if(n<cut)discard;c+=uC1*smoothstep(.10,0.,n-cut)*step(.02,cut)*1.6;g=.12;`;
  return {
    /** 衝擊環。平放；要直立時轉 x */
    ring: new Pool(grp, flat, 10, () => fxMat(ringFrag, { ...C(), ...K() }), 21),
    /** 劍弧。uK 由 0 掃到 1 */
    slash: new Pool(grp, arcGeo(3.5, 0.52, 1), 8, () => fxMat(`float h=uK*1.75,d=h-vU.x;float vis=smoothstep(0.,.03,d)*(1.-smoothstep(.35,.95,d));float n=vn(vec3(vU.x*5.+uS,vU.y*22.,uS));float st=smoothstep(.25,.75,n+vU.y*.45);a=vis*mix(st,1.,smoothstep(.72,.94,vU.y))*uA;a*=smoothstep(0.,.25,vU.y);
      float hot=smoothstep(.70,.93,vU.y);c=mix(uC1,uC0,hot);c+=uC0*smoothstep(.16,0.,d)*1.2;g=mix(.35,.8,hot);`, { ...C(), ...K() }), 24),
    /** 光束：沿 +y，長 1 */
    beam: new Pool(grp, tube, 12, () => fxMat(`float f=abs(dot(normalize(vN),normalize(vV)));float n=vn(vec3(vU.x*8.,vU.y*9.-uT*16.,uS));float core=smoothstep(.80,.93,f+(n-.5)*.16);a=smoothstep(.0,.7,f)*.8+core;c=mix(uC1,uC0,core);a*=step(vU.y,uK)*uA*smoothstep(0.,.02,vU.y);a*=1.-smoothstep(.86,1.,vU.y/max(uK,.01))*(1.-step(.999,uK));a=min(a,1.);g=.7;`, { ...C(), ...K(), uTip: { value: 0 } }, {}, 'p.xz*=mix(1.,1.-uv.y,uTip);'), 25),
    /** 真氣火焰 */
    aura: new Pool(grp, new THREE.CylinderGeometry(1.25, 0.82, 1, 40, 1, true).translate(0, 0.5, 0), 4, () => fxMat(auraFrag, { ...C(), ...K() }), 19),
    palm: new Pool(grp, palmG, 14, () => fxMat(palmFrag, { ...C(), ...K() }, { depthWrite: true, side: THREE.FrontSide }), 23),
    /** 氣球／黑洞：邊緣亮、內裡 uC1 */
    orb: new Pool(grp, new THREE.IcosahedronGeometry(1, 12), 4, () => fxMat(`vec3 N=normalize(vN),E=normalize(vV);float f=1.-abs(dot(N,E));float n=fbm(vL*2.2+vec3(uT*1.3,-uT*.8,uS));c=mix(uC1*(.6+.8*n),uC0,smoothstep(.42,.68,f+(n-.5)*.5));a=uA*mix(.85,1.,f);g=uK;`, { ...C(), ...K() }), 22),
    crack: new Pool(grp, flat, 4, () => fxMat(`float r=length(vU*2.-1.);float m=texture2D(uM,vU).r;float rev=smoothstep(uK*1.15,uK*1.15-.12,r);m*=rev;a=smoothstep(.15,.6,m);float heat=uS*(1.2-r);c=mix(vec3(.06,.045,.04),uC0,clamp(heat*smoothstep(.45,1.,m),0.,1.));float gl=pow(max(0.,1.-r),2.)*uS*.35*rev;c=mix(uC1,c,step(.2,a));a=max(a,gl)*uA;g=clamp(heat,0.,1.)*.4;`, { ...C(), ...K(), uM: { value: crackTex() } }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 12),
    /** 全螢幕速度線與閃光 */
    lines: new Pool(grp, up, 1, () => fxMat(`vec2 q=(vU*2.-1.);q.x*=uS;float r=length(q),an=atan(q.y,q.x);float t=floor(uT*16.);float n=vn(vec3(cos(an)*26.,sin(an)*26.,t*7.1));float n2=vn(vec3(cos(an)*60.,sin(an)*60.,t*3.7));a=smoothstep(.60,.72,n*.7+n2*.45)*smoothstep(.62,1.5,r+(n2-.5)*.5)*uA;c=uC0;a=max(a,uK);c=mix(c,uC1,uK);g=.15;`, { ...C(), ...K() }, { depthTest: false }, ''), 60),
  };
}
export type Shapes = ReturnType<typeof buildShapes>;

// ───── 金龍 ─────
const RINGS = 110, SEG = 16;
/** 龍頭：吻部朝 +z。顏色編號寫進 uv.x：0 金鱗、1 角與牙、2 眼、3 鬃毛、4 口腔 */
function headGeo() {
  const parts: THREE.BufferGeometry[] = [], put = (g: THREE.BufferGeometry, id: number) => { const n = g.index ? g.toNonIndexed() : g, c = n.attributes.position.count, u = new Float32Array(c * 2); for (let i = 0; i < c; i++) { u[i * 2] = id; u[i * 2 + 1] = clamp(-n.attributes.position.getZ(i) * 0.5 + 0.3); } n.setAttribute('uv', new THREE.BufferAttribute(u, 2)); parts.push(n); };
  const horn = (pts: THREE.Vector3[], r: number, id: number, tip = 0.04, seg = 14) => { const cv = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(cv, seg, r, 8), p = g.attributes.position, q = V(), o = V(); for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 9) / seg; cv.getPointAt(Math.min(1, u), o); q.fromBufferAttribute(p, i).sub(o).multiplyScalar(lerp(1, tip, Math.pow(u, 1.3))).add(o); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); put(g, id); };
  const taper = (g: THREE.BufferGeometry, z0: number, z1: number, k: number, ky = k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = clamp((p.getZ(i) - z0) / (z1 - z0)); p.setXY(i, p.getX(i) * lerp(1, k, t), p.getY(i) * lerp(1, ky, t)); } g.computeVertexNormals(); return g; };
  put(new THREE.SphereGeometry(0.5, 24, 18).scale(1, 0.86, 1.08), 0);
  put(taper(new RoundedBoxGeometry(0.78, 0.42, 1.15, 6, 0.17), -0.5, 0.58, 0.72, 0.86).translate(0, 0.0, 0.72), 0); // 上吻
  put(new THREE.SphereGeometry(0.24, 18, 12).scale(1.35, 0.72, 0.9).translate(0, 0.13, 1.2), 0); for (const s of [-1, 1]) { put(new THREE.SphereGeometry(0.13, 12, 10).translate(s * 0.17, 0.24, 1.22), 0); put(new THREE.SphereGeometry(0.055, 8, 6).translate(s * 0.19, 0.25, 1.34), 4); }
  put(taper(new RoundedBoxGeometry(0.66, 0.2, 1.15, 5, 0.09), -0.5, 0.58, 0.68, 0.8).translate(0, 0, 0.52).rotateX(0.5).translate(0, -0.27, 0.12), 0); // 下顎
  put(new RoundedBoxGeometry(0.46, 0.1, 0.95, 4, 0.05).translate(0, 0.09, 0.5).rotateX(0.42).translate(0, -0.24, 0.14), 4);
  for (const s of [-1, 1]) {
    put(new THREE.ConeGeometry(0.075, 0.34, 8).rotateX(Math.PI).translate(s * 0.22, -0.27, 1.12), 1); for (const [z, h] of [[0.9, 0.16], [0.74, 0.18], [0.58, 0.14]]) put(new THREE.ConeGeometry(0.05, h, 6).rotateX(Math.PI).translate(s * 0.29, -0.23, z), 1);
    put(new THREE.ConeGeometry(0.06, 0.26, 8).translate(s * 0.2, -0.46, 0.98), 1);
    put(new THREE.SphereGeometry(0.13, 14, 10).scale(0.8, 0.85, 1.15).rotateY(s * 0.3).translate(s * 0.36, 0.2, 0.42), 2);
    horn([V(s * 0.2, 0.3, 0.72), V(s * 0.38, 0.4, 0.5), V(s * 0.5, 0.44, 0.22), V(s * 0.6, 0.6, -0.1)], 0.1, 0, 0.1); // 眉
    horn([V(s * 0.22, 0.36, 0.0), V(s * 0.36, 0.78, -0.35), V(s * 0.42, 1.0, -0.85), V(s * 0.52, 1.5, -1.25)], 0.1, 1); horn([V(s * 0.38, 0.86, -0.5), V(s * 0.62, 1.1, -0.5), V(s * 0.72, 1.36, -0.66)], 0.06, 1, 0.05, 8); // 角
    horn([V(s * 0.46, 0.1, 0.0), V(s * 0.78, 0.2, -0.2), V(s * 0.95, 0.36, -0.5)], 0.13, 0, 0.05, 8); // 耳
    horn([V(s * 0.24, 0.12, 1.2), V(s * 0.72, 0.2, 1.42), V(s * 1.12, -0.1, 0.9), V(s * 1.3, 0.2, 0.1), V(s * 1.62, 0.1, -0.8)], 0.045, 3, 0.1, 26); // 鬚
    for (let i = 0; i < 6; i++) { const a = 0.35 + i * 0.42; horn([V(s * Math.sin(a) * 0.4, Math.cos(a) * 0.36, -0.12), V(s * Math.sin(a) * 0.72, Math.cos(a) * 0.62 + 0.05, -0.62), V(s * Math.sin(a) * 0.82, Math.cos(a) * 0.8 + 0.16, -1.3 + (i % 2) * 0.3)], 0.15, 3, 0.02, 10); } // 鬃
    for (let i = 0; i < 2; i++) horn([V(s * (0.12 + i * 0.12), -0.5, 0.8 - i * 0.35), V(s * (0.16 + i * 0.16), -0.85, 0.62 - i * 0.35), V(s * (0.2 + i * 0.2), -1.02, 0.2 - i * 0.35)], 0.075, 3, 0.03, 8); // 鬍
  }
  return mergeGeometries(parts.map(g => { const n = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) n.setAttribute(k, g.attributes[k]); return n; }))!;
}
function clawGeo() {
  const parts: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, id: number) => { const n = g.toNonIndexed(), u = new Float32Array(n.attributes.position.count * 2).fill(0.4); for (let i = 0; i < u.length; i += 2) u[i] = id; n.setAttribute('uv', new THREE.BufferAttribute(u, 2)); parts.push(n); };
  add(new THREE.CapsuleGeometry(0.15, 0.42, 5, 10).translate(0, -0.25, 0).rotateZ(0.9).rotateX(0.5), 0); add(new THREE.CapsuleGeometry(0.1, 0.4, 5, 10).translate(0, -0.22, 0).rotateX(-0.9).translate(0.42, -0.4, -0.18), 0);
  for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.055, 0.36, 7).translate(0, -0.2, 0).rotateX(-1.1).rotateY((i - 1.5) * 0.5).translate(0.42, -0.6, 0.12), 1); return mergeGeometries(parts)!;
}
const DRAGON = (body: boolean) => `vec3 N=normalize(vN),E=normalize(vV);if(dot(N,E)<0.)N=-N;float f=1.-abs(dot(N,E));float l=dot(N,normalize(vec3(-.45,.8,.45)))*.5+.5;float n=fbm(vW*1.6+vec3(-uT*2.,0.,0.));
  float id=${body ? '(vU.y>1.5?3.:0.)' : 'floor(vU.x+.5)'};vec3 lo=vec3(.50,.10,.006),mi=vec3(.98,.40,.022),hi=vec3(1.5,1.0,.24);float sc=0.;
  ${body ? `if(id<.5){vec2 q=vec2(vU.x*uS,vU.y*14.);float ro=floor(q.x);q.y+=.5*mod(ro,2.);vec2 w=vec2(fract(q.x),fract(q.y)-.5);sc=smoothstep(.09,.0,abs(length(vec2(w.x*.95,w.y*1.15))-.62))*step(w.x,.75);float be=1.-smoothstep(.15,.19,abs(vU.y-.5));if(be>.5){sc=smoothstep(.12,.0,abs(fract(vU.x*uS*.8)-.5))*.8;lo=vec3(.72,.26,.03);mi=vec3(1.15,.66,.13);hi=vec3(1.5,1.15,.45);}}` : ''}
  if(id>.5&&id<1.5){lo=vec3(.6,.36,.16);mi=vec3(1.1,.9,.55);hi=vec3(1.6,1.45,1.1);}if(id>2.5&&id<3.5){lo=vec3(.42,.03,.008);mi=vec3(1.0,.13,.012);hi=vec3(1.7,.5,.05);}
  float k=l+(n-.5)*.18;c=mix(lo,mi,smoothstep(.40,.46,k));c=mix(c,hi,smoothstep(.76,.82,k));c*=1.-sc*.5;if(id>1.5&&id<2.5)c=mix(vec3(2.6,2.4,1.6),vec3(.9,.03,.0),step(.86,1.-f));if(id>3.5)c=vec3(.5,.03,.01)+n*.35;
  c+=vec3(1.7,.8,.12)*pow(f,2.6)*.8;float dz=fbm(vW*2.4+7.);if(dz<uD)discard;c+=vec3(3.,1.7,.4)*smoothstep(.1,0.,dz-uD)*step(.001,uD);a=uA;g=0.;`;

export class Dragon {
  readonly grp = new THREE.Group(); private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private body: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private hull: THREE.Mesh; private head: THREE.Mesh; private claws: THREE.Mesh[] = [];
  private pts: THREE.Vector3[] = []; len = 1; readonly size: number; readonly tip = V(); readonly at = V(); private u = { uD: { value: 0 }, uA: { value: 1 }, uS: { value: 46 } };
  constructor(parent: THREE.Group, readonly L = 8.4, readonly R = 0.34) {
    this.size = L; const n = RINGS * (SEG + 1), fin = RINGS * 2, P = new Float32Array((n + fin) * 3), T = new Float32Array((n + fin) * 2), I: number[] = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j <= SEG; j++) { const k = i * (SEG + 1) + j; T[k * 2] = i / (RINGS - 1); T[k * 2 + 1] = j / SEG; if (i < RINGS - 1 && j < SEG) I.push(k, k + SEG + 1, k + 1, k + 1, k + SEG + 1, k + SEG + 2); }
    for (let i = 0; i < RINGS; i++) { const k = n + i * 2; T[k * 2] = T[k * 2 + 2] = i / (RINGS - 1); T[k * 2 + 1] = T[k * 2 + 3] = 2; if (i < RINGS - 1) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(P, 3); this.nor = new THREE.BufferAttribute(new Float32Array(P.length), 3); g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setIndex(I);
    const mk = (body: boolean) => { const m = fxMat(DRAGON(body), this.u, { depthWrite: true }, 'vW=(modelMatrix*vec4(p,1.)).xyz;'); for (const s of ['vertexShader', 'fragmentShader'] as const) m[s] = 'varying vec3 vW;' + m[s]; return m; };
    // 外圍光暈：沿法線外擴的背面
    const halo = (w: string) => { const m = fxMat('float f=abs(dot(normalize(vN),normalize(vV)));c=vec3(1.5,.42,.03);a=pow(f,1.8)*.26*uA*(1.-smoothstep(0.,.35,uD));g=1.;', this.u, { side: THREE.BackSide }, `p+=normal*${w};`); return m; };
    this.body = hide(new THREE.Mesh(g, mk(true))); this.hull = hide(new THREE.Mesh(g, halo('.13'))); const hg = headGeo(), cg = clawGeo(), hm = mk(false); this.head = hide(new THREE.Mesh(hg, hm)); const hh = hide(new THREE.Mesh(hg, halo('.07'))); this.head.add(hh); this.head.scale.setScalar(R * 2.15);
    this.body.renderOrder = this.head.renderOrder = 23; this.hull.renderOrder = hh.renderOrder = 22;
    for (let i = 0; i < 4; i++) { const m = hide(new THREE.Mesh(cg, hm)); m.renderOrder = 23; m.scale.setScalar(R * 2.1); this.claws.push(m); }
    this.grp.add(this.body, this.hull, this.head, ...this.claws); this.grp.visible = false; parent.add(this.grp);
  }
  route(p: THREE.Vector3[]) { const c = new THREE.CatmullRomCurve3(p, false, 'centripetal'); c.arcLengthDivisions = 900; this.len = c.getLength(); this.pts = c.getSpacedPoints(700); }
  point(s: number, o: THREE.Vector3) { const f = clamp(s / this.len) * 700, i = Math.min(699, Math.floor(f)); return o.lerpVectors(this.pts[i], this.pts[i + 1], f - i); }
  /** s：龍頭沿路徑走過的長度；fade 0 至 1 為化作光點 */
  pose(s: number, t: number, fade = 0) {
    this.grp.visible = fade < 1; this.u.uD.value = fade * 0.95; const P = this.pos.array as Float32Array, N = this.nor.array as Float32Array, c = V(), d = V(), up = V(), r = V(), n0 = RINGS * (SEG + 1), body = this.L;
    let ci = 0;
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1), q = s - (1 - u) * body, w = Math.sin(u * 13 - t * 7) * 0.16 * smooth(1, 0.8, u) * smooth(0, 1.5, q); this.point(Math.max(0, q), c); this.point(Math.max(0, q) + 0.12, d).sub(this.point(Math.max(0, q) - 0.12, r)).normalize();
      up.set(0, 1, 0).addScaledVector(d, -d.y).normalize(); r.crossVectors(up, d).normalize(); c.addScaledVector(r, w).addScaledVector(up, w * 0.5);
      const rad = this.R * smooth(-0.02, 0.5, u) * lerp(1, 0.8, smooth(0.72, 1, u)) * (1 + 0.12 * Math.sin(u * 9)) * smooth(0, 0.5, q);
      for (let j = 0; j <= SEG; j++) { const a = (j / SEG) * 6.2832, x = Math.sin(a), y = Math.cos(a), k = (i * (SEG + 1) + j) * 3; for (let e = 0; e < 3; e++) { const m = r.getComponent(e) * x + up.getComponent(e) * y; N[k + e] = m; P[k + e] = c.getComponent(e) + m * rad; } }
      const k = (n0 + i * 2) * 3, h = rad * (i % 3 === 0 ? 2.15 : i % 3 === 1 ? 1.75 : 1.2), b = -0.18 * (i % 3 === 0 ? 1 : 0); for (let e = 0; e < 3; e++) { P[k + e] = c.getComponent(e) + up.getComponent(e) * rad * 0.8; P[k + 3 + e] = c.getComponent(e) + up.getComponent(e) * h + d.getComponent(e) * b; N[k + e] = N[k + 3 + e] = r.getComponent(e); }
      while (ci < 4 && u >= [0.42, 0.42, 0.8, 0.8][ci]) { const m = this.claws[ci], sd = ci % 2 ? 1 : -1; m.visible = q > 0.4; m.position.copy(c).addScaledVector(r, sd * rad * 0.7).addScaledVector(up, -rad * 0.4); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, up, d)); m.rotateX(Math.sin(t * 6 + ci) * 0.35); m.scale.set(sd * this.R * 2.1, this.R * 2.1, this.R * 2.1); ci++; }
      if (i === RINGS - 1) { this.head.position.copy(c).addScaledVector(d, this.R * 0.5); this.head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, up, d)); this.head.scale.setScalar(this.R * 2.15 * smooth(0, 1, s)); this.at.copy(this.head.position); this.tip.copy(d); }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
  hideAll() { this.grp.visible = false; }
}
