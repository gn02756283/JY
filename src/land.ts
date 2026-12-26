import * as THREE from 'three';
import { BRIDGES, CANYON, CH, HX, HZ, LANDS, duneH, isLand, roads } from './layout';
import { air, bankMaterial, groundMaterial } from './surface';
import { C, RGB, V3, clamp, fbm, lerp, mix, mul, noise, rng, smooth } from './util';

const hexs = (h: number) => C(h);

function biome(x: number, z: number): RGB {
  const w = (fbm(x * 0.18 + 5, z * 0.18) - 0.5) * 7, w2 = (fbm(x * 0.4, z * 0.4 + 40) - 0.5) * 3;
  // 草原：橄欖綠帶一點秋黃
  let c = mix(hexs(0x769c3e), hexs(0xa8ac46), smooth(0.35, 0.75, fbm(x * 0.13, z * 0.13)));
  c = mix(c, hexs(0xc9a644), 0.5 * smooth(0.6, 0.82, fbm(x * 0.21 + 30, z * 0.21 + 9)));
  c = mix(c, hexs(0x5f9c44), 0.7 * smooth(8, 22, x + w));
  // 青山
  const g = smooth(-7, -14, x + w * 0.6) * smooth(5.4, 10, z + w * 0.5);
  c = mix(c, mix(hexs(0x3f8a4e), hexs(0x66a852), fbm(x * 0.3, z * 0.3)), g);
  // 沙漠
  const ds = Math.max(smooth(-11.4, -15.4, x + w * 0.5 - Math.max(0, z) * 0.35), smooth(-3, -8, x + w * 0.6) * smooth(-10.5, -14, z + w2));
  const d = ds * smooth(9, 5, z + w * 0.6);
  c = mix(c, mix(hexs(0xdf9a50), hexs(0xeeb975), fbm(x * 0.25, z * 0.25)), d);
  const rd = Math.hypot((x + 13) / 6.4, (z + 11.6) / 6);
  c = mix(c, mix(hexs(0xb95f38), hexs(0xd17c48), fbm(x * 0.5, z * 0.5)), 0.85 * smooth(1.1, 0.5, rd + w2 * 0.08));
  // 雪地
  const sn = smooth(-9.4, -11.4, z + w * 0.28 + Math.max(0, 4 - x) * 0.9) * smooth(20.4, 17.6, x + w * 0.3 + Math.max(0, z + 16) * 0.1);
  c = mix(c, mix(hexs(0xf6f9ff), hexs(0xd2e4f8), fbm(x * 0.35, z * 0.35)), sn);
  // 岸邊泥色
  return c;
}

