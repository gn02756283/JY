"""頭＋身體 → 遊戲角色。正面用原圖顏色，其他位置用學到的顏色對應修正。"""
# 在 ComfyUI 資料夾內執行：python -s work/forge.py 圖片 out/guo （對應點 BODY、HEAD 只適用於郭靖這張圖）
import sys,os,gzip,struct,time
sys.path[:0]=['work',os.path.abspath('ComfyUI_windows_portable/ComfyUI')];SRC,OUT=sys.argv[1],sys.argv[2];sys.argv=['x']
from glb import *
import torch
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt,map_coordinates,gaussian_filter
from scipy.cluster.vq import kmeans2
from front import sample
from comfy_extras.mesh3d.postprocess.qem_decimate import qem_simplify,QEMConfig
T0=time.time();D='ComfyUI_windows_portable/ComfyUI/output/3d/';im=Image.open(SRC).convert('RGB');K=858.67/im.width  # d 單位：圖寬 858.67
L=lambda s:np.array([[float(v) for v in q.replace('>',',').split(',')] for q in s.split()])
BODY=L('254,350>258,350 261,355>262,368 608,350>612,345 316,235>310,240 541,235>550,240 503,398>503,405 441,305>432,318 438,312>432,338 386,215>388,228 469,215>470,228 244,430>245,440 614,430>612,440 239,473>238,490 306,490>300,508 241,585>237,605 301,590>290,605 619,473>622,490 556,490>560,505 616,585>620,605 559,590>570,605 279,660>275,688 244,630>240,640 296,625>288,655 581,660>583,688 616,630>620,640 561,625>573,655 424,500>420,508 331,490>332,500 529,490>530,500 331,562>325,588 306,535>303,560 536,562>540,588 553,535>557,560 386,520>370,535 376,675>375,700 346,640>335,665 406,675>396,690 473,625>478,640 276,820>275,825 581,820>587,825 391,838>400,872 321,822>310,850 521,820>530,855 291,870>297,885 563,870>562,885 411,860>402,880 451,860>458,885 301,900>307,910 391,895>384,910 469,895>475,910 556,900>553,910 306,1000>313,1010 366,1010>368,1020 551,1000>546,1010 491,1010>492,1020 281,1078>280,1103 363,1078>352,1105 493,1078>505,1105 578,1078>578,1103 336,440>327,440 526,440>530,440')
HEAD=L('265,364>259,380 373,364>381,380 242,364>233,383 289,366>290,385 350,366>356,386 397,364>409,380 227,333>212,345 306,330>305,352 335,330>352,350 410,331>432,345 320,452>322,472 290,440>285,463 350,440>357,463 273,515>272,523 367,513>372,522 320,503>322,520 320,527>322,545 320,592>322,610 320,248>318,245 240,262>228,250 410,262>420,262 145,370>148,375 195,472>188,475 495,370>495,372 445,472>452,475 145,290>155,290 495,290>497,290 220,540>212,560 420,540>432,560 320,40>318,40 242,80>246,85 405,80>398,85 320,118>318,120 210,585>212,580 425,585>435,575 0,640>0,640 640,640>640,640 0,600>0,600 640,600>640,600')
tps=lambda P,s:RBFInterpolator(P[:,:2],P[:,2:]-P[:,:2],smoothing=s,kernel='thin_plate_spline')
tb,th=tps(BODY,30),tps(HEAD,3)
A=np.asarray(im).astype(np.float32);mx,mn=A.max(2),A.min(2);fg=((mx-mn)/(mx+1)>.13)|(A.mean(2)<118)
from scipy.ndimage import binary_opening,binary_erosion,label
fg=binary_opening(fg,iterations=1);lb,n=label(fg);fg=lb==np.argmax(np.bincount(lb.ravel())[1:])+1;core=binary_erosion(fg,iterations=4);dist,ix=distance_transform_edt(~core,return_indices=True);Af=A[ix[0],ix[1]]  # 邊緣向外延伸，避免吸到灰背景
def crop(x0,y0,x1,y1,w):
    q=[int(v/K) for v in (x0,y0,x1,y1)];return Image.fromarray(Af[q[1]:q[3],q[0]:q[2]].astype(np.uint8)).resize((w,round(w*(q[3]-q[1])/(q[2]-q[0]))),Image.LANCZOS)
