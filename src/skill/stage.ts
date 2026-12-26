import * as THREE from 'three';
import { Kit } from '../kit';
import { hall, lantern, paifang } from '../arch';
import { bush, cherry, cloudPine, pine, stones, tree } from '../nature';
import { cumulus } from '../fx';
import { groundMaterial } from '../surface';
import { C, V3, fbm, mix, mul, noise, rng } from '../util';
import { N3, U, hide } from './glsl';

/** 華山論劍台：雲海上的山頂石台，全部沿用大地圖的建材和植物 */
export function buildStage(mat: THREE.Material, lite: boolean) {
  const grp = new THREE.Group(), k = new Kit(); k.rand = rng(77); const R = k.rand, G = 0x7d7f86;
  // 山體
  k.rock(0, -9.2, 0, 14.6, 9, G, { top: 0x86a551, chamfer: 0.97, taper: 0.96 });
  for (const [x, z, r, h, y] of [[-13.5, -6, 3.4, 7.4, -9], [12.8, -8, 3.8, 8.2, -9], [-9.4, -12.4, 3, 9.4, -9], [14, 5, 3, 7.2, -9], [-14, 5.5, 2.8, 7, -9], [6.4, -14, 2.6, 9.8, -9]]) k.rock(x, y, z, r, h, mul(C(G), 0.94 + R() * 0.16), { top: 0x86a551 });
  // 石台：三層收邊，中央鋪磚
  const oct = (r: number, y: number, h: number, c: number, seg = 48) => k.cyl(r, r, h, 0, y, 0, c, seg, { flat: false });
  oct(8.5, -0.42, 0.2, 0x8f897c); oct(8.15, -0.24, 0.18, 0xc9c3b2); oct(7.75, -0.1, 0.095, 0xb9b4a6); oct(7.2, -0.02, 0.02, 0x9a978f); oct(2.05, -0.004, 0.012, 0xcfc7b3); oct(1.8, 0.006, 0.008, 0x8f897c); oct(1.66, 0.012, 0.006, 0xd2ccbc);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + 0.196, open = Math.abs(Math.sin(a)) > 0.93; if (open) continue; k.at(Math.cos(a) * 7.95, -0.06, Math.sin(a) * 7.95, -a, 1, () => { k.box(0.24, 0.5, 0.24, 0, 0, 0, 0xc9c3b2, { bev: 0.03, grad: 0.2 }); k.box(0.3, 0.07, 0.3, 0, 0.48, 0, 0xddd5c0, { bev: 0.02 }); k.ball(0.1, 0, 0.62, 0, 0xddd5c0, { d: 2, flat: false }); }); }
  // 後方大殿、牌坊、石燈
  hall(k, -0.6, -10.9, 0, { w: 4.6, d: 2.2, h: 1.25, tiers: 2, roof: 0x5b7490, rh: 1.2, kind: 'xie', plinth: 0.42 }, -0.24); hall(k, -6.6, -9.7, 0.5, { w: 1.3, d: 1.3, h: 0.9, tiers: 3, roof: 0x3f7a58, rh: 0.95, shrink: 0.8, plinth: 0.24 }, -0.24); hall(k, 6.7, -9.3, -0.5, { w: 1.9, d: 1.5, h: 1, roof: 0x5b7490, rh: 0.8, kind: 'xie', plinth: 0.24 }, -0.24);
  paifang(k, 10.6, -0.24, -1.6, Math.PI / 2, 2.2, 2.3, 0x5b7490); for (const [x, z] of [[-3.7, -7.95], [2.6, -7.95], [-8.7, -2.6], [8.8, 2.6]]) lantern(k, x, -0.24, z, 1.35);
  for (const [x, z, s] of [[-9.6, -4.6, 2], [9.8, -5.6, 2.2], [-10.8, 1.4, 1.7], [11.2, 3.2, 1.6], [4.2, -12, 1.8]]) cloudPine(k, x, -0.22, z, s); cherry(k, -10.6, -0.22, -7.6, 1.55); cherry(k, 8.4, -0.22, -7.4, 1.3); for (const [x, z, h] of [[-8.7, 5.2, 0xc8502c], [9.6, 6.2, 0xdc9a2c], [-4.4, -12.4, 0x5a9438], [11.6, -3.9, 0xc8502c], [-12, -2.2, 0xdc9a2c]]) tree(k, x, -0.22, z, 1.7 + R() * 0.5, h);
  for (let i = 0; i < 46; i++) { const a = R() * 6.283, r = 9 + R() * 3.9, x = Math.cos(a) * r, z = Math.sin(a) * r; if (z < -7 && Math.abs(x) < 8.6) continue; i % 4 === 0 ? stones(k, x, -0.2, z, 1.3) : i % 9 === 1 ? pine(k, x, -0.22, z, 1.2 + R() * 0.6) : bush(k, x, -0.22, z, 1.25 + R() * 0.6); }
  // 遠峰
  for (let i = 0; i < 15; i++) { const a = -2.95 + (i / 14) * 5.9 - Math.PI / 2, r = 40 + R() * 24, h = 18 + R() * 17; k.peak(Math.cos(a) * r, Math.sin(a) * r, 9 + R() * 6, h, { c: C(i % 3 ? 0x7b8698 : 0x8c96a6), snow: i % 2 ? 0.55 : undefined, y: -15, n: 0 }); }
  const m = k.build(mat); grp.add(m);
  // 山頂草地：同一套地面材質
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d')!, im = g.createImageData(256, 256), t = new THREE.Color(), lo = document.createElement('canvas'); lo.width = lo.height = 256;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const x = (i / 255 - 0.5) * 29, z = (j / 255 - 0.5) * 29, d = Math.hypot(x, z) + (noise(x * 0.8, z * 0.8) - 0.5) * 1.4; let c = mix(C(0x769c3e), C(0xa8ac46), fbm(x * 0.2, z * 0.2)); if (d < 9.6) c = mix(c, C(0xcdb98a), Math.min(1, (9.6 - d) * 1.6)); t.setRGB(c[0], c[1], c[2]).convertLinearToSRGB(); im.data.set([t.r * 255, t.g * 255, t.b * 255, 255], (j * 256 + i) * 4); }
  lo.getContext('2d')!.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(lo, 0, 0, 1024, 1024); for (let i = 0; i < 5000; i++) { const x = R() * 1024, y = R() * 1024; if (Math.hypot(x - 512, y - 512) < 330) continue; g.strokeStyle = R() > 0.55 ? 'rgba(190,185,110,.2)' : 'rgba(35,50,20,.2)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R() * 4 - 2, y - 4 - R() * 6); g.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const dg = new THREE.CircleGeometry(13.7, 72).rotateX(-Math.PI / 2), P = dg.attributes.position, uv = dg.attributes.uv; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), q = i ? 0.93 + noise(x * 0.4 + 9, z * 0.4) * 0.12 : 1; P.setXYZ(i, x * q, 0, z * q); uv.setXY(i, x * q / 29 + 0.5, 0.5 - z * q / 29); }
  const land = new THREE.Mesh(dg, groundMaterial(tex, lite)); land.position.y = -0.185; land.receiveShadow = true; grp.add(land);
  // 雲海與積雲
  const dim = { value: 0 }, sea = hide(new THREE.Mesh(new THREE.CircleGeometry(190, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uDim: dim }, transparent: true, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;uniform float uT,uDim;${N3}
    void main(){vec3 p=vec3(w.x*.085-uT*.03,uT*.02,w.z*.12);float n=fbm(p),m=fbm(p+vec3(.10,0.,-.09));vec3 c=mix(vec3(.46,.63,.86),vec3(.80,.89,.97),smoothstep(.36,.42,n));c=mix(c,vec3(1.,1.,1.),smoothstep(.0,.05,n-m+.01)*smoothstep(.42,.5,n));float d=length(w.xz);c=mix(c,vec3(.80,.89,.95),smoothstep(40.,150.,d));c*=mix(vec3(1.),vec3(.10,.12,.24),uDim);gl_FragColor=vec4(c,1.-smoothstep(130.,188.,d));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }))); sea.position.y = -7; sea.renderOrder = -1; grp.add(sea);
  const heap = [cumulus(4), cumulus(11)], clouds: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [], pg = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 20; i++) { const a = R() * 6.283, low = i < 14, r = low ? 19 + R() * 14 : 44 + R() * 20, s = low ? 9 + R() * 8 : 16 + R() * 12, c = hide(new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: heap[i % 2], transparent: true, depthWrite: false, opacity: 0.95, fog: false }))); c.position.set(Math.cos(a) * r, low ? -6 + R() * 2.2 : 10 + R() * 9, Math.sin(a) * r); c.scale.set(s, s * 0.5, 1); grp.add(c); clouds.push(c); }
  // 旗幡
  const flags: { p: THREE.BufferAttribute; b: Float32Array; s: number }[] = [];
  for (const [x, z, c] of [[-5.4, -7.3, 0xb5301f], [4.4, -7.3, 0xb5301f], [-8.3, 3.3, 0x2f6fae], [8.4, -3.2, 0xd9a441]] as V3[]) { const fg = new THREE.PlaneGeometry(0.62, 2.1, 4, 14).translate(0.36, -1.05, 0), f = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 })), q = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.7, 8), new THREE.MeshStandardMaterial({ color: 0x5b331b })); f.position.set(x, 3.3, z); q.position.set(x, 1.6, z); f.castShadow = q.castShadow = true; grp.add(f, q); flags.push({ p: fg.attributes.position as THREE.BufferAttribute, b: (fg.attributes.position.array as Float32Array).slice(), s: x }); }
  return { grp, tick(t: number, dt: number, cam: THREE.Camera, gust: number, d: number) {
    dim.value = d; for (const c of clouds) { c.quaternion.copy(cam.quaternion); c.position.x += dt * 0.18; if (c.position.x > 60) c.position.x = -60; c.material.color.setRGB(1 - d * 0.88, 1 - d * 0.86, 1 - d * 0.74); }
    for (const f of flags) { for (let i = 0; i < f.p.count; i++) { const y = -f.b[i * 3 + 1] / 2.1; f.p.setZ(i, Math.sin(y * 5 - t * (3 + gust * 5) + f.s) * (0.08 + gust * 0.16) * y); f.p.setX(i, f.b[i * 3] + y * gust * 0.7); } f.p.needsUpdate = true; }
  } };
}

