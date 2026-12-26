import * as THREE from 'three';

/** 全部特效共用的時間、強度 */
/** uAmb：環境明暗，實色粒子（煙塵、碎石、花瓣）隨之變暗 */
export const U = { uT: { value: 0 }, uAmb: { value: 1 } };
export const N3 = `
float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1+3.)*.3+vn(p*4.3+7.)*.15;}`;
/** 著色器把顏色寫進 c、不透明度寫進 a、發光程度寫進 g（1 為純加光，不遮背景） */
export const END = `gl_FragColor=vec4(c*a,a*(1.-g));
#include <tonemapping_fragment>
#include <colorspace_fragment>`;
/** 預乘混色：同一次繪製可以同時有發光和實色。有描線時扣走 alpha，墨線才不會透到光效上 */
export const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
const mats = new Set<THREE.Material>();
export const track = <M extends THREE.Material>(m: M) => { mats.add(m); return m; };
export const inkMode = (hq: boolean) => { for (const m of mats) m.blendDstAlpha = hq ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor; };
/** 不參與環境光遮蔽和描線（沿用大地圖的做法） */
export const hide = <O extends THREE.Object3D>(o: O) => { (o as unknown as { isPoints: boolean }).isPoints = true; o.frustumCulled = false; return o; };

export function fxMat(frag: string, uniforms: Record<string, THREE.IUniform>, o: Partial<THREE.ShaderMaterialParameters> = {}, vert = '') {
  const decl = Object.entries(uniforms).map(([k, u]) => { const v = u.value; return `uniform ${typeof v === 'number' ? 'highp float' : v instanceof THREE.Color || v instanceof THREE.Vector3 ? 'highp vec3' : v instanceof THREE.Vector2 ? 'highp vec2' : 'sampler2D'} ${k};`; }).join('');
  return track(new THREE.ShaderMaterial({
    ...BLEND, side: THREE.DoubleSide, uniforms: { ...U, ...uniforms }, ...o,
    vertexShader: `varying vec2 vU;varying vec3 vN,vV,vL;uniform float uT;${decl}${N3}
      void main(){vU=uv;vec3 p=position;vL=p;vN=normalize(normalMatrix*normal);${vert}vec4 mv=modelViewMatrix*vec4(p,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec2 vU;varying vec3 vN,vV,vL;uniform float uT,uAmb;${N3}
      ${decl}
      void main(){vec3 c=vec3(1.);float a=1.,g=1.;${frag}${END}}`,
  }));
}
export const col = (h: number, k = 1) => new THREE.Color(h).multiplyScalar(k);
