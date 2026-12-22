# Paints the theme's landscape: a serra with araucarias in the night mist.
import numpy as np, math, random
from PIL import Image, ImageDraw, ImageFilter
W,H=2560,1600; S=2
rng=np.random.default_rng(7); random.seed(11)
def lerp(a,b,t): return a+(b-a)*t
def rgb(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],float)
def noise1(n,octs,seed,base=3):
    r=np.random.default_rng(seed); x=np.linspace(0,1,n); y=np.zeros(n); a=1
    for o in range(octs):
        k=base*2**o+2; y+=a*np.interp(x,np.linspace(0,1,k),r.uniform(-1,1,k)) if o>2 else a*smooth(x,r.uniform(-1,1,k)); a*=.5
    return y
def smooth(x,p):
    k=len(p)-1; t=x*k; i=np.clip(t.astype(int),0,k-1); f=t-i; f=f*f*(3-2*f); return p[i]*(1-f)+p[i+1]*f
def fog(seed,sx,sy):
    im=Image.fromarray((np.random.default_rng(seed).uniform(0,255,(sy,sx))).astype('uint8')).resize((W,H),Image.BICUBIC).filter(ImageFilter.GaussianBlur(30))
    a=np.asarray(im,float)/255; return (a-a.min())/(a.max()-a.min())
yy,xx=np.mgrid[0:H,0:W].astype(float); yy/=H; xx/=W
top,mid,hor=rgb('#0a1411'),rgb('#10201a'),rgb('#274b3f')
t=np.clip(yy/.7,0,1)[...,None]; u=np.clip((t-.45)/.55,0,1)
img=np.where(t<.45,lerp(top,mid,t/.45),lerp(mid,hor,u**1.5))
g=np.exp(-(((xx-.70)/.30)**2+((yy-.60)/.20)**2))[...,None]
img=img+g*(rgb('#4a7866')-hor)*.55
img*= (0.90+0.2*fog(3,7,5))[...,None]
def araucaria(d,x,y,h,c):
    # Bare trunk, then upturned limbs ending in tufts that make a flat, open crown.
    tw=max(1.2,h*.020); topy=y-h
    d.polygon([(x-tw,y+h*.05),(x+tw,y+h*.05),(x+tw*.45,topy+h*.05),(x-tw*.45,topy+h*.05)],fill=c)
    n=random.randint(5,7); crown=h*random.uniform(.34,.44)
    for i in range(n):
        f=i/(n-1); by=topy+crown*(.16+.84*f); L=h*lerp(.20,.27,math.sin(f*math.pi*.8))*random.uniform(.85,1.1)
        for s in (-1,1,-.45,.5):
            l=L*s; pts=[]
            for k in range(9):
                u=k/8; pts.append((x+l*u, by+L*.10*math.sin(u*math.pi)*1.0-L*.42*u*u))
            d.line(pts,fill=c,width=max(1,int(h*.010)),joint='curve')
            ex,ey=pts[-1]; r=h*random.uniform(.030,.044)
            for _ in range(7):
                ox,oy=random.gauss(0,r*.9),random.gauss(0,r*.32); q=r*random.uniform(.45,.8)
                d.ellipse([ex+ox-q*1.25,ey+oy-q*.6,ex+ox+q*1.25,ey+oy+q*.55],fill=c)
    for _ in range(16):
        ox,oy=random.gauss(0,h*.085),random.gauss(0,h*.012); q=h*random.uniform(.018,.032)
        d.ellipse([x+ox-q*1.3,topy+h*.045+oy-q*.6,x+ox+q*1.3,topy+h*.045+oy+q*.6],fill=c)
