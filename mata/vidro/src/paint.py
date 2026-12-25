# Paints the valley behind the glass: pale sky, pink peaks, blue ridges, dark woods, olive meadow. Blurred here, so the app does not have to.
import numpy as np
from PIL import Image, ImageFilter
W,H=1000,1800; r=np.random.default_rng(7)
def noise(n,octs,seed):
    g=np.random.default_rng(seed); y=np.zeros(n)
    for o in range(octs):
        k=2**(o+1)+2; y+=np.interp(np.linspace(0,k-1,n),np.arange(k),g.uniform(-1,1,k))/1.8**o
    return y
hexc=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],float)
yy=np.arange(H)[:,None]/H
stops=[(0,'#c3cbcb'),(.10,'#cdcecb'),(.17,'#d2bfb8'),(.24,'#b99d98')]
img=np.stack([np.interp(yy[:,0],[s[0] for s in stops],[hexc(s[1])[c] for s in stops]) for c in range(3)],-1)[:,None,:].repeat(W,1)
def layer(base,amp,top,bot,seed,octs=5,tex=0,depth=.2):
    edge=(base+amp*noise(W,octs,seed))*H
    y=np.arange(H)[:,None]; m=np.clip((y-edge)/3,0,1)[...,None]
    t=np.clip((y-edge)/(depth*H),0,1)[...,None]
    col=hexc(top)*(1-t)+hexc(bot)*t
    if tex: # tall streaks read as conifers once blurred
        s=np.random.default_rng(seed+9).normal(0,1,(H//70+1,W//16+1))
        s=np.asarray(Image.fromarray(s.astype('f4')).resize((W,H),3)); col=col*(1+tex*s[...,None])
    img[:]=img*(1-m)+np.clip(col,0,255)*m
layer(.17,.035,'#a9827c','#6f6a72',3)
layer(.255,.03,'#5d7486','#3c5a69',12)
layer(.34,.025,'#35535b','#27434a',21,tex=.05)
layer(.45,.03,'#294547','#1d3230',33,3,.26)
layer(.64,.02,'#3a432b','#5a5c28',41,2,.18)
layer(.80,.015,'#5c5a2a','#36361b',55,2,.16)
im=Image.fromarray(np.clip(img,0,255).astype('u1')).filter(ImageFilter.GaussianBlur(30))
a=np.asarray(im).astype(float)+r.normal(0,1.6,(H,W,1)) # grain stops banding
Image.fromarray(np.clip(a,0,255).astype('u1')).save('../vidro.jpg',quality=90)
