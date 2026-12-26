import * as THREE from 'three';
import { rng } from './util';

const hide = (m: THREE.Object3D) => { (m as unknown as { isPoints: boolean }).isPoints = true; }; // 不參與環境光遮蔽

function puff() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, R = rng(3);
  for (let i = 0; i < 26; i++) { const a = R() * 7, q = R() * 26, x = 64 + Math.cos(a) * q * 1.2, y = 64 + Math.sin(a) * q * 0.7, r = 14 + R() * 20, d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, 'rgba(255,255,255,.17)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); }
  return new THREE.CanvasTexture(c);
}
/** 雲霧蓋過的地方同時扣走 alpha，描線才不會透到雲上 */
const VEIL = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
/** 手繪積雲：圓頂分明、底部平、暗面淡藍 */
export function cumulus(seed: number) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!, R = rng(seed), b: number[][] = [];
  for (let i = 0; i < 9; i++) b.push([70 + i * 46, 180 - R() * 8, 26 + R() * 10]);
  for (let q = 0; q < 3; q++) { const cx = 150 + q * 105 + R() * 26, top = [62, 92, 56][(q + seed) % 3]; for (let i = 0; i < 9; i++) { const u = i / 8, a = R() * 6.28, w = 46 * (1 - u * 0.55); b.push([cx + Math.cos(a) * w * 0.7, 176 - u * top, 26 + (1 - u) * 16 + R() * 6]); } }
  const lay = (dx: number, dy: number, k: number, col: string) => { g.fillStyle = col; for (const [x, y, r] of b) { g.beginPath(); g.arc(x + dx, y + dy, r * k, 0, 7); g.fill(); } };
  lay(0, 0, 1, '#bcd4ee'); g.globalCompositeOperation = 'source-atop'; lay(-4, -8, 0.93, '#dbe9f8'); lay(-8, -15, 0.8, '#ffffff'); g.globalCompositeOperation = 'destination-out';
  const d = g.createLinearGradient(0, 178, 0, 214); d.addColorStop(0, 'rgba(0,0,0,0)'); d.addColorStop(1, '#000'); g.fillStyle = d; g.fillRect(0, 178, 512, 78);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** 雲霧、落櫻、飄雪、飛鶴、旗幟 */