HB=(630*858.67/1659,75*858.67/1659,1030*858.67/1659,475*858.67/1659);BB=(225,195,635,1115)
def colour(d):  # d 單位取原圖顏色
    return np.stack([map_coordinates(Af[...,c],[d[:,1]/K,d[:,0]/K],order=1,mode='nearest') for c in range(3)],1)
def part(name,todd,warp,ntri,keep,base_rough):
    g,t,m,j=load(D+name+'.glb');P=g['POSITION'];d,scale=todd(P,g);nz=g['NORMAL'][:,2]
    p,nn,c=sample(g,t['base'],3.2e6 if name.find('_h')<0 else 9e5);_,_,orm=sample(g,t['orm'],3.2e6 if name.find('_h')<0 else 9e5)
    dp,_=todd(p,g);img=warp(dp);px=np.stack([img[:,0]/K,img[:,1]/K],1);Dm=map_coordinates(dist,[px[:,1],px[:,0]],order=1,mode='nearest')
    gx=(dp*1.0).astype(int);R=700;lo=dp.min(0);sc=R/(dp.max(0)-lo).max();q=((dp-lo)*sc).astype(int);z=np.full((R+2,R+2),-9.);np.maximum.at(z,(q[:,1],q[:,0]),p[:,2])
    vis=lambda dd,zz:zz>z[np.clip(((dd[:,1]-lo[1])*sc).astype(int),0,R+1),np.clip(((dd[:,0]-lo[0])*sc).astype(int),0,R+1)]-.018*np.ptp(P[:,1])*(1 if name.find('_h')<0 else 1.4)
    v=vis(dp,p[:,2]);tr=v&(nn[:,2]>.55)&(Dm<1);src=c.astype(np.float32);tgt=colour(img)
    s=np.random.default_rng(0).choice(np.where(tr)[0],min(60000,tr.sum()),False);km,lab=kmeans2(src[s],36,minit='++',seed=2);cnt=np.bincount(lab,minlength=36);ok=cnt>60;km=km[ok];mt=np.stack([[np.median(tgt[s][lab==k],0)] for k in np.where(ok)[0]])[:,0]
    def fix(q):
        d2=((q[:,None]-km[None])**2).sum(2);w=np.exp(-d2/(2*14**2)-(-d2/(2*14**2)).max(1,keepdims=True));w/=w.sum(1,keepdims=True);return np.clip(w@mt+.45*(q-w@km),0,255)
    # 焊接、切割、減面
    u,inv=np.unique(np.round(P,6),axis=0,return_inverse=True);I=inv.reshape(-1)[g['I']];du,_=todd(u,g);k=keep(du,u);I=I[k[I].all(1)]
    lb=np.arange(len(u))
    from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
    _,cc=connected_components(coo_matrix((np.ones(len(I)*2),(np.r_[I[:,0],I[:,1]],np.r_[I[:,1],I[:,2]])),(len(u),len(u))));fc=np.bincount(cc[I[:,0]],minlength=cc.max()+1);I=I[fc[cc[I[:,0]]]>max(400,fc.max()*.02) if name.find('_h')<0 else fc[cc[I[:,0]]]>60]
    V,F,_=qem_simplify(torch.tensor(u,dtype=torch.float32).cuda(),torch.tensor(I).cuda(),ntri);V,F=V.cpu().numpy(),F.cpu().numpy()
    tree=cKDTree(p);dd,ii=tree.query(V,k=6);fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros_like(V);[np.add.at(N,F[:,a],fn) for a in range(3)];N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
    nk=nn[ii];al=((nk*N[:,None]).sum(2)>.2).astype(np.float32)+1e-3;wt=al/(dd+1e-4);wt/=wt.sum(1,keepdims=True);nd=(nk*wt[...,None]).sum(1);N=N*.35+nd*.65;N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
    base=fix((src[ii]*wt[...,None]).sum(1));o=(orm[ii].astype(np.float32)*wt[...,None]).sum(1)/255;base*=(.5+.5*np.clip(o[:,:1]*1.25,0,1))
    if name.find('_h')>=0:  # 頭髮：低彩度的部分一律回復烏黑，只留少許明暗
        rw=(src[ii]*wt[...,None]).sum(1);sat=np.ptp(rw,axis=1)/(rw.max(1)+1);h=np.clip((.24-sat)/.1,0,1)[:,None];base=base*(1-h)+h*(np.array([27,24,23])+np.array([24,22,21])*(rw.mean(1,keepdims=True)/170))
    dv,_=todd(V,g);iv=warp(dv);Dv=map_coordinates(dist,[iv[:,1]/K,iv[:,0]/K],order=1,mode='nearest');st=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
    W=st(.12,.42,N[:,2])*vis(dv,V[:,2])*(1-st(3,9,Dv));rough=np.clip(o[:,1]*.5+base_rough,.42,.97);print(name,'點',len(V),'面',len(F),'正面比例',round(W.mean(),2),round(time.time()-T0,1),'s')
    return dict(V=V,F=F,N=N,C=base,W=W,R=rough,iv=iv,dv=dv,z=V[:,2]*scale)
