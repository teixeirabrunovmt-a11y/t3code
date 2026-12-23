import re, numpy as np, cv2, io
from PIL import Image, ImageDraw, ImageFilter
src=open('../../apps/web/src/components/T3Wordmark.tsx',encoding='utf8').read()
D=re.search(r'\sd="([^"]+)"',src).group(1); M=2048
def polys():
    out=[];cur=[];p=(0,0)
    for c,a in re.findall(r'([MLHVCZ])([^MLHVCZ]*)',D):
        v=[float(x) for x in re.findall(r'-?\d*\.?\d+',a)]
        if c=='M': cur=[(v[0],v[1])];p=cur[0]
        elif c=='H':
            for x in v:p=(x,p[1]);cur.append(p)
        elif c=='V':
            for y in v:p=(p[0],y);cur.append(p)
        elif c=='L':
            for i in range(0,len(v),2):p=(v[i],v[i+1]);cur.append(p)
        elif c=='C':
            for i in range(0,len(v),6):
                a0,b,c2,d=p,v[i:i+2],v[i+2:i+4],v[i+4:i+6]
                for t in np.linspace(0,1,25)[1:]: cur.append(tuple((1-t)**3*np.array(a0)+3*(1-t)**2*t*np.array(b)+3*(1-t)*t*t*np.array(c2)+t**3*np.array(d)))
                p=tuple(d)
        else: out.append(cur)
    return out
def glyph(f):
    P=polys(); q=np.concatenate([np.array(x) for x in P]); lo,hi=q.min(0),q.max(0); s=M*f/(hi-lo)[0]; off=(M-(hi-lo)*s)/2
    m=np.zeros((M,M),np.uint8); cv2.fillPoly(m,[((np.array(x)-lo)*s+off).astype(np.int32) for x in P],255,cv2.LINE_AA)
    return m
yy,xx=np.mgrid[0:M,0:M]/M
def crop(box): return np.asarray(Image.open('../mata2/mata.jpg').crop(box).resize((M,M),Image.LANCZOS),float)/255
C=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)])/255
mix=lambda a,b,t:a*(1-t[...,None])+b*t[...,None]
def back(scene):
    g=mix(C('#3f7f69'),C('#0a1c16'),np.clip(yy*1.15,0,1))
    if not scene: return g*.8
    b=crop((1900,860,2560,1520))*1.5; return b*.65+g*.42
def finish(rgb,scene):
    im=Image.fromarray((np.clip(rgb,0,1)*255).astype('uint8')).convert('RGBA'); k=Image.new('L',im.size); mg=int(M*(.03 if scene else 0))
    ImageDraw.Draw(k).rounded_rectangle((mg,mg,M-mg-1,M-mg-1),int(M*.225),fill=255); im.putalpha(k); return im.resize((1024,1024),Image.LANCZOS)
def make(kind,scene=True,back=back,lights=True):
    m=glyph(.74 if scene else .84); a=m/255.; b=back(scene)
    sh=cv2.GaussianBlur(cv2.warpAffine(a,np.float32([[1,0,0],[0,1,M*.018]]),(M,M)),(0,0),M*.02); b=b*(1-.62*sh[...,None])
    if kind=='paisagem':
        if scene:
            c=crop((900,930,1700,1730)).mean(-1); ys=np.where(m.any(1))[0]; t=np.clip((yy*M-ys[0])/(ys[-1]-ys[0]),0,1)
            # misty sky above, the tree line inside the lower half of the letters
            H=ys[-1]-ys[0]; j=Image.open('../mata2/mata.jpg').crop((880,860,880+1100,860+int(1100*H/(M*.74)))); j=np.asarray(j.resize((int(M*.74),H),Image.LANCZOS),float).mean(-1)/255
            l=np.zeros((M,M)); x0=(M-j.shape[1])//2; l[ys[0]:ys[0]+H,x0:x0+j.shape[1]]=j; lo,hi=np.percentile(j,(4,93)); l=np.clip((l-lo)/(hi-lo),0,1)
            f=mix(C('#14463a'),C('#dff5e6'),l**.8); f=mix(f,C('#f4fbf3'),np.clip(1-t*2.1,0,1)*.9)
        else: f=mix(C('#f4fbf3'),C('#6fc09c'),np.clip((yy-.3)/.4,0,1))
    else:
        rng=np.random.default_rng(4); sd=cv2.Subdiv2D((0,0,M,M)); st=M//(15 if scene else 10)
        for c in cv2.findContours((m>127).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0]:
            for q in cv2.approxPolyDP(c,M*.002,True)[:,0]: sd.insert((float(q[0]),float(q[1])))
        for y in range(0,M,st):
            for x in range(0,M,st): sd.insert((float(np.clip(x+rng.uniform(-.4,.4)*st,0,M-1)),float(np.clip(y+rng.uniform(-.4,.4)*st,0,M-1))))
        f=np.zeros((M,M,3)); ys=np.where(m.any(1))[0]
        for t in sd.getTriangleList().reshape(-1,3,2):
            if (t<0).any() or (t>M).any(): continue
            v=np.clip((t[:,1].mean()-ys[0])/(ys[-1]-ys[0]),0,1); base=C('#e9f7e6')*(1-v)+C('#4fa680')*v if v<.5 or 1 else 0
            cv2.fillPoly(f,[t.astype(np.int32)],tuple(float(z) for z in np.clip(base*rng.uniform(.78,1.12),0,1)))
    e=cv2.GaussianBlur(a,(0,0),M*.002); top=np.clip(a-cv2.warpAffine(a,np.float32([[1,0,0],[0,1,M*.006]]),(M,M)),0,1)
    f=f+top[...,None]*.25; rgb=b*(1-a[...,None])+f*a[...,None]
    if scene and lights:
        for x,y,s in((.17,.80,1),(.83,.74,.8),(.70,.86,.7),(.30,.88,.6)):
            d=(xx-x)**2+(yy-y)**2; rgb+=(np.exp(-d/.0011)*.45*s)[...,None]*C('#f0b84a')+(np.exp(-d/.00004)*s)[...,None]*C('#ffe9b0')
    return finish(rgb,scene)
if __name__=='__main__':
    S=Image.new('RGB',(1000,640),'#202020')
    for r,k in enumerate(('paisagem','facetas')):
        B,L=make(k),make(k,False); B.save(f'../icon/t3-{k}.png'); L.save(f'../icon/t3-{k}-s.png'); x=10
        for z in(256,128,64,48,32,24,16):
            q=(B if z>48 else L).resize((z,z),Image.LANCZOS); S.paste(q,(x,20+r*320),q)
            if z<=32: q2=q.resize((z*3,z*3),0); S.paste(q2,(x,100+r*320),q2)
            x+=max(z,z*3 if z<=32 else z)+18
    S.save('../icon/sheet2.png')