export function buildFx() {
  const grp = new THREE.Group(), R = rng(21), tex = puff();
  const mists: { m: THREE.Mesh; x: number; s: number; p: number }[] = [];
  const mg = new THREE.PlaneGeometry(1, 1);
  const add = (x: number, y: number, z: number, s: number, o: number) => { const m = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: o, ...VEIL })); m.position.set(x, y, z); m.scale.set(s, s * 0.5, 1); hide(m); m.renderOrder = 8; grp.add(m); mists.push({ m, x, s, p: R() * 7 }); };
  for (const [x, y, z, s] of [[-28.5, 1, 11.5, 6], [-29, 0.9, 15.6, 6.4], [-27.5, 0.8, 19.6, 6], [-23, 0.8, 19.4, 4.4], [-26.2, 1.4, 6.4, 5], [-22.4, 0.9, 10.6, 4], [-10.4, 0.8, 13.6, 3.4], [-17, 0.7, 20.8, 4.6], [-29, 3.2, 10.4, 5.4], [-27, 1.6, 9.4, 5], [-21.6, 0.7, 14.4, 3.4], [-19.4, 0.6, 19.6, 4.4], [-15, 0.6, 13.6, 2.8]]) add(x, y, z, s, 0.42);
  for (const [x, y, z, s] of [[-2, 5.4, -16.6, 5], [3.8, 4.6, -17.2, 4.6], [10.6, 4.2, -16.6, 4.6], [-5, 3.2, -17, 3.6]]) add(x, y, z, s, 0.5);
  // 高空雲
  const heap = [cumulus(4), cumulus(11)];
  const clouds: { m: THREE.Mesh; v: number }[] = [];
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ map: heap[i % 2], transparent: true, depthWrite: false, opacity: 0.94, ...VEIL })); m.position.set(R() * 70 - 35, 11 + R() * 2.5, -36 + R() * 9); { const w = 8 + R() * 5; m.scale.set(w, w * (0.5 + R() * 0.08), 1); }; hide(m); m.renderOrder = 9; grp.add(m); clouds.push({ m, v: 0.25 + R() * 0.25 }); }
  const dot = document.createElement('canvas'); dot.width = dot.height = 32; { const g = dot.getContext('2d')!, d = g.createRadialGradient(16, 16, 2, 16, 16, 15); d.addColorStop(0, '#fff'); d.addColorStop(0.6, '#fff'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 32, 32); }
  const dt = new THREE.CanvasTexture(dot);
  const field = (n: number, b: number[], size: number, color: number) => { const p = new Float32Array(n * 3), s = Array.from({ length: n }, () => [R(), R() * 7]); for (let i = 0; i < n; i++) { p[i * 3] = b[0] + R() * b[3]; p[i * 3 + 1] = b[1] + R() * b[4]; p[i * 3 + 2] = b[2] + R() * b[5]; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: dt, color, size, transparent: true, depthWrite: false, opacity: 0.95 })); m.frustumCulled = false; grp.add(m); return { p, s, b, g }; };
  const snow = field(260, [-6, 0, -23, 26, 10, 12], 0.12, 0xffffff), petal = field(110, [20.5, -0.4, 13.5, 10, 3.6, 9], 0.15, 0xdcaab8);
  // 飛鶴
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, 0, 0, -0.1, 0.56, 0, -0.16, 0, 0, 0.16, 0, 0, -0.1, -0.56, 0, -0.16, 0.05, 0, 0.1, -0.05, 0, 0.1, 0, 0.02, 0.62, 0.04, 0, -0.1, -0.04, 0, -0.1, 0, 0, -0.5], 3)); bg.computeVertexNormals();
  const birds = Array.from({ length: 6 }, (_, i) => { const g = bg.clone(), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 })); m.castShadow = false; grp.add(m); return { m, g, i }; });
  // 旗幟
  const flags: { g: THREE.PlaneGeometry; b: Float32Array; p: number }[] = [];
  const flag = (x: number, y: number, z: number, c: number, s = 1) => { const g = new THREE.PlaneGeometry(0.72 * s, 0.4 * s, 8, 2).translate(0.36 * s, 0, 0), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 })); m.position.set(x, y, z); m.castShadow = true; grp.add(m); const q = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.1 * s, 6), new THREE.MeshStandardMaterial({ color: 0x5b331b })); q.position.set(x, y - 0.24 * s, z); grp.add(q); flags.push({ g, b: (g.attributes.position.array as Float32Array).slice(), p: R() * 7 }); };
  flag(-1.1, 4.3, -1.5, 0x6b2119); flag(-3.2, 4.3, 0.6, 0x6b2119); flag(-27.9, 8.1, -17.2, 0x47706b); flag(-24.9, 6.6, -14.7, 0x6b2119, 0.8); flag(24, 6.2, -15.6, 0xa04c24, 0.9); flag(27.9, 6.2, -15.6, 0xa04c24, 0.9);
  return {
    /** 有描線時雲霧要扣走 alpha；直接輸出時不可以 */
    ink(on: boolean) { for (const o of [...mists, ...clouds]) (o.m.material as THREE.Material).blendDstAlpha = on ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor; },
    grp,
    tick(t: number, dt2: number, cam: THREE.Camera) {
      for (const o of mists) { o.m.quaternion.copy(cam.quaternion); o.m.position.x = o.x + Math.sin(t * 0.16 + o.p) * 0.7; const k = 1 + Math.sin(t * 0.3 + o.p) * 0.06; o.m.scale.set(o.s * k, o.s * 0.5 * k, 1); }
      for (const c of clouds) { c.m.quaternion.copy(cam.quaternion); c.m.position.x += c.v * dt2; if (c.m.position.x > 40) c.m.position.x = -40; }
      for (const f of [snow, petal]) { const n = f.s.length, k = f === snow ? 0.55 : 0.32; for (let i = 0; i < n; i++) { f.p[i * 3 + 1] -= dt2 * (k + f.s[i][0] * 0.4); f.p[i * 3] += Math.sin(t + f.s[i][1]) * dt2 * 0.35; if (f.p[i * 3 + 1] < f.b[1]) { f.p[i * 3 + 1] = f.b[1] + f.b[4]; f.p[i * 3] = f.b[0] + Math.random() * f.b[3]; } } f.g.attributes.position.needsUpdate = true; }
      for (const b of birds) { const a = t * 0.13 + b.i * 0.09, r = 15 + (b.i % 3) * 0.9; b.m.position.set(Math.cos(a) * r * 1.4, 10.4 + Math.sin(t * 0.5 + b.i) * 0.3 + (b.i % 2) * 0.5, Math.sin(a) * r); b.m.rotation.y = Math.atan2(-Math.sin(a) * 1.4, Math.cos(a)); b.m.scale.setScalar(0.85); b.m.visible = b.m.position.distanceTo(cam.position) > 34; const w = Math.sin(t * 5 + b.i) * 0.24, p = b.g.attributes.position; p.setY(2, w); p.setY(5, w); p.needsUpdate = true; }
      for (const f of flags) { const p = f.g.attributes.position; for (let i = 0; i < p.count; i++) { const x = f.b[i * 3]; p.setZ(i, Math.sin(x * 5 - t * 5 + f.p) * 0.13 * x); } p.needsUpdate = true; }
    },
  };
}