def dbody(P,g):
    Y=g['POSITION'][:,1];s=(2088-98)*858.67/1659/(Y.max()-Y.min());return np.stack([P[:,0]*s+829*858.67/1659,(Y.max()-P[:,1])*s+98*858.67/1659],1),s
def hpx(P,g):
    Q=g['POSITION'];s=(1535-93)/np.ptp(Q[:,1]);x0=(Q[:,0].min()+Q[:,0].max())/2-767.5/s;return np.stack([(P[:,0]-x0)*s,(Q[:,1].max()+93/s-P[:,1])*s],1)/2.4,s/2.4
f=(HB[2]-HB[0])/640;H2D=lambda h:h*f+np.array(HB[:2])
bd=part('guo_b_00001',dbody,lambda d:d+tb(d),42000,lambda d,u:(d[:,1]>217)&~((np.abs(d[:,0]-429)<40)&(d[:,1]<231-np.abs(d[:,0]-429)*.3)&(u[:,2]>.004)),.45)
def dhead(P,g): h,s=hpx(P,g);return h,s
import types
hd=part('guo_h2_00001',dhead,lambda h:H2D(h+th(h)),22000,lambda h,u:(h[:,1]<546)|((np.abs(h[:,0]-322)<120)&(h[:,1]<586))|((np.abs(h[:,0]-322)<106)&(h[:,1]<np.where(u[:,2]>-.02,639,612))),.4)
# 組裝（d 單位 → 公尺，腳底為 0）
SH=-11;M=.000926*1659/858.67;g,_,_,_=load(D+'guo_b_00001.glb');P=g['POSITION'];d,s=dbody(P,g);q=(d[:,1]>70)&(d[:,1]<195)&(np.abs(d[:,0]-429)<48);zb=np.percentile(P[q,2]*s,[2,98]).mean()
hz=hd['z']*f;hq=(hd['dv'][:,1]>200)&(hd['dv'][:,1]<520);zh=np.percentile(hz[hq],[2,98]).mean();print('頭深度對位',zb,zh)
foot=d[:,1].max();meter=lambda dd,z:np.stack([(dd[:,0]-429)*M,(foot-dd[:,1])*M,z*M],1)
bp=meter(bd['dv'],bd['z']);hp=meter(H2D(hd['dv'])+[0,SH],hz-zh+zb)
# 髮簪
ny,nr=14,10;xs=np.linspace(373,487,ny);bz=(hz[(hd['dv'][:,1]<110)].mean()-zh+zb);rr=np.interp(xs,[373,376,381,386,392,440,480,487],[1.6,4.2,2.4,3.6,2.2,2.3,1.5,.3]);a=np.arange(nr)/nr*2*np.pi
pv=np.concatenate([np.stack([np.full(nr,x),69+np.sin(a)*r,bz+4+np.cos(a)*r],1) for x,r in zip(xs,rr)]);pn=np.concatenate([np.stack([a*0,-np.sin(a),np.cos(a)],1)]*ny);pf=[(i*nr+k,(i+1)*nr+k,(i+1)*nr+(k+1)%nr) for i in range(ny-1) for k in range(nr)]+[(i*nr+k,(i+1)*nr+(k+1)%nr,i*nr+(k+1)%nr) for i in range(ny-1) for k in range(nr)];pf=np.array(pf)
hd.update(V=0,F=np.r_[hd['F'],pf+len(hp)],N=np.r_[hd['N'],pn],C=np.r_[hd['C'],np.tile([122,82,52],(len(pv),1))],W=np.r_[hd['W'],np.zeros(len(pv))],R=np.r_[hd['R'],np.full(len(pv),.6)],iv=np.r_[hd['iv'],np.zeros((len(pv),2))+HB[:2]]);hp=np.r_[hp,meter(pv[:,:2],pv[:,2])]
def pack(p,x,B):
    F=x['F'];c=p[F].mean(1);q=((c-c.min(0))/np.ptp(c,axis=0).max()*255).astype(np.int64);mo=sum(((q[:,a]>>b)&1)<<(3*b+a) for a in range(3) for b in range(8));F=F[np.argsort(mo)];_,fi=np.unique(F.ravel(),return_index=True);o=F.ravel()[np.sort(fi)];mp=np.zeros(len(p),int);mp[o]=np.arange(len(o));F=mp[F];n=len(o);assert n<65536
    uv=np.clip((x['iv'][o]-np.array(B[:2]))/(np.array(B[2:])-np.array(B[:2])),0,1);pl=lambda a:a.T.tobytes();pad=lambda b:b+b'\0'*(-len(b)%4);id=F.ravel();dl=np.diff(id,prepend=0).astype(np.int64)&65535
    return struct.pack('<II',n,F.size)+b''.join(pad(b) for b in (pl(np.round(p[o]*16000).astype('<i2')),dl.astype('<u2').tobytes(),pl((uv*65535).astype('<u2')),pl(np.round(x['N'][o]*127).astype(np.int8)),pl(np.clip(x['C'][o],0,255).astype(np.uint8)),(x['W'][o]*255).astype(np.uint8).tobytes(),(x['R'][o]*255).astype(np.uint8).tobytes())),(p[o],F,{k:x[k][o] for k in ('N','C','W')},uv)
