# The Névoa landscape: mist over ridges, with no trees.
import numpy as np, sys
from PIL import Image, ImageFilter
W,H=1920,1200
def rgb(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],float)
yy,xx=np.mgrid[0:H,0:W].astype(float); yy/=H; xx/=W
def ridge(seed,k,rough):
    r=np.random.default_rng(seed); x=np.linspace(0,1,W); y=np.zeros(W); a=1
    for o in range(6):
        p=r.uniform(-1,1,k*2**o+2); t=x*(len(p)-1); i=np.clip(t.astype(int),0,len(p)-2); f=t-i; f=f*f*(3-2*f)
        y+=a*(p[i]*(1-f)+p[i+1]*f); a*=rough
    return y
def vgrad(stops):
    out=np.zeros((H,W,3)); ps=[s[0] for s in stops]; cs=np.array([rgb(s[1]) for s in stops])
    for c in range(3): out[...,c]=np.interp(yy,ps,cs[:,c])
    return out
def save(img,name,grain=1.4):
    img=img+np.random.default_rng(1).normal(0,grain,(H,W,1))
    Image.fromarray(np.clip(img,0,255).astype('uint8')).save(f'../{name}.jpg',quality=92,subsampling=0)
def bump(x,y,sx,sy): return np.exp(-(((xx-x)/sx)**2+((yy-y)/sy)**2))[...,None]
def nevoa():
    img=vgrad([(0,'#0b1412'),(.4,'#10201c'),(.75,'#27463f'),(1,'#1a322c')])+bump(.72,.62,.35,.2)*rgb('#2c4a42')*.6
    for n,(b,rel,c) in enumerate([(.64,.035,'#234039'),(.72,.045,'#1c342e'),(.80,.05,'#152823'),(.89,.05,'#0d1a17')]):
        r=b+rel*ridge(30+n,2+n,.42); d=(yy-r[None,:])*H
        a=np.clip(d+.5,0,1)[...,None]; fade=np.clip(d/(H*.16),0,1)[...,None]
        body=rgb(c)*(1-fade*.55)+rgb('#2f534a')*fade*.55*(1-n*.2)
        img=img*(1-a)+body*a
    return img
save(nevoa(),'nevoa')
