import * as THREE from 'three';
import { BLEND, END, N3, U, hide, track } from './glsl';

/** 粒子款式 */
export const K = { glow: 0, spark: 1, petal: 2, smoke: 3, star: 4, rock: 5, ring: 6, ink: 7 } as const;
type V = THREE.Vector3;
export interface Emit {
  n: number; kind: number; at: V | ((i: number) => V); vel?: V | ((i: number, p: V) => V);
  life?: [number, number]; size?: [number, number]; end?: number; c0: THREE.Color; c1?: THREE.Color;
  glow?: number; drag?: number; grav?: number; spin?: number; stretch?: number;
  /** 中心：swirl 為每秒繞行弧度，pull 為收束到中心的程度 */
  mid?: V; swirl?: number; pull?: number; delay?: number; over?: number;
}
const S = 28, rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** 運動全部在顯示卡計算：CPU 只在發射時寫一次資料，所以數千粒也不影響幀數 */
export class Particles {
  readonly mesh: THREE.Mesh; private buf: THREE.InstancedInterleavedBuffer; private a: Float32Array; private i = 0; private lo = Infinity; private hi = -1;
  constructor(private cap: number, private amount: () => number) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = cap;
    this.a = new Float32Array(cap * S).fill(0); for (let i = 0; i < cap; i++) this.a[i * S + 3] = -1e4;
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, S); this.buf.setUsage(THREE.DynamicDrawUsage);
    'ABCDEFG'.split('').forEach((k, i) => g.setAttribute('a' + k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    const m = track(new THREE.ShaderMaterial({
      ...BLEND, uniforms: U, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aA,aB,aC,aD,aE,aF,aG;uniform float uT;varying vec2 vU;varying vec4 vC;varying vec3 vK;
      vec3 at(float t){float dr=aF.w,m=dr>.001?(1.-exp(-dr*t))/dr:t;vec3 q=aA.xyz+aB.xyz*m+vec3(0.,-.5*aG.x*t*t,0.)-aC.xyz;float k=clamp(t/aB.w,0.,1.);q*=mix(1.,1.-k*k*(3.-2.*k),aG.y);float n=aC.w*t,s=sin(n),c=cos(n);q.xz=mat2(c,s,-s,c)*q.xz;q+=aC.xyz;if(aD.w==5.||aD.w==2.)q.y=max(q.y,.06);return q;}
      void main(){float t=uT-aA.w,k=t/aB.w;if(t<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 p=at(t);vec4 mv=viewMatrix*vec4(p,1.);float s=mix(aD.x,aD.y,k)*min(1.,.35+k*9.);vec2 q=position.xy;
        if(aD.w==3.)mv.z+=s*.7;if(aG.z>0.){vec4 b=viewMatrix*vec4(at(max(0.,t-.03)),1.);vec2 d=mv.xy-b.xy;float l=length(d);d=l>1e-5?d/l:vec2(0.,1.);mv.xy+=d*q.y*(s+l*aG.z)+vec2(d.y,-d.x)*q.x*s*.32;}
        else{float n=aD.z*t+aG.w*6.28,c=cos(n),z=sin(n);if(aD.w==2.)q.x*=.35+.65*abs(cos(t*5.+aG.w*9.));mv.xy+=mat2(c,z,-z,c)*q*s;}
        vU=position.xy;vC=vec4(mix(aE.rgb,aF.rgb,k),aE.w);vK=vec3(k,aD.w,aG.w);gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `varying vec2 vU;varying vec4 vC;varying vec3 vK;uniform float uT,uAmb;${N3}
      void main(){float k=vK.x,r=length(vU),a=0.,g=1.;vec3 c=vC.rgb;int t=int(vK.y+.5);float f=1.-smoothstep(.55,1.,k);
        if(t==0){a=pow(max(0.,1.-r),2.2)*f;}
        else if(t==1){a=smoothstep(1.,.15,abs(vU.x))*smoothstep(1.,.2,abs(vU.y))*f;c=mix(c,vec3(max(c.r,max(c.g,c.b)))*1.15,smoothstep(.55,.0,abs(vU.x))*.75);g=.75;}
        else if(t==2){vec2 q=vU;q.y=q.y*.5+.5;float w=.62*sqrt(max(0.,q.y))*(1.-pow(q.y,6.))*1.1;float nt=smoothstep(.0,.16,abs(q.x))*.13;a=step(abs(q.x),w)*step(q.y,1.-.13+nt)*f;c*=mix(.72,1.15,q.y)*(1.-.18*step(abs(q.x),.05));g=0.;}
        else if(t==3){float sd=vK.z*37.,sh=0.,best=9.;for(int i=0;i<5;i++){float q=float(i),an=q*1.2566+sd,w=.30+.14*sin(sd*3.+q*2.);vec2 o=i==4?vec2(0.):vec2(cos(an),sin(an))*.42;float R=(i==4?.52:w)*(1.-smoothstep(.45,1.,k)*(.75+.25*sin(sd+q)));vec2 e=vU-o;float d=length(e)-R;if(d<best){best=d;}sh=max(sh,step(length(e-vec2(-.16,.20)*R*1.6)-R*.86,0.));}
          a=smoothstep(.015,-.015,best)*.92*(1.-smoothstep(.8,1.,k));c*=mix(.66,1.,sh);g=0.;}
        else if(t==4){vec2 q=abs(vU);float s=max(0.,1.-q.x)*max(0.,1.-q.y);float x=max(.0,.05/(q.x+.03)-.05)*max(0.,1.-q.y)+max(.0,.05/(q.y+.03)-.05)*max(0.,1.-q.x);a=clamp(x*s*1.1+pow(max(0.,1.-r),3.),0.,1.)*f;c=mix(c,vec3(2.2),smoothstep(.45,1.,a));}
        else if(t==5){float n=atan(vU.y,vU.x),m=5.+floor(vK.z*2.99),w=6.2832/m;float e=r*cos(mod(n+vK.z*9.,w)-w*.5);a=step(e,.66+.14*sin(n*2.+vK.z*20.))*step(k,.9+.1*vK.z);c*=vU.y*.8-vU.x*.5>0.?1.12:.62;g=0.;}
        else if(t==6){a=smoothstep(.1,.0,abs(r-.86))*f;}
        else{float n=fbm(vec3(vU*1.5,vK.z*50.+k));float d=r+(n-.5)*.75;a=smoothstep(.8,.25,d+k*.25)*.75*f;g=0.;c*=.6+.8*n;}
        if(t==3||t==5)c*=uAmb;else if(t==2)c*=mix(1.,uAmb,.45);g*=vC.w;if(a<.004)discard;${END}}`,
    }));
    this.mesh = hide(new THREE.Mesh(g, m)); this.mesh.renderOrder = 30;
  }
  emit(o: Emit) {
    const N = Math.round(o.n * (o.n > 3 ? this.amount() : 1)), a = this.a, [l0, l1] = o.life ?? [0.5, 0.9], [s0, s1] = o.size ?? [0.1, 0.2], c1 = o.c1 ?? o.c0, now = U.uT.value + (o.delay ?? 0);
    for (let i = 0; i < N; i++) {
      const j = this.i * S, p = typeof o.at === 'function' ? o.at(i) : o.at, v = !o.vel ? null : typeof o.vel === 'function' ? o.vel(i, p) : o.vel, s = rnd(s0, s1), m = o.mid ?? p, sh = 0.85 + Math.random() * 0.3;
      a[j] = p.x; a[j + 1] = p.y; a[j + 2] = p.z; a[j + 3] = now + (o.over ? Math.random() * o.over : 0); a[j + 4] = v?.x ?? 0; a[j + 5] = v?.y ?? 0; a[j + 6] = v?.z ?? 0; a[j + 7] = rnd(l0, l1);
      a[j + 8] = m.x; a[j + 9] = m.y; a[j + 10] = m.z; a[j + 11] = (o.swirl ?? 0) * sh; a[j + 12] = s; a[j + 13] = s * (o.end ?? 0.4); a[j + 14] = (o.spin ?? 0) * (Math.random() - 0.5) * 2; a[j + 15] = o.kind;
      a[j + 16] = o.c0.r * sh; a[j + 17] = o.c0.g * sh; a[j + 18] = o.c0.b * sh; a[j + 19] = o.glow ?? 1; a[j + 20] = c1.r * sh; a[j + 21] = c1.g * sh; a[j + 22] = c1.b * sh; a[j + 23] = o.drag ?? 0;
      a[j + 24] = o.grav ?? 0; a[j + 25] = o.pull ?? 0; a[j + 26] = o.stretch ?? 0; a[j + 27] = Math.random();
      this.lo = Math.min(this.lo, this.i); this.hi = Math.max(this.hi, this.i); this.i = (this.i + 1) % this.cap;
    }
  }
  /** 每幀最多上載一次，只傳有改動的一段 */
  flush() { if (this.hi < 0) return; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(this.lo * S, (this.hi - this.lo + 1) * S); this.buf.needsUpdate = true; this.lo = Infinity; this.hi = -1; }
  clear() { for (let i = 0; i < this.cap; i++) this.a[i * S + 3] = -1e4; this.lo = 0; this.hi = this.cap - 1; }
}
/** 球面隨機方向，up 為向上偏重 */
export const ball = (r: number, up = 0) => { const v = new THREE.Vector3().randomDirection(); if (up) v.y = Math.abs(v.y) * up + v.y * (1 - up); return v.multiplyScalar(r); };
export { rnd };