b1,q1=pack(bp,bd,BB);b2,q2=pack(hp,hd,HB);z=gzip.compress(b1+b2,9);open(OUT+'.bin','wb').write(z);tx=[crop(*BB,640),crop(*HB,512)];tx[0].save(OUT+'-body.webp',quality=84,method=6);tx[1].save(OUT+'-head.webp',quality=90,method=6)
print('大小 KB',[os.path.getsize(OUT+e)//1024 for e in ('.bin','-body.webp','-head.webp')],'高',hp[:,1].max())
# 預覽：四個方向＋臉部
def pts(q,tex,dens):
    p,F,a,uv=q;x=[p[F[:,i]] for i in range(3)];ar=np.linalg.norm(np.cross(x[1]-x[0],x[2]-x[0]),axis=1)/2;n=np.ceil(ar*dens).astype(int)+1;t=np.repeat(np.arange(len(F)),n);r=np.random.default_rng(1).random((len(t),2));f=r.sum(1)>1;r[f]=1-r[f];w=np.stack([1-r.sum(1),r[:,0],r[:,1]],1);qq=lambda A:(A[F[t]]*(w[...,None] if A.ndim>1 else w)).sum(1)
    T=np.asarray(tex);u=qq(uv);c=T[np.clip((u[:,1]*T.shape[0]).astype(int),0,T.shape[0]-1),np.clip((u[:,0]*T.shape[1]).astype(int),0,T.shape[1]-1)];W=qq(a['W'])[:,None];N=qq(a['N']);return qq(p),N,qq(a['C'])*(1-W)+c*W
def ren(A,rot,cy,h,S):
    p,N,c=A;co,si=np.cos(rot),np.sin(rot);R=np.array([[co,0,si],[0,1,0],[-si,0,co]]);p=p@R.T;N=N@R.T;l=np.clip(N@np.array([-.35,.5,.79]),0,1)*.55+.62;k=S/h;x=(p[:,0]*k+S*.5).astype(int);y=((cy+h/2-p[:,1])*k).astype(int);ok=(x>=0)&(x<S)&(y>=0)&(y<S);o=np.argsort(p[ok,2]);im=np.full((S,S,3),(141,148,155),np.uint8);im[y[ok][o],x[ok][o]]=np.clip(c[ok][o]*l[ok][o][:,None],0,255);return Image.fromarray(im)
A=[np.concatenate(v) for v in zip(pts(q1,tx[0],9e5),pts(q2,tx[1],1.1e7))];o=Image.new('RGB',(2000,1300))
for i in range(4): v=ren(A,-i*np.pi/2,.95,2.0,900).crop((200,0,700,900)); o.paste(v.resize((444,800)),(i*500+20,0)); o.paste(ren(A,-[0,.6,1.57,3.14][i],1.62,.42,500),(i*500,800))
o.save('work/forge.png');print('完成',round(time.time()-T0,1),'s')
