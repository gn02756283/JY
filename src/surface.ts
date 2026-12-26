import * as THREE from 'three';

/** 建材編號：寫進頂點色的 alpha，由著色器畫出對應質感 */
export const MT = { plain: 0, tile: 1, brick: 2, wood: 3, plaster: 4, rock: 5, leaf: 6, snow: 7, strata: 8, lacquer: 9, metal: 10, stone: 11, alpine: 12, grass: 13 } as const;

/** 全場共用：時間（雲影飄動） */
/** uA 是動漫程度：0 寫實，1 全賽璐璐；uK 只在有描線的高畫質為 1，因為直接輸出時 alpha 必須是 1 */
export const air = { uT: { value: 0 }, uA: { value: 0.75 }, uK: { value: 0 },
  /** 招式照亮四周的兩盞光：位置＋半徑、顏色。大地圖上顏色為 0，不起作用 */
  uFp: { value: [new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1)] }, uFc: { value: [new THREE.Vector3(), new THREE.Vector3()] } };
/** 雲影、枝葉透光；LEAF 只用於建材著色器 */
const LIGHT = (leaf: boolean) => `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { // 明暗分三層，暗部偏藍紫
        vec3 full=RECIPROCAL_PI*material.diffuseColor*directionalLights[0].color+1e-5;float k=dot(reflectedLight.directDiffuse,vec3(1.))/dot(full,vec3(1.));
        float kk=smoothstep(.10,.20,k)*.42+smoothstep(.34,.44,k)*.27+smoothstep(.74,.84,k)*.2;
        reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,full*kk,uA);reflectedLight.directSpecular*=1.-uA*.75;reflectedLight.indirectSpecular*=1.-uA*.4;
        reflectedLight.indirectDiffuse*=mix(vec3(1.),mix(vec3(1.12,1.14,1.42),vec3(1.06),smoothstep(0.,.42,kk)),uA);
      }
      #endif
      {float cv=n3(vec3(vWp.x*.085-uT*.035,3.,vWp.z*.085-uT*.012))*.65+n3(vec3(vWp.x*.2-uT*.05,9.,vWp.z*.2))*.35;float cs=smoothstep(mix(.48,.55,uA),mix(.66,.60,uA),cv)*(1.-uA*.35);
      ${leaf ? 'if(mt==6){reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.62,.7,.2)*.36;reflectedLight.indirectDiffuse*=1.15;}' : ''}
      reflectedLight.directDiffuse*=mix(vec3(1.),vec3(.42,.46,.54),cs);reflectedLight.directSpecular*=1.-cs*.7;}
      for(int i=0;i<2;i++){vec3 fl=uFp[i].xyz-vWp;float fk=max(0.,1.-length(fl)/uFp[i].w)*(.4+.6*max(dot(normalize(vWn),normalize(fl)),0.));fk=mix(fk,floor(fk*5.+.5)/5.,.6);reflectedLight.directDiffuse+=diffuseColor.rgb*uFc[i]*fk;}`;
const NOISE = `uniform float uT;uniform float uA;uniform float uK;uniform vec4 uFp[2];uniform vec3 uFc[2];
float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float s=n3(p)*.55+n3(p*2.13+3.1)*.3;
#ifndef LITE
s+=n3(p*4.4+7.7)*.15;
#else
s+=.075;
#endif
return s;}
// 色塊化：把連續雜紋收成幾層，像手繪的筆觸
float pt(float v){float s=v*5.,f=fract(s);return mix(v,(floor(s)+smoothstep(.35,.65,f))/5.,uA);}
vec3 bumpN(vec3 vp,vec3 N,float h,float k){vec3 dx=dFdx(vp),dy=dFdy(vp),r1=cross(dy,N),r2=cross(N,dx);float d=dot(dx,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*N-k*g);}`;
const VS = (s: string) => s.replace('#include <common>', '#include <common>\nvarying vec3 vWp;varying vec3 vWn;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;vWn=normalize(mat3(modelMatrix)*objectNormal);');

