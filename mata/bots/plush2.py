import numpy as np, cv2, base64, io, math, sys
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
S=440; K=S/112; O=6
H=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],np.float32)/255
E=lambda x,y,rx,ry=None:('e',x,y,rx,ry or rx)
P=lambda *p:('p',p)
mir=lambda s:[s]+[('e',100-s[1],*s[2:]) if s[0]=='e' else ('p',[(100-x,y) for x,y in s[1]])]
ring=[E(50+31*math.cos(a),50+31*math.sin(a),11.5) for a in np.linspace(0,2*math.pi,12)[:-1]-math.pi/2]
DK='dark';LT='light';INK='#241a1c';GOLD='#FFB52E'
A={
'Bugio':dict(c='#EF4B4B',m=[E(50,51,34,37)]+mir(E(14,50,11,12)),a=[(DK,mir(E(38,45,14,14))+[E(50,62,20,16)])],e=[(39,46,8,16,-8),(61,46,8,16,8)]),
'Mico-leão':dict(c='#FB8026',m=[E(50,50,33)]+ring,a=[(DK,[E(50,52,20,21)])],e=[(42,50,7,14,0),(58,50,7,14,0)]),
'Onça':dict(c='#FBB324',m=[E(50,56,38,35)]+mir(E(21,24,13)),a=[(DK,mir(E(21,24,6))+[E(50,29,3.6,5)]+mir(E(37,33,4,4.6))+mir(E(18,58,4))+mir(E(23,71,4))+[P((43,64),(57,64),(50,72))])],e=[(36,50,9,17,14),(64,50,9,17,-14)]),
'Quati':dict(c='#35B866',m=[E(50,42,37,29),P((30,56),(70,56),(60,90),(40,90)),E(50,86,11,8)]+mir(E(17,20,10)),a=[(LT,mir(E(17,20,5))+[P((44,14),(56,14),(63,86),(37,86))]),(DK,mir(E(31,45,13,12))),(INK,[E(50,87,9.5,7)])],e=[(33,44,8,14,8),(67,44,8,14,-8)],r=3.6),
'Capivara':dict(c='#19B5A5',m=[P((25,30),(75,30),(82,92),(18,92))]+mir(E(25,27,7,8)),a=[(DK,mir(E(25,26,3.4,4.4))+[E(50,69,17,9.5)]),('#FF9A1F',[E(50,13,12)]),('#4FAE3A',[E(57,2,6,3)])],beak=[E(50,13,12),E(57,2,6,3)],e=[(32,49,14,6.5,0),(68,49,14,6.5,0)],r=6),
'Gralha-azul':dict(c='#3D86F6',m=[E(44,57,33,36),P((18,44),(12,8),(30,18),(36,0),(48,16),(62,6),(64,36))],a=[(DK,[P((0,0),(100,0),(100,48),(0,52))]),('#A9BEE4',[P((68,45),(100,57),(68,69))])],e=[(42,43,8,16,8),(59,43,8,16,8)],r=3.2,beak=[P((68,45),(100,57),(68,69))]),
'Coruja':dict(c='#8B5CF6',m=[E(50,57,37,36),*mir(P((13,6),(46,26),(16,56)))],a=[(DK,mir(E(33,46,19))),(GOLD,[P((42,57),(58,57),(50,71))])],e=[(34,46,21,21,0),(66,46,21,21,0)],pupil=1,r=3.6),
'Tucano':dict(c='#F0569F',m=[E(35,55,30,39)],a=[(GOLD,[P((46,24),(66,20),(84,28),(95,44),(97,66),(90,72),(82,60),(68,54),(46,56))]),('#B5421B',[P((100,48),(84,54),(78,64),(84,86),(110,86))])],beak=[P((46,24),(66,20),(84,28),(95,44),(97,66),(90,72),(82,60),(68,54),(46,56))],e=[(24,42,8,16,-6),(40,42,8,16,-6)],r=3.4),
}
def mask(prims,r):
    m=np.zeros((S,S),np.float32); t=lambda x,y:((x+O)*K,(y+O)*K)
    for s in prims:
        if s[0]=='e': cv2.ellipse(m,tuple(int(v) for v in t(s[1],s[2])),(int(s[3]*K),int(s[4]*K)),0,0,360,1,-1,cv2.LINE_AA)
        else: cv2.fillPoly(m,[np.array([t(*p) for p in s[1]],np.int32)],1,cv2.LINE_AA)
    b=cv2.GaussianBlur(m,(0,0),r*K); return np.clip((b-.46)/.08*1.0,0,1) if r<1.2 else np.clip((b-.5)*r*K*2+.5,0,1)