/** 全圖地面貼圖：先算生態色，再畫道路、草紋、沙紋 */
export function groundTexture(size: number) {
  const W = size, H = Math.round((size * HZ) / HX), s = W / (HX * 2);
  const lw = 512, lh = 368, lo = document.createElement('canvas'); lo.width = lw; lo.height = lh;
  const lg = lo.getContext('2d')!, im = lg.createImageData(lw, lh), t = new THREE.Color();
  for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) {
    const c = biome(((i + 0.5) / lw) * 64 - 32, ((j + 0.5) / lh) * 46 - 23); t.setRGB(c[0], c[1], c[2]).convertLinearToSRGB();
    const k = (j * lw + i) * 4; im.data[k] = t.r * 255; im.data[k + 1] = t.g * 255; im.data[k + 2] = t.b * 255; im.data[k + 3] = 255;
  }
  lg.putImageData(im, 0, 0);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(lo, 0, 0, W, H);
  const X = (x: number) => (x + HX) * s, Z = (z: number) => (z + HZ) * s, R = rng(11);
  g.lineCap = g.lineJoin = 'round';
  // 沙紋
  for (let q = 0; q < 420; q++) {
    const x = -32 + R() * 19, z = -23 + R() * 30; if (duneH(x, z) > 0 && R() < 0.3) continue;
    const c = biome(x, z); if (c[0] < 0.44 || c[2] > 0.3 || c[1] < 0.24) continue;
    g.strokeStyle = R() > 0.5 ? 'rgba(150,90,20,.13)' : 'rgba(255,240,190,.2)'; g.lineWidth = s * 0.06; g.beginPath();
    for (let i = 0; i <= 8; i++) { const a = x + i * 0.28, b = z + Math.sin(i * 0.8 + q) * 0.09 + (noise(a * 0.7, z) - 0.5) * 0.5; i ? g.lineTo(X(a), Z(b)) : g.moveTo(X(a), Z(b)); }
    g.stroke();
  }
  // 草紋、碎花
  for (let q = 0; q < 15000; q++) {
    const x = R() * 64 - 32, z = R() * 46 - 23, c = biome(x, z); if (c[1] < c[0] * 0.92 || c[2] > 0.4) continue;
    const l = 0.1 + R() * 0.16; g.strokeStyle = R() > 0.55 ? 'rgba(190,185,110,.16)' : 'rgba(35,50,20,.2)'; g.lineWidth = s * (0.03 + R() * 0.03);
    g.beginPath(); g.moveTo(X(x), Z(z)); g.lineTo(X(x + (R() - 0.5) * 0.12), Z(z - l)); g.stroke();
    if (q % 23 === 0) { g.fillStyle = ['#fff3d8', '#f2c230', '#e0607e', '#a878d8', '#ee7a30'][(q / 23) % 5 | 0]; g.beginPath(); g.arc(X(x), Z(z), s * (0.034 + (q % 5) * 0.008), 0, 7); g.fill(); }
  }
  // 水田
  const paddy = (x: number, z: number, w: number, d: number, a: number) => {
    g.save(); g.translate(X(x), Z(z)); g.rotate(a);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = '#5f5234'; g.fillRect((i * w) * s, (j * d) * s, (w - 0.02) * s, (d - 0.02) * s);
      g.fillStyle = (i + j) % 2 ? '#5c9440' : '#9aad44'; g.fillRect((i * w + 0.09) * s, (j * d + 0.09) * s, (w - 0.18) * s, (d - 0.18) * s);
      g.fillStyle = 'rgba(35,55,25,.4)'; for (let k = 0.25; k < w - 0.2; k += 0.17) g.fillRect((i * w + k) * s, (j * d + 0.16) * s, 0.05 * s, (d - 0.32) * s);
    }
    g.restore();
  };
  paddy(2.4, 10.7, 1.3, 1, 0.04); paddy(-7.2, 12.6, 1.25, 1.1, 0.12);
  // 院落夯土地
  const yard = (x: number, z: number, r: number, c = 'rgba(150,130,98,.75)') => { const q = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * s); q.addColorStop(0, c); q.addColorStop(0.65, c); q.addColorStop(1, 'rgba(150,130,98,0)'); g.fillStyle = q; g.fillRect(X(x - r), Z(z - r), 2 * r * s, 2 * r * s); };
  yard(5.8, -8.6, 2.6); yard(-9.6, 3.2, 2.5); yard(-1.2, 6.4, 3); yard(19.2, -0.6, 2.8, 'rgba(140,134,120,.8)'); yard(29.4, 0, 4, 'rgba(140,134,120,.85)'); yard(6, 14.2, 3, 'rgba(142,132,110,.75)'); yard(3.2, 20, 3.6); yard(17.4, 12, 4.6, 'rgba(140,134,120,.95)'); yard(13.8, 19.6, 4, 'rgba(140,134,120,.8)');
  // 道路
  const line = (f: (p: THREE.Vector3) => boolean, w: number, st: string, jit = 0) => {
    g.strokeStyle = st; g.lineWidth = w * s;
    for (const r of roads) {
      if (r.kind === 'sea') { continue; }
      g.beginPath(); let on = false;
      r.pts.forEach((p, i) => { const ok = f(p); const x = X(p.x + Math.sin(i * 1.7) * jit), z = Z(p.z + Math.cos(i * 1.3) * jit); if (ok) on ? g.lineTo(x, z) : g.moveTo(x, z); on = ok; });
      g.stroke();
    }
  };
  const all = () => true;
  line(all, 2.3, 'rgba(60,45,15,.10)'); line(all, 1.95, 'rgba(60,45,15,.16)'); line(all, 1.62, '#80673a'); line(all, 1.46, '#b3945a'); line(all, 1.2, '#cbac74', 0.03); line(all, 0.5, 'rgba(196,180,144,.3)', 0.06);
  for (const r of roads) if (r.kind !== 'sea') for (const p of r.pts) for (let i = 0; i < 5; i++) {
    const a = R() * 7, q = R() * 0.68; g.fillStyle = R() > 0.5 ? 'rgba(74,60,38,.4)' : 'rgba(205,195,170,.4)';
    g.beginPath(); g.ellipse(X(p.x + Math.cos(a) * q), Z(p.z + Math.sin(a) * q), s * (0.03 + R() * 0.05), s * (0.025 + R() * 0.03), a, 0, 7); g.fill();
  }
  // 岸線淺邊
  for (const l of LANDS) { g.beginPath(); l.forEach((p, i) => (i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1])))); g.closePath(); g.strokeStyle = 'rgba(150,130,96,.42)'; g.lineWidth = s * 0.9; g.stroke(); g.strokeStyle = 'rgba(168,148,110,.65)'; g.lineWidth = s * 0.4; g.stroke(); }
  // 桃花島落英
  for (let q = 0; q < 700; q++) { const a = R() * 7, r = Math.sqrt(R()) * 4.6; g.fillStyle = ['#f0a8bc', '#e27d9c', '#fbdce4'][q % 3]; g.beginPath(); g.ellipse(X(25.7 + Math.cos(a) * r), Z(17.9 + Math.sin(a) * r * 0.8), s * 0.04, s * 0.026, a, 0, 7); g.fill(); }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
}