def canopy(d,ridge,th,c):
    # Closed forest: overlapping crowns with ragged tops, no visible trunks.
    x=-th
    while x<W+th:
        i=int(np.clip(x,0,W-1)); r=th*random.uniform(.16,.36); y=ridge[i]+r*.3
        d.ellipse([(x-r*.8)*S,(y-r*.55)*S,(x+r*.8)*S,(y+r)*S],fill=c)
        leaf=max(1.6,min(r*.16,5.5))
        for _ in range(int(20+r*2.2)):
            t=random.uniform(0,math.pi); k=random.uniform(.55,1.0)
            px=x+math.cos(t)*r*k; py=y-math.sin(t)*r*.72*k; q=leaf*random.uniform(.5,1.25)
            d.ellipse([(px-q*1.3)*S,(py-q*.8)*S,(px+q*1.3)*S,(py+q*.8)*S],fill=c)
        x+=r*random.uniform(.45,.95)
layers=[ # base y, relief, tree h, spacing, color, mist, araucaria share
 (.600,.050,  26, 10,'#1f3f34',.75,.10),
 (.665,.050,  52, 17,'#1a352c',.75,.22),
 (.735,.055,  96, 30,'#132821',.72,.38),
 (.820,.055, 170, 52,'#0c1b16',.60,.48),
 (.930,.045, 290,120,'#07110e',.0 ,.45)]
for n,(by,rel,th,sp,col,mist,share) in enumerate(layers):
    ridge=(by+rel*noise1(W,6,20+n,2+n)*.8)*H
    m=Image.new('L',(W*S,H*S),0); d=ImageDraw.Draw(m)
    d.polygon([(0,H*S)]+[(i*S,ridge[i]*S) for i in range(0,W,2)]+[(W*S,ridge[-1]*S),(W*S,H*S)],fill=255)
    canopy(d,ridge,th*(.8 if n==4 else 1),255)
    if n==4:
        for fx,fh in ((.022,330),(.112,250),(.222,400),(.262,250),(.815,270),(.893,430),(.958,310)):
            araucaria(d,fx*W*S,(ridge[int(fx*W)]+18)*S,fh*S,255)
    x=-20
    while n<4 and x<W+20:
        i=int(np.clip(x,0,W-1)); y=ridge[i]+th*.06; h=th*random.uniform(.65,1.15)
        # The nearest trees frame the window and leave its middle open.
        open_mid = n==4 and .30<x/W<.80
        if not open_mid or random.random()<.12:
            if random.random()<share: araucaria(d,x*S,y*S,h*1.25*S,255)
        x+=sp*random.uniform(.55,1.3)
    m=m.resize((W,H),Image.LANCZOS)
    if n==0: m=m.filter(ImageFilter.GaussianBlur(1.3))
    if n==1: m=m.filter(ImageFilter.GaussianBlur(.7))
    a=(np.asarray(m,float)/255)[...,None]; c=rgb(col)
    body=np.broadcast_to(c,img.shape).copy()
    body+= g*(rgb('#3c6757')-c)*([.22,.26,.18,.08,0][n])
    img=img*(1-a)+body*a
    if mist:
        bot=(layers[n+1][0]+.02)*H; mm=np.exp(-((yy*H-bot)/(H*.062))**2)*mist*(.35+.9*fog(40+n,9,14))
        mm=np.clip(mm,0,.85)[...,None]; mc=lerp(rgb('#2a4f43'),rgb('#17302a'),n/3)+g*18
        img=img*(1-mm)+mc*mm
# Fireflies: near the ground, off the reading column.
glow=np.zeros((H,W)); core=np.zeros((H,W))
spots=[(.060,.86,1),(.095,.79,.6),(.145,.90,.8),(.200,.83,.45),(.235,.92,.7),(.800,.87,.9),(.835,.78,.55),(.872,.91,.8),(.905,.83,1),(.945,.74,.5),(.960,.89,.65)]
for sx,sy,s in spots:
    d2=((xx-sx)*W)**2+((yy-sy)*H)**2
    glow+=s*np.exp(-d2/(2*17**2)); core+=s*np.exp(-d2/(2*2.3**2))
img+=glow[...,None]*np.array([74,56,14])*.75+core[...,None]*np.array([190,150,70])
img+=rng.normal(0,1.5,(H,W,1))
img*=.92
Image.fromarray(np.clip(img,0,255).astype('uint8')).save('../mata.jpg',quality=92,subsampling=0)