def cap(e,grow=0):
    x,y,w,h,a=e; m=np.zeros((S,S),np.float32); w+=grow;h+=grow
    r=min(w,h)/2; dx,dy=(0,h/2-r) if h>=w else (w/2-r,0); t=math.radians(a)
    dx,dy=dx*math.cos(t)-dy*math.sin(t),dx*math.sin(t)+dy*math.cos(t)
    q=lambda x,y:(int((x+O)*K*16),int((y+O)*K*16))
    cv2.line(m,q(x-dx,y-dy),q(x+dx,y+dy),1,max(1,int(2*r*K)),cv2.LINE_AA,4) if (dx or dy) else cv2.circle(m,q(x,y),int(r*K*16),1,-1,cv2.LINE_AA,4)
    return m
NAT={'Bugio':('#B4532A','#3A2320',None),'Mico-leão':('#F08A24','#5A3A34',None),'Onça':('#E8A33A','#3A2418',None),'Quati':('#A5683A','#3B2620','#F3E3C8'),'Capivara':('#B07B49','#4A2E1C',None),'Gralha-azul':('#2F6FE0','#1D2333',None),'Coruja':('#9A6B43','#F0DDBB',None),'Tucano':('#3A3D49','#3A3D49','#F6EEDD')}
V={'feltro':dict(l=(1.0,2.2),n=24000,j=.6),'peludo':dict(l=(5,9.5),n=9000,j=.28,w=2),'mata':dict(l=(2.2,4.6),n=15000,j=.35,nat=1),'noite':dict(l=(2.2,4.6),n=15000,j=.35,rim=1),'base':dict(l=(2.2,4.6),n=15000,j=.35)}
XP={'piscando':lambda e,i:e if i==0 else (e[0],e[1],14,4.5,8),'dormindo':lambda e,i:(e[0],e[1]+2,14,4.2,0),'surpreso':lambda e,i:(e[0],e[1],14,14,0),'bravo':lambda e,i:(e[0],e[1],15,6,(24,-24)[i]),'preocupado':lambda e,i:(e[0],e[1],15,6,(-24,24)[i])}
def make(job):
    k,var,xp=job; s=dict(A[k]); v=V[var]; dk=lt=None
    if v.get('nat'): s['c'],dk,lt=NAT[k]
    if v.get('nat') and k=='Tucano': s['a']=[(LT,[E(38,72,19,20)])]+s['a']
    if xp: s['e']=[XP[xp](e,i) for i,e in enumerate(s['e'])]; s['pupil']=s.get('pupil') and xp=='surpreso'
    c=H(s['c']); r=s.get('r',4.5); m=mask(s['m'],r)
    if 'beak' in s: m=np.maximum(m,mask(s['beak'],2))
    col=np.ones((S,S,3),np.float32)*c
    for q,pr in s['a']:
        q=(H(dk) if dk else c*.50) if q==DK else (H(lt) if lt else c*.35+.65) if q==LT else H(q)
        am=(mask(pr,1.4)*m)[...,None]; col=col*(1-am)+q*am
    out=[]
    for plush in (1,):
        rng=np.random.default_rng(3)
        if not plush: rgb=col.copy(); al=m.copy()
        else:
            d=cv2.distanceTransform((m>.5).astype(np.uint8),cv2.DIST_L2,5); R=20*K
            h=np.sqrt(np.clip(1-(1-np.clip(d/R,0,1))**2,0,1))*R; h=cv2.GaussianBlur(h,(0,0),2.2*K)
            gy,gx=np.gradient(h); n=np.dstack([-gx,-gy,np.ones_like(h)*1.1]); n/=np.linalg.norm(n,axis=2,keepdims=True)
            L=np.array([.35,-.72,.6]); L/=np.linalg.norm(L); li=np.clip(n@L,0,1); sh=.50+.66*li
            
            if v.get('rim'): sh=.40+.62*li
            rl=np.clip(n@(np.array([.8,-.55,.12])/.98),0,1)**2.2 if v.get('rim') else None
            rgb=col*sh[...,None]*.9; al=(cv2.erode(m,np.ones((3,3)))).copy()
            ys,xs=np.where(m>.5); idx=rng.choice(len(ys),min(v['n'],len(ys))); idx=idx[np.argsort(d[ys[idx],xs[idx]])[::-1]]
            cv=np.dstack([rgb,al]).astype(np.float32).copy()
            for i in idx:
                y,x=ys[i],xs[i]; g=np.array([-gx[y,x],-gy[y,x]])*1.6+np.array([0,.5])+rng.normal(0,v['j'],2); g/=np.linalg.norm(g)+1e-6
                l=rng.uniform(*v['l'])*K; b=float(sh[y,x]*rng.uniform(.80,1.24)); q=np.clip(col[y,x]*b+max(0,b-1)*.22,0,1)
                if rl is not None: q=np.clip(q+np.array([1,.70,.26])*rl[y,x]*1.0,0,1)
                p=(int(x*16),int(y*16)); e=(int((x+g[0]*l)*16),int((y+g[1]*l)*16))
                cv2.line(cv,p,e,(float(q[0]),float(q[1]),float(q[2]),1.),v.get('w',1),cv2.LINE_AA,4)
            rgb,al=cv[...,:3],cv[...,3]
        rgb=rgb*1.0
        for e in s['e']:
            em=cap(e)
            if plush:
                sd=cv2.warpAffine(cv2.GaussianBlur(em,(0,0),1.6*K),np.float32([[1,0,-.4*K],[0,1,1.8*K]]),(S,S)); rgb=rgb*(1-.5*sd[...,None])
                dd=cv2.GaussianBlur(em,(0,0),1.1*K); gy,gx=np.gradient(dd); shade=np.clip(.93+(-gx*.35+gy*.9)*6,.62,1.04)
                ec=H('#FFD879' if v.get('rim') else '#F4EBDC')*shade[...,None]
            else: ec=np.ones(3)*np.float32(1)
            rgb=rgb*(1-em[...,None])+ec*em[...,None]
            if s.get('pupil'):
                pm=cap((e[0]+(1.5 if e[0]<50 else -1.5),e[1],8,13,0))[...,None]; rgb=rgb*(1-pm)+H(INK)*pm
        im=Image.fromarray((np.clip(np.dstack([rgb,al]),0,1)*255).astype('uint8'),'RGBA').resize((160,160),Image.LANCZOS)
        b=io.BytesIO(); im.save(b,'WEBP',quality=72); return job,base64.b64encode(b.getvalue()).decode()