function planar(g: THREE.BufferGeometry) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + HX) / (2 * HX); uv[i * 2 + 1] = 1 - (p.getZ(i) + HZ) / (2 * HZ); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

export function buildLand(tex: THREE.Texture, lite: boolean) {
  const grp = new THREE.Group();
  const top = groundMaterial(tex, lite);
  const side = bankMaterial(0x85745a), pink = bankMaterial(0x8d7d70);
  LANDS.forEach((l, i) => {
    const sh = new THREE.Shape(l.map(p => new THREE.Vector2(p[0], -p[1])));
    if (!i) sh.holes.push(new THREE.Path(CANYON.map(p => new THREE.Vector2(p[0], -p[1]))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.14, bevelOffset: -0.14, bevelSegments: 2, curveSegments: 4 });
    g.rotateX(-Math.PI / 2).translate(0, -1.34, 0); planar(g);
    const m = new THREE.Mesh(g, [top, i === 4 ? pink : side]); m.receiveShadow = m.castShadow = true; grp.add(m);
  });
  // 沙丘
  const dg = new THREE.PlaneGeometry(19, 13.4, 150, 104).rotateX(-Math.PI / 2).translate(-22.7, 0, -0.7), dp = dg.attributes.position;
  for (let i = 0; i < dp.count; i++) { if (dp.getX(i) < -HX) dp.setX(i, -HX); dp.setY(i, duneH(Math.max(-31.99, dp.getX(i)), dp.getZ(i))); }
  dg.computeVertexNormals(); const dm = new THREE.Mesh(planar(dg), top); dm.castShadow = dm.receiveShadow = true; grp.add(dm);
  // 峽谷底
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(9, 12).rotateX(-Math.PI / 2).translate(-12.4, -1.18, -11.3), new THREE.MeshStandardMaterial({ color: 0x54281a, roughness: 1 })); fl.receiveShadow = true; grp.add(fl);
  return grp;
}

