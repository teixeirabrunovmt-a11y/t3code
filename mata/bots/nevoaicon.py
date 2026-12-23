# The Névoa icon: the faceted T3 over misty ridges, with no trees and no gold.
import sys, numpy as np
from t3icon import M, C, mix, xx, yy, make
from PIL import Image
def ridge(seed,k,rough=.42):
    r=np.random.default_rng(seed); x=np.linspace(0,1,M); y=np.zeros(M); a=1
    for o in range(5):
        p=r.uniform(-1,1,k*2**o+2); t=x*(len(p)-1); i=np.clip(t.astype(int),0,len(p)-2); f=t-i; f=f*f*(3-2*f)
        y+=a*(p[i]*(1-f)+p[i+1]*f); a*=rough
    return y
def back(scene):
    if not scene: return mix(C('#2f6455'),C('#0b1a16'),np.clip(yy*1.1,0,1))
    g=mix(C('#1c3b34'),C('#5b9583'),np.clip(yy/.62,0,1)**1.3)
    g=g+np.exp(-(((xx-.70)/.42)**2+((yy-.46)/.26)**2))[...,None]*C('#a9e3cb')*.30
    for n,(b,rel,c) in enumerate(((.50,.050,'#447a6b'),(.63,.055,'#2f5d51'),(.76,.055,'#1d4138'),(.89,.045,'#0f2620'))):
        d=yy-(b+rel*ridge(40+n,2+n))[None,:]; a=np.clip(d*M+.5,0,1); fog=np.clip(d/.17,0,1)*.5*(1-n*.22)
        g=mix(g,mix(np.broadcast_to(C(c),g.shape),C('#7fb8a5'),fog),a)
    return g*.76
def pair(): return make('facetas',True,back,False),make('paisagem',False,back)
if __name__=='__main__':
    B,L=pair(); S=Image.new('RGB',(1000,300),'#202020'); x=10
    for z in(256,128,64,48,32,24,16):
        q=(B if z>48 else L).resize((z,z),Image.LANCZOS); S.paste(q,(x,20),q)
        if z<=32: q2=q.resize((z*3,z*3),0); S.paste(q2,(x,100),q2)
        x+=max(z,z*3 if z<=32 else z)+18
    S.save('../icon/sheet-nevoa.png'); B.resize((512,512),Image.LANCZOS).save('../icon/t3-nevoa.png')