if __name__=='__main__':
    N=list(A); VS=['feltro','peludo','mata','noite']; XK=['Bugio','Onça','Coruja','Mico-leão','Capivara']; XS=list(XP)
    jobs=[(k,v,None) for v in VS for k in N]+[(k,'base',x) for k,x in zip(XK,XS)]
    with ProcessPoolExecutor(4) as ex: D=dict(ex.map(make,jobs))
    im=lambda k,v,s,x=None:f'<img alt="{k}" src="data:image/webp;base64,{D[(k,v,x)]}" style="width:{s}px;height:{s}px">'
    def block(v,t,d):
        return f'<h2>{t}</h2><p>{d}</p><div class="big">{"".join(f"<div>{im(k,v,80)}</div>" for k in N)}</div><div class="s"><div class="g" style="gap:6px">{"".join(im(k,v,30) for k in N)}</div><div class="g">{"".join(im(k,v,22) for k in N)}</div></div>'
    xs=''.join(f'<div>{im(k,"base",80,x)}{x.capitalize()}</div>' for k,x in zip(XK,XS))
    open('variacoes.html','w',encoding='utf8').write("""<!doctype html><meta charset="utf-8"><style>body{margin:0;font-family:var(--font-sans,"Segoe UI",sans-serif)}h2{font-size:15px;font-weight:600;margin:0}p{margin:2px 0 10px;font-size:13px;color:var(--muted-foreground)}h2:not(:first-of-type){margin-top:30px}
img{display:block;flex:none}.big{display:grid;grid-template-columns:repeat(auto-fit,minmax(80px,1fr));gap:8px 4px;font-size:13px;text-align:center}.big img{margin:0 auto 4px}
.s{margin-top:8px;box-sizing:border-box;background:linear-gradient(#08110e,#10231c);border:1px solid #253C33;border-radius:var(--radius,10px);padding:12px 16px;display:flex;flex-wrap:wrap;gap:10px 24px;justify-content:space-between;align-items:center}.g{display:flex;gap:4px}</style>"""
    +block('feltro','A1. Feltro','Pelo curtinho e contorno limpo')+block('peludo','A2. Bem peludo','Pelo longo e bagunçado')+block('mata','A3. Cores de bicho','Mesma pelúcia, com as cores naturais')+block('noite','A4. Noite na mata','Mais escuro, luz dourada e olhos de vaga-lume')
    +f'<h2>Expressões</h2><p>Servem para qualquer uma das quatro</p><div class="big">{xs}</div>')