/** 水面：岸邊變淺、浪花和細波都在著色器內計算 */
export function buildWater() {
  const W = 512, H = 368, d = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) d[j * W + i] = isLand(((i + 0.5) / W) * 64 - 32, ((j + 0.5) / H) * 46 - 23) ? 0 : 1e3;
  const rel = (i: number, a: number, b: number, w: number) => { if (a >= 0 && a < W && b >= 0 && b < H) d[i] = Math.min(d[i], d[b * W + a] + w); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; rel(k, i - 1, j, 1); rel(k, i, j - 1, 1); rel(k, i - 1, j - 1, 1.414); rel(k, i + 1, j - 1, 1.414); }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; rel(k, i + 1, j, 1); rel(k, i, j + 1, 1); rel(k, i + 1, j + 1, 1.414); rel(k, i - 1, j + 1, 1.414); }
  const u8 = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { const v = clamp(d[i] / 8 / 4) * 255; u8[i * 4] = v; u8[i * 4 + 3] = 255; }
  const mask = new THREE.DataTexture(u8, W, H); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
  const u = { uT: { value: 0 }, uA: air.uA, uM: { value: mask } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.085, metalness: 0, envMapIntensity: 1.35 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vP;uniform float uT;uniform float uA;uniform sampler2D uM;
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      float wv(vec2 p){return n2(p*1.1+vec2(uT*.35,uT*.2))*.6+n2(p*2.3-vec2(uT*.4,-uT*.25))*.4;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if(vP.x<6.)discard;
      float dd=texture2D(uM,(vP+vec2(32.,23.))/vec2(64.,46.)).r*4.;
      float nn=n2(vP*1.6+uT*.25);
      vec3 cw=mix(vec3(.09,.31,.25),vec3(.012,.155,.18),smoothstep(.1,2.4,dd));
      cw=mix(cw,vec3(.006,.085,.135),smoothstep(2.,4.,dd)*.6);
      float w1=smoothstep(.055,.0,abs(dd-(.32+.16*sin(uT*.9+vP.x*.6+vP.y*.4))-(nn-.5)*.16));
      float w2=smoothstep(.16,.03,dd+(nn-.5)*.12);
      float gl=smoothstep(.80,.9,wv(vP*1.7))*.05*smoothstep(.6,1.6,dd);
      diffuseColor.rgb=mix(cw,vec3(.62,.68,.66),clamp(w1*.05+w2*.3+gl,0.,1.));
      { // 手繪水：分層水色、清楚的浪邊和水紋線
        float st=dd*1.35+(nn-.5)*.5;vec3 an=mix(vec3(.17,.56,.50),vec3(.045,.33,.40),smoothstep(.5,.62,st));an=mix(an,vec3(.018,.20,.32),smoothstep(1.9,2.1,st));an=mix(an,vec3(.012,.145,.27),smoothstep(3.6,3.9,st));
        float f1=smoothstep(.13,.09,dd+(nn-.5)*.12),f2=smoothstep(.05,.025,abs(dd-(.42+.10*sin(uT*.8+vP.x*.5+vP.y*.4))-(nn-.5)*.22));
        vec2 q=vP*vec2(.8,1.5);float r1=abs(n2(q+vec2(uT*.12,n2(q*1.7-uT*.1)*1.1))-.5),aa=fwidth(vP.x)*.35;float rp=smoothstep(.022+aa,.006,r1)*smoothstep(.45,.75,n2(vP*.45+uT*.05))*smoothstep(.5,.9,dd);
        an=mix(an,vec3(.80,.93,.92),clamp(f1*.85+f2*.6+rp*.32,0.,1.));diffuseColor.rgb=mix(diffuseColor.rgb,an,uA);
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {float e=.12,a=wv(vP);vec3 q=vec3(a-wv(vP+vec2(e,0.)),0.,a-wv(vP+vec2(0.,e)));normal=normalize(normal+(viewMatrix*vec4(q*.62*(1.-uA*.7),0.)).xyz);}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {vec3 V=normalize(vViewPosition),L=normalize((viewMatrix*vec4(-38.,36.,18.,0.)).xyz),Hv=normalize(V+L);vec2 g=vP*7.;vec3 mN=normalize(vec3(n2(g+uT*.9)-.5,2.1,n2(g.yx*1.1-uT*.8+4.)-.5));float s=pow(max(dot((viewMatrix*vec4(mN,0.)).xyz,Hv),0.),420.);reflectedLight.directSpecular+=vec3(1.,.93,.78)*s*5.*(1.-uA*.5)*smoothstep(.15,.6,dd);}`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2).rotateX(-Math.PI / 2), m);
  mesh.position.y = -0.44; mesh.receiveShadow = true;
  return { mesh, tick: (t: number) => { u.uT.value = air.uT.value = t; } };
}

/** 木框：沿八角形掃出帶倒角的截面，木紋順着邊長 */
export function buildFrame() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const g = cv.getContext('2d')!, R = rng(5);
  g.fillStyle = '#4e3524'; g.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 260; i++) {
    const y = R() * 256, a = R() * 7, w = 0.6 + R() * 3; g.strokeStyle = R() > 0.5 ? `rgba(60,30,14,${0.1 + R() * 0.25})` : `rgba(140,100,68,${0.08 + R() * 0.2})`; g.lineWidth = w; g.beginPath();
    for (let x = 0; x <= 1024; x += 32) { const q = y + Math.sin((x / 1024) * 6.283 + a) * 5 + Math.sin((x / 1024) * 12.566 + a * 2) * 2.4; x ? g.lineTo(x, q) : g.moveTo(x, q); } g.stroke();
  }
  const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  const oct = (o: number): [number, number][] => { const x = HX + o, z = HZ + o, c = CH + o * 0.586; return [[-x + c, -z], [x - c, -z], [x, -z + c], [x, z - c], [x - c, z], [-x + c, z], [-x, z - c], [-x, -z + c]]; };
  // [向外偏移, 高度]
  const prof: [number, number][] = [[0, -1.5], [0, 0.42], [0.16, 0.56], [2.2, 0.56], [2.6, 0.2], [2.6, -2.2], [2.3, -2.7], [0, -2.7]];
  const pos: number[] = [], uv: number[] = [];
  let v = 0;
  for (let k = 0; k < prof.length - 1; k++) {
    const [o0, y0] = prof[k], [o1, y1] = prof[k + 1], A = oct(o0), B = oct(o1), dv = Math.hypot(o1 - o0, y1 - y0) / 4;
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, L = Math.hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]) / 13, off = i * 0.37;
      const a: V3 = [A[i][0], y0, A[i][1]], b: V3 = [A[j][0], y0, A[j][1]], c: V3 = [B[j][0], y1, B[j][1]], d: V3 = [B[i][0], y1, B[i][1]];
      pos.push(...a, ...c, ...b, ...a, ...d, ...c); uv.push(off, v + off, off + L, v + dv + off, off + L, v + off, off, v + off, off, v + dv + off, off + L, v + dv + off);
    }
    v += dv;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tx, roughness: 0.5, side: THREE.DoubleSide, shadowSide: THREE.BackSide })); m.castShadow = m.receiveShadow = true;
  return m;
}
void lerp; void mul; void BRIDGES;