export function worldMaterial(lite: boolean) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  if (lite) (m as unknown as { defines: Record<string, string> }).defines = { STANDARD: "", LITE: "" };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, air); s.vertexShader = VS(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;varying vec3 vWn;${NOISE}`)
      .replace('#include <color_fragment>', `
      vec3 al=vColor.rgb;int mt=int(vColor.a*16.+.5);vec3 P=vWp,WN=normalize(vWn);float px=length(fwidth(P));float H=0.,Hk=0.,Rg=.86,Mt=0.;
      vec2 tg=abs(WN.y)<.9?normalize(vec2(-WN.z,WN.x)+1e-5):vec2(1.,0.);float U=dot(P.xz,tg);float rl=1.-uA*.8;float big=pt(fb(P*1.7)),mid=mix(.5,fb(P*7.),rl);
      if(mt==1){ // 瓦：一片片錯落、青苔
        float c=P.y*17.;float row=floor(c),f=fract(c);float t=hh(vec3(row,floor(U*9.+row*.5),3.));float d=1.-smoothstep(.03,.07,px);
        al*=.74+.36*t*d+.2*(1.-d);al*=1.-.4*smoothstep(.62,1.,f)*d;al=mix(al,vec3(.105,.125,.06),smoothstep(.58,.8,big)*.42*rl);al*=.72+.5*mid;H=smoothstep(0.,.25,f)*(1.-smoothstep(.6,1.,f))*.007+t*.0;Hk=d*.7;Rg=.76;
      }else if(mt==2){ // 磚牆
        float y=P.y*7.4,r=floor(y),x=U*3.3+.5*mod(r,2.);vec2 f=vec2(fract(x),fract(y));float d=1.-smoothstep(.025,.075,px);
        if(abs(WN.y)>.6){x=P.x*2.1;y=P.z*2.1;r=floor(y);x+=.5*mod(r,2.);f=vec2(fract(x),fract(y));}
        float e=min(min(f.x,1.-f.x)*(abs(WN.y)>.6?1.:2.2),min(f.y,1.-f.y));float g=smoothstep(.0,.13,e);float t=hh(vec3(floor(x),r,1.));
        al*=mix(.95,(.76+.42*t)*mix(.6,1.,g),d);al*=.66+.62*mid*(.55+.8*big);al=mix(al,al*vec3(.55,.6,.42),smoothstep(.55,.85,fb(vec3(U*1.5,P.y*.5,3.)))*.55*rl);H=g*.008+mid*.012;Hk=d*.8;Rg=.94;
      }else if(mt==3||mt==9){ // 木紋；9 為朱漆
        float gr=n3(vec3(P.x*38.,P.y*3.2,P.z*38.));float d=(1.-smoothstep(.015,.06,px))*(1.-uA*.55);if(abs(WN.y)>.7)gr=n3(vec3(P.x*7.,1.,P.z*38.));
        float k=mt==3?1.:.45;al*=mix(1.,.62+.72*gr,k*(.35+.65*d));al*=.72+.5*big;if(mt==9)al=mix(al,vec3(.13,.075,.045),smoothstep(.62,.78,fb(P*9.))*.5*rl);H=gr*.012;Hk=d*k;Rg=mt==3?.84:.58;
      }else if(mt==4){ // 白灰牆：雨痕、牆腳潮氣、剝落
        float st=fb(vec3(U*5.,P.y*.7,2.));al*=.84+.2*mid;al=mix(al,al*vec3(.62,.6,.53),smoothstep(.5,.85,st)*.7*rl);al=mix(al,vec3(.2,.19,.14),smoothstep(.5,.08,P.y+.25*mid)*.42*rl);
        float pl=smoothstep(.70,.73,fb(P*3.1+9.))*step(uA,.5);al=mix(al,vec3(.24,.15,.1)*(.8+.5*mid),pl*.75);H=mid*.014-pl*.02;Hk=1.-smoothstep(.02,.08,px);Rg=.95;
      }else if(mt==5||mt==8||mt==12){ // 岩石；8 為紅砂岩層理
        float w=fb(P*1.1)*1.6;float ly=n3(vec3(P.x*.5+w,P.y*(mt==8?6.5:3.2)+w*1.5,P.z*.5));float cr=smoothstep(.72,1.,1.-abs(n3(vec3(P.x*3.4+w,P.y*.9,P.z*3.4))*2.-1.))*smoothstep(.4,.62,n3(P*1.9+5.));float gr=mix(.5,n3(P*17.),rl);ly=pt(ly);
        al*=mt==8?mix(.62,1.22,ly):mix(.76,1.14,ly);al*=.62+.75*mid;al*=(1.-.3*cr)*(.82+.36*gr);if(mt==5)al=mix(al,vec3(.13,.155,.06)*(.6+.8*mid),smoothstep(.45,.85,WN.y+big*.45-.15)*.62);
        H=ly*.05+mid*.07-cr*.03+gr*.016;Hk=1.-smoothstep(.05,.2,px);Rg=.96;
        if(mt==12){float sn=smoothstep(.40,.56,WN.y+(mid-.5)*.42+(big-.5)*.3+clamp(P.y*.035-.06,-.1,.2));al=mix(al,vec3(.80,.85,.92)*(.92+.12*mid),sn);Rg=mix(.96,.6,sn);H=mix(H,mid*.03,sn);}
      }else if(mt==6){al*=.84+.6*mid;al*=mix(vec3(1.),mix(vec3(.62,.80,.86),vec3(1.22,1.16,.92),smoothstep(-.25,.65,WN.y)),uA);Rg=.75;
      }else if(mt==13){float bl=n3(vec3(P.x*46.,0.,P.z*17.)),pc=pt(fb(P*1.6));al*=(.62+.62*mix(.5,fb(P*5.),rl))*mix(1.,.6+.78*bl,(1.-smoothstep(.03,.12,px))*rl);al*=mix(1.,.78+.44*pc,uA);al=mix(al,al*vec3(1.22,1.04,.7),smoothstep(.45,.75,pc)*.6);H=bl*.022;Hk=1.-smoothstep(.03,.12,px);Rg=.95;
      }else if(mt==7){float gl=n3(P*60.);al*=.9+.12*mid;H=mid*.05;Hk=1.-smoothstep(.05,.2,px);Rg=.62+.2*gl;
      }else if(mt==10){Mt=.85;Rg=.38+.25*mid;al*=.8+.4*mid;
      }else if(mt==11){al*=.66+.62*mid;al=mix(al,al*vec3(.6,.66,.48),smoothstep(.55,.8,big)*.6*rl);H=mid*.03+n3(P*30.)*.008;Hk=1.-smoothstep(.03,.1,px);Rg=.92;
      }else{al*=.78+.4*mid;H=mid*.01;Hk=1.-smoothstep(.03,.1,px);}
      if(mt!=1&&mt!=2)Hk*=1.-uA*.7;diffuseColor.rgb*=al;`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif(mt==6)gl_FragColor.a=1.-uK;') // 枝葉不描線：用 alpha 告訴收尾著色器
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=Rg;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=Mt;')
      .replace('#include <normal_fragment_maps>', `#ifndef LITE
      if(Hk>.01)normal=bumpN(-vViewPosition,normal,H,Hk);
      #endif
      if(mt==6)normal=normalize(normal+vec3(0.,.12,.1));`)
      .replace('#include <lights_fragment_end>', LIGHT(true));
  };
  return m;
}
/** 地面：貼圖之上加細泥、草葉、碎石 */
export function groundMaterial(map: THREE.Texture, lite: boolean) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.95 }); if (lite) (m as unknown as { defines: Record<string, string> }).defines = { STANDARD: "", LITE: "" };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, air); s.vertexShader = VS(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;varying vec3 vWn;${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 c0=diffuseColor.rgb;float px=length(fwidth(vWp));float gn=smoothstep(.0,.045,c0.g-c0.r*.82);float wht=smoothstep(.42,.6,c0.b);
      float a=fb(vWp*5.),b=n3(vec3(vWp.x*26.,0.,vWp.z*26.)),bl=n3(vec3(vWp.x*46.,0.,vWp.z*17.)),d=(1.-smoothstep(.03,.12,px))*(1.-uA*.6);a=mix(a,pt(fb(vWp*1.3)),uA);
      diffuseColor.rgb*=mix(.74+.5*a,1.,wht*.7);diffuseColor.rgb*=mix(1.,mix(.86+.28*b,.6+.78*bl,gn),d*(1.-wht*.8));float Hg=(mix(b*.35,bl,gn)*.022+a*.05)*mix(1.,.5,wht);`)
      .replace('#include <normal_fragment_maps>', '#ifndef LITE\nnormal=bumpN(-vViewPosition,normal,Hg,d*.9);\n#endif').replace('#include <lights_fragment_end>', LIGHT(false));
  };
  return m;
}
/** 岸壁：濕潤的泥石層 */
export function bankMaterial(color: number) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, air); s.vertexShader = VS(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;varying vec3 vWn;${NOISE}`)
      .replace('#include <color_fragment>', 'float q=pt(fb(vWp*mix(4.,2.4,uA))),l=n3(vec3(vWp.x*1.2,vWp.y*9.+q*2.,vWp.z*1.2));diffuseColor.rgb*=(.5+.8*q)*(.7+.5*l)*mix(.42,1.,smoothstep(-.42,-.12,vWp.y+(q-.5)*.2));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.14,.055),smoothstep(-.2,-.02,vWp.y+(q-.5)*.3)*.7);float Hg=q*.12+l*.03;')
      .replace('#include <normal_fragment_maps>', '#ifndef LITE\nnormal=bumpN(-vViewPosition,normal,Hg,.9);\n#endif').replace('#include <lights_fragment_end>', LIGHT(false));
  };
  return m;
}