/** 收尾：移軸景深、暗角，像用鏡頭近拍實景模型 */
export const FinishShader = {
  uniforms: { tDiffuse: { value: null }, tN: { value: null as THREE.Texture | null }, tZ: { value: null as THREE.Texture | null }, uA: { value: 0 }, zNear: { value: 1 }, zFar: { value: 420 }, res: { value: new THREE.Vector2(1, 1) }, amt: { value: 1 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform vec2 res;uniform float amt;uniform sampler2D tN;uniform sampler2D tZ;uniform float uA;uniform float zNear;uniform float zFar;
  // 描線：深度在透視平面上是線性的，二階差只在輪廓處有值；法線補上摺角
  float ink(vec2 o,float z){vec3 n=texture2D(tN,u).xyz;float d=texture2D(tZ,u).r;
    float e=max(abs(texture2D(tZ,u+vec2(o.x,0.)).r+texture2D(tZ,u-vec2(o.x,0.)).r-2.*d),abs(texture2D(tZ,u+vec2(0.,o.y)).r+texture2D(tZ,u-vec2(0.,o.y)).r-2.*d))*z*(zFar-zNear)/(zFar*zNear);
    float m=max(length(texture2D(tN,u+vec2(o.x,0.)).xyz-n),length(texture2D(tN,u+vec2(0.,o.y)).xyz-n));
    return max(smoothstep(.006,.022,e),smoothstep(.34,.75,m)*.55);}
  void main(){float d=abs(u.y-.47);float b=smoothstep(.26,.56,d)*amt*res.y*mix(.0034,.0024,uA);vec4 c=texture2D(tDiffuse,u);float solid=smoothstep(.6,.95,c.a);
  if(b>.4){float w=1.;for(int i=0;i<20;i++){float f=float(i)+.5;float r=sqrt(f/20.)*b;float a=f*2.39996;c+=min(texture2D(tDiffuse,u+vec2(cos(a),sin(a))*r/res),vec4(4.));w+=1.;}c/=w;}
  if(uA>0.&&solid>0.){float zd=texture2D(tZ,u).r;if(zd<1.){float z=zNear*zFar/(zFar-zd*(zFar-zNear));vec2 o=max(1.,res.y/1100.)/res;float k=ink(o,z)*solid*uA*mix(1.15,.6,smoothstep(24.,75.,z))*(1.-smoothstep(.4,4.,b)*.7);c.rgb*=mix(vec3(1.),vec3(.20,.17,.24),k);}}
  float l=dot(c.rgb,vec3(.2126,.7152,.0722));float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));float st=(mx-mn)/(mx+1e-4);c.rgb=max(mix(vec3(l),c.rgb,1.06+.2*(1.-st)),0.);c.rgb*=mix(vec3(.97,1.,1.05),vec3(1.02,1.,.97),smoothstep(.02,.5,l));c.rgb=pow(c.rgb,vec3(.98))*1.02;vec2 q=u-.5;c.rgb*=1.-dot(q,q)*.17;gl_FragColor=vec4(c.rgb,1.);}`,
};
