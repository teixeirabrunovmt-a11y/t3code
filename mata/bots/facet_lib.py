import numpy as np, cv2, base64, io, math
from PIL import Image
import plush2 as p
from plush2 import E,P,mir,ring,H,mask,cap,S,K,O
INK='#15161C'
M={
'Gorila':dict(c='#59627A',m=[E(50,34,26,31),E(50,62,38,29)]+mir(E(13,48,5,7)),a=[('#262A36',mir(E(37,45,17,11))+[E(50,68,25,20)]),('#0D0E13',mir(E(43,62,4.6,3.4))+[P((38,77),(62,77),(60,79.500),(40,79.500))])],e=[(39,47,7,8,0),(61,47,7,8,0)],eye='#FFC24A',r=3.5),
'Mico-leão':dict(c='#F58A1F',m=[E(50,50,32)]+ring,a=[('#FFC05A',[E(50,46,25,27)]),('#4B2A2C',mir(E(41,47,11,12))+[E(50,62,13,13)]),('#1B0E10',mir(E(46.5,60,2.2,2)))],e=[(42,48,7,9,0),(58,48,7,9,0)],eye='#FFF3DC',r=2.6),
'Mandril':dict(c='#7D7442',m=[E(50,42,34,36),P((22,56),(78,56),(62,98),(38,98))]+mir(E(14,40,6,9)),a=[('#F2B632',[P((24,70),(76,70),(62,110),(38,110))]),('#2B2630',mir(E(37,38,15,11))),('#5AA6F2',mir(E(35,60,10,18))),('#E8392F',[P((46,34),(54,34),(57,62),(43,62)),E(50,68,12,8.5)]),('#5C1210',mir(E(45,69,2.6,2.6)))],e=[(37,39,7,8,0),(63,39,7,8,0)],eye='#FFC24A',r=3),
}
def base(s):
    m=mask(s['m'],s['r']); col=np.ones((S,S,3),np.float32)*H(s['c']); ams=[]
    for q,pr in s['a']:
        a=mask(pr,1.6)*m; ams.append(a); col=col*(1-a[...,None])+H(q)*a[...,None]
    return m,col,ams
def enc(rgb,al,size=176,near=False):
    im=Image.fromarray((np.clip(np.dstack([rgb,al]),0,1)*255).astype('uint8'),'RGBA')
    if not near: im=im.resize((size,size),Image.LANCZOS)
    b=io.BytesIO(); im.save(b,'PNG' if near else 'WEBP',**({} if near else dict(quality=88)))
    return f'data:image/{"png" if near else "webp"};base64,'+base64.b64encode(b.getvalue()).decode()
def eyes(rgb,s,pup=True):
    for x,y,w,h,a in s['e']:
        g=cap((x,y,w,h,a))[...,None]; rgb=rgb*(1-g)+H(s['eye'])*g
        if pup: q=cap((x,y,w*.5,h*.62,a))[...,None]; rgb=rgb*(1-q)+H(INK)*q
    return rgb
def height(m,R):
    d=cv2.distanceTransform((m>.5).astype(np.uint8),cv2.DIST_L2,5); return np.sqrt(np.clip(1-(1-np.clip(d/(R*K),0,1))**2,0,1))*R*K
def clay(s):
    m,col,ams=base(s); h=height(m,26)
    for a in ams: h=h+height(a,7)*.55
    h=cv2.GaussianBlur(h,(0,0),1.5*K); gy,gx=np.gradient(h); n=np.dstack([-gx,-gy,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    L=np.array([-.45,-.65,.62]);L/=np.linalg.norm(L); V=L+np.array([0,0,1]);V/=np.linalg.norm(V)
    li=np.clip(n@L,0,1)[...,None]; sp=np.clip(n@V,0,1)[...,None]
    back=np.clip(n@np.array([.8,.35,.1]),0,1)[...,None]**2
    rgb=eyes(col*(.42+.78*li)+.28*sp**38+back*np.array([1,.68,.3])*.28,s)
    for x,y,w,hh,a in s['e']: q=cap((x-1.2,y-1.8,2,2,0))[...,None]; rgb=rgb*(1-q)+q
    return enc(rgb,m)
def poly(s):
    m,col,ams=base(s); rng=np.random.default_rng(5); h=cv2.GaussianBlur(height(m,30),(0,0),2*K)
    pts=[]
    for a,step in [(m,17)]+[(a,15) for a in ams]:
        for c in cv2.findContours((a>.5).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0]:
            c=c[:,0]; k=max(5,int(len(c)/(step*K*.75))); pts+= [tuple(map(float,c[int(i*len(c)/k)])) for i in range(k)]
    for y in range(0,S,int(15*K)):
        for x in range(0,S//2,int(15*K)):
            X,Y=x+rng.uniform(-4,4)*K,y+rng.uniform(-4,4)*K
            for q in(X,S-1-X):
                if 0<=q<S and 0<=Y<S and m[int(Y),int(q)]>.5: pts.append((q,Y))
    sd=cv2.Subdiv2D((0,0,S,S)); [sd.insert(q) for q in pts if 0<=q[0]<S and 0<=q[1]<S]
    rgb=np.zeros((S,S,3),np.float32); al=np.zeros((S,S),np.float32); L=np.array([-.5,-.65,.57])
    for t in sd.getTriangleList().reshape(-1,3,2):
        if (t<0).any() or (t>=S).any(): continue
        c=t.mean(0)
        if m[int(c[1]),int(c[0])]<.5: continue
        z=[h[int(y),int(x)] for x,y in t]; u=np.append(t[1]-t[0],z[1]-z[0]); v=np.append(t[2]-t[0],z[2]-z[0]); n=np.cross(u,v); n=n/(np.linalg.norm(n)+1e-6); n=n if n[2]>0 else -n
        q=np.clip(col[int(c[1]),int(c[0])]*(.5+.75*max(0,n@L))*rng.uniform(.92,1.1),0,1); T=(t*16).astype(np.int32)
        cv2.fillPoly(rgb,[T],q.tolist(),cv2.LINE_AA,4); cv2.fillPoly(al,[T],1,cv2.LINE_AA,4); cv2.polylines(rgb,[T],True,q.tolist(),2,cv2.LINE_AA,4)
    return enc(eyes(rgb,s,False),al)
def pixel(s,N=20):
    m,col,_=base(s); a=cv2.resize(m,(N,N),interpolation=cv2.INTER_AREA)>.5
    c=cv2.resize(col,(N,N),interpolation=cv2.INTER_AREA); pal=np.array([H(s['c'])]+[H(q) for q,_ in s['a']])
    c=pal[((c[:,:,None]-pal)**2).sum(-1).argmin(-1)]; c=(c+c[:,::-1])/2 if 0 else np.concatenate([c[:,:N//2],c[:,:N//2][:,::-1]],1); a=a|a[:,::-1]
    top=a&~np.roll(a,1,0); bot=a&~np.roll(a,-1,0); c=np.where(top[...,None],np.clip(c*1.3+.05,0,1),c); c=np.where(bot[...,None],c*.68,c)
    for x,y,w,h,_ in s['e'][:1]:
        X,Y=int((x+O)/112*N),int((y+O)/112*N)
        for q in(X,N-1-X): c[Y,q]=H(s['eye'])
    return enc(c,a.astype(np.float32),near=True)