/** 木人樁：受擊會搖晃、彈起、退後，再自行回位 */
export class Dummy {
  readonly root = new THREE.Group(); private tilt = new THREE.Group(); private a = 0; private va = 0; private y = 0; private vy = 0; private x = 0; private vx = 0; private r = 0; private vr = 0; readonly home: THREE.Vector3;
  constructor(mat: THREE.Material, x: number, z: number, s = 1) {
    this.home = new THREE.Vector3(x, 0, z); const k = new Kit(), W = 0xb5692e, D = 0x7a3f1d; k.rand = rng(4 + x * 10);
    k.cyl(0.62, 0.55, 0.16, 0, 0, 0, D, 28); k.cyl(0.5, 0.42, 0.12, 0, 0.16, 0, W, 28); k.cyl(0.23, 0.22, 1.62, 0, 0.26, 0, W, 18, { grad: 0.2 }); k.ball(0.27, 0, 2.06, 0, 0xc4763a, { d: 3, flat: false, sy: 1.05 }); k.cyl(0.29, 0.29, 0.1, 0, 2.05, 0, 0xb5301f, 20); k.ball(0.08, 0.05, 2.1, -0.32, 0xb5301f, { d: 2, flat: false });
    for (let i = 0; i < 6; i++) k.cyl(0.25, 0.25, 0.045, 0, 0.86 + i * 0.056, 0, i % 2 ? 0xe0b679 : 0xcbb27c, 18); for (const [y, a, l] of [[1.66, 0.5, 0.62], [1.62, -0.5, 0.62], [1.34, 0, 0.55]]) k.at(0, y, 0, a, 1, () => k.cyl(0.062, 0.05, l, -0.18, 0, 0, W, 10, { rz: Math.PI / 2 })); k.at(0, 0.62, 0, 0, 1, () => k.cyl(0.07, 0.055, 0.5, -0.18, 0, 0, W, 10, { rz: 2 }));
    k.at(-0.235, 1.86, 0, -Math.PI / 2, 1, () => k.box(0.2, 0.05, 0.03, 0, -0.05, 0, 0xb5301f)); const m = k.build(mat); m.scale.setScalar(s); this.tilt.add(m); this.root.add(this.tilt); this.root.position.copy(this.home);
  }
  at(h = 1.25) { return new THREE.Vector3(this.root.position.x - 0.15, h + this.y, this.root.position.z); }
  hit(k: number, up = 0) { this.va += 3.4 * k; this.vx += 1.6 * k; this.vy += up; this.vr += (Math.random() - 0.5) * 3 * k; }
  tick(dt: number) {
    if (dt <= 0) return; this.va += (-95 * this.a - 5 * this.va) * dt; this.a = Math.max(-0.7, Math.min(0.95, this.a + this.va * dt)); this.vy -= 15 * dt; this.y += this.vy * dt; if (this.y <= 0) { this.y = 0; this.vy = this.vy < -2 ? -this.vy * 0.28 : 0; }
    this.vx += (-9 * this.x - 5.2 * this.vx) * dt; this.x += this.vx * dt; this.vr += (-14 * this.r - 3 * this.vr) * dt; this.r += this.vr * dt; this.tilt.rotation.z = -this.a; this.tilt.rotation.y = this.r; this.root.position.set(this.home.x + this.x, this.y, this.home.z);
  }
  reset() { this.a = this.va = this.y = this.vy = this.x = this.vx = this.r = this.vr = 0; this.tilt.rotation.set(0, 0, 0); this.root.position.copy(this.home); }
}
