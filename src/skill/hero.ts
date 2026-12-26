import * as THREE from 'three';
import { Piece, makePiece } from '../pieces';
import { air } from '../surface';
import { clamp, lerp, smooth } from '../util';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), FS = 1.33, FY = 0.13;
const PIVOT = V(0.25, 0.6, 0), REST = V(0.07, -0.28, 0.04).normalize(), HAND = 0.31;

/** 示範用的楊過：左臂可擺動，頭髮衣襬受風，重劍可拔出 */
export class Hero {
  readonly p: Piece; readonly rim = { value: V() }; readonly aim = REST.clone(); wind = 0; lean = 0; lift = 0; spin = 0; dash = 0; blade = 0; swing = 0; roll = 0;
  private back!: THREE.Object3D; private held: THREE.Group; private geo: THREE.BufferGeometry; private p0: Float32Array; private n0: Float32Array; private arm: number[] = []; private aw: number[] = []; private soft: number[] = []; private sw: number[] = []; private key = ''; readonly home: THREE.Vector3;
  constructor(mat: THREE.Material, home: THREE.Vector3) {
    this.home = home; this.p = makePiece(2, mat); const real = this.p.body.children.filter(o => o.name !== 'xray') as THREE.Mesh[]; this.p.body.children.filter(o => o.name === 'xray').forEach(o => (o.visible = false));
    for (const m of real.slice(1)) m.material = this.lit(m.material as THREE.Material);
    this.back = real[1]; const body = real[2]; this.geo = body.geometry.clone(); body.geometry = this.geo; const P = this.geo.attributes.position as THREE.BufferAttribute; P.setUsage(THREE.DynamicDrawUsage); this.p0 = (P.array as Float32Array).slice(); this.n0 = (this.geo.attributes.normal.array as Float32Array).slice(); body.frustumCulled = false;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), th = y < 0.4 ? 0.277 : lerp(0.255, 0.225, smooth(0.42, 0.55, y)), w = smooth(th - 0.012, th + 0.03, x) * smooth(0.69, 0.57, y) * smooth(-0.15, -0.1, z) * (y > 0.27 ? 1 : 0);
      if (w > 0.01) { this.arm.push(i); this.aw.push(w); continue; }
      const hair = smooth(-0.1, -0.2, z) * smooth(1.12, 0.62, y) * (y > 0.4 ? 1 : 0), hem = smooth(0.46, 0.26, y) * (y > 0.2 ? 1 : 0) * 0.5, s = Math.max(hair, hem); if (s > 0.02) { this.soft.push(i); this.sw.push(s); }
    }
    // 手持重劍：把斜背的劍轉正，劍柄放在原點
    const g = (this.back as THREE.Mesh).geometry.clone().translate(0.535, -1.6, 0.4).rotateZ(Math.PI / 2 + 1.0304).translate(0, -0.15, 0).scale(FS, FS, FS), sw = new THREE.Mesh(g, (this.back as THREE.Mesh).material); sw.castShadow = true; this.held = new THREE.Group(); this.held.add(sw); this.held.visible = false; this.p.body.add(this.held); this.reset();
  }
  /** 加上招式的邊緣光 */
  private lit(src: THREE.Material) {
    const m = src.clone(), old = src.onBeforeCompile, id = src.uuid; m.onBeforeCompile = (s, r) => { old.call(src, s, r); s.uniforms.uRim = this.rim; s.uniforms.uFp = air.uFp; s.uniforms.uFc = air.uFc; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <project_vertex>', '#include <project_vertex>\nvQ=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;uniform vec3 uRim;uniform vec4 uFp[2];uniform vec3 uFc[2];').replace('#include <opaque_fragment>', `{float f=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.2);outgoingLight+=uRim*smoothstep(.12,.5,f);for(int i=0;i<2;i++){vec3 q=uFp[i].xyz-vQ;outgoingLight+=diffuseColor.rgb*uFc[i]*.3*max(0.,1.-length(q)/uFp[i].w)*(.35+.65*max(0.,dot(normal,normalize((viewMatrix*vec4(q,0.)).xyz))));}}\n#include <opaque_fragment>`); };
    m.customProgramCacheKey = () => 'lit' + id; return m;
  }
  reset() { this.aim.copy(REST); this.wind = this.lean = this.lift = this.spin = this.dash = this.blade = this.swing = this.roll = 0; this.rim.value.set(0, 0, 0); this.tick(0); }
  static rest = REST;
  /** 掌心的世界座標 */
  hand(o = V()) { return this.p.body.localToWorld(o.copy(this.handL)); }
  private handL = V();
  chest(o = V()) { return this.p.body.localToWorld(o.set(0, 1.05, 0)); }
  tick(t: number) {
    const r = this.p.root, b = this.p.body; r.position.set(this.home.x + this.dash, this.home.y + this.lift, this.home.z); this.p.turn.rotation.y = Math.PI / 2 + this.spin; b.rotation.x = this.lean; b.rotation.z = this.roll; const br = Math.sin(t * 2.1) * 0.006; b.scale.set(1 - br * 0.5, 1 + br, 1 - br * 0.5);
    this.p.blob.position.set(r.position.x + 0.1, this.home.y + 0.03, r.position.z - 0.06); (this.p.blob.material as THREE.MeshBasicMaterial).opacity = 0.55 * clamp(1 - this.lift * 0.4, 0.15, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(REST, V().copy(this.aim).normalize()), v = V(); this.handL.copy(REST).applyQuaternion(q).multiplyScalar(HAND).add(PIVOT).multiplyScalar(FS); this.handL.y += FY;
    this.back.visible = this.blade < 0.5; this.held.visible = !this.back.visible; if (this.held.visible) { this.held.position.copy(this.handL); this.held.rotation.set(this.swing, 0, 0); }
    // 只有姿勢或風有變化時才改寫頂點
    const w = this.wind, key = [q.x, q.y, q.z, w > 0.01 ? t : 0].map(x => x.toFixed(3)).join(); if (key === this.key) return; this.key = key;
    const P = this.geo.attributes.position.array as Float32Array, N = this.geo.attributes.normal.array as Float32Array, S = this.p0, M = this.n0;
    this.arm.forEach((i, k) => { const j = i * 3, a = this.aw[k]; v.set(S[j], S[j + 1], S[j + 2]).sub(PIVOT).applyQuaternion(q).add(PIVOT); for (let e = 0; e < 3; e++) P[j + e] = lerp(S[j + e], v.getComponent(e), a); v.set(M[j], M[j + 1], M[j + 2]).applyQuaternion(q); for (let e = 0; e < 3; e++) N[j + e] = lerp(M[j + e], v.getComponent(e), a); });
    for (let k = 0; k < this.soft.length; k++) { const j = this.soft[k] * 3, a = this.sw[k] * w, x = S[j], y = S[j + 1], z = S[j + 2], f = Math.sin(t * 11 + y * 9 + x * 5); P[j] = x + a * (0.035 * Math.sin(t * 8 + y * 7) + x * 0.35); P[j + 1] = y + a * (0.13 + 0.05 * f); P[j + 2] = z + a * (z < 0 ? -0.14 - 0.05 * f : 0.05 + 0.03 * f); }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}
