import sys, numpy as np, cv2, math
import facet_lib as f
from facet_lib import E,P,mir,ring,H,K,O,S
A=dict(f.M); G=A['Gorila']; G.update(c='#7C89A8'); G['a'][0]=('#39405A',G['a'][0][1])
hi=lambda y=47,x=11,c='#FFC24A':dict(e=[(50-x,y,7,8,0),(50+x,y,7,8,0)],eye=c)
D='#3A2624'
A.update({
'Bugio':dict(c='#C8511F',m=[E(50,42,32,32),E(50,70,29,25)]+mir(E(15,46,7,9)),a=[('#8E3413',[P((10,70),(90,70),(80,110),(20,110))]),(D,mir(E(39,44,13,13))+[E(50,60,17,14)]),('#120B0B',mir(E(46,59,2.4,2.2)))],r=3.2,**hi(44)),
'Sagui':dict(c='#9A8F88',m=[E(50,54,29,34)]+mir(P((30,32),(8,14),(-1,36),(2,56),(26,66))),a=[('#F7F1E6',mir(P((23,18),(-10,0),(-10,76),(23,68)))+[P((42,20),(58,20),(50,36))]),('#54423E',mir(E(40,49,10,11))+[E(50,65,13,12)]),('#1C1413',mir(E(46.5,62,2.2,2)))],r=2.4,**hi(49,10)),
'Imperador':dict(c='#7E7A88',m=[E(50,44,31,33)]+mir(E(18,42,9,10))+mir(P((50,54),(26,58),(2,74),(6,96),(22,80),(50,74))),a=[('#33262B',[E(50,46,19,19)]),('#FAF5EA',mir(P((50,56),(28,57),(-6,70),(0,104),(22,82),(50,75))))],r=2.6,**hi(43,9)),
'Orangotango':dict(c='#D9621E',m=[E(50,34,30,30),E(50,68,30,29)]+mir(E(20,52,16,24)),a=[('#7A4A3C',mir(E(21,52,11,18))+mir(E(39,46,13,11))),('#C08A6C',[E(50,66,20,17)]),('#3B1E17',mir(E(45.5,59,2.4,2))+[P((38,74),(62,74),(60,77),(40,77))])],r=3,**hi(46)),
'Chimpanzé':dict(c='#4E4A5C',m=[E(50,46,32,36),E(50,68,25,25)]+mir(E(12,46,12,14)),a=[('#D9A67E',mir(E(11,46,7,9))+mir(E(39,46,12,12))+[E(50,68,20,18)]),('#3B2320',mir(E(46,62,2.4,2))+[P((36,74),(64,74),(58,79),(42,79))])],r=3,**hi(46,11,'#3A1D10')),
})
N=['Gorila','Mico-leão','Mandril','Bugio','Sagui','Imperador','Orangotango','Chimpanzé']
def tris(s,seed=5):
    m,col,ams=f.base(s); rng=np.random.default_rng(seed); h=cv2.GaussianBlur(f.height(m,30),(0,0),2*K); pts=[]
    for a,step in [(m,17)]+[(a,14) for a in ams]:
        for c in cv2.findContours((a>.5).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0]:
            c=c[:,0]; k=max(4,int(len(c)/(step*K*.75))); pts+=[tuple(map(float,c[int(i*len(c)/k)])) for i in range(k)]
    for y in range(0,S,int(15*K)):
        for x in range(0,S//2,int(15*K)):
            X,Y=x+rng.uniform(-4,4)*K,y+rng.uniform(-4,4)*K
            for q in(X,S-1-X):
                if 0<=q<S and 0<=Y<S and m[int(Y),int(q)]>.5: pts.append((q,Y))
    sd=cv2.Subdiv2D((0,0,S,S)); [sd.insert(q) for q in pts if 0<=q[0]<S and 0<=q[1]<S]
    L=np.array([-.5,-.65,.57]); out=[]
    for t in sd.getTriangleList().reshape(-1,3,2):
        if (t<0).any() or (t>=S).any(): continue
        c=t.mean(0)
        if m[int(c[1]),int(c[0])]<.5: continue
        z=[h[int(y),int(x)] for x,y in t]; u=np.append(t[1]-t[0],z[1]-z[0]); v=np.append(t[2]-t[0],z[2]-z[0]); n=np.cross(u,v); n=n/(np.linalg.norm(n)+1e-6); n=n if n[2]>0 else -n
        q=np.clip(col[int(c[1]),int(c[0])]*(.58+.72*max(0,n@L))*rng.uniform(.93,1.1)+.03,0,1)
        out.append((t/K-O,'#%02x%02x%02x'%tuple(int(255*v) for v in q)))
    return out
T={k:tris(A[k]) for k in N}
def defs():
    o='<svg width="0" height="0" style="position:absolute" aria-hidden="true">'
    for i,k in enumerate(N):
        g=l=''
        for t,c in T[k]:
            d=' '.join(f'{x:.1f},{y:.1f}' for x,y in t); g+=f'<polygon points="{d}" fill="{c}" stroke="{c}"/>'
        o+=f'<symbol id="m{i}" viewBox="-6 -6 112 112" overflow="visible"><g stroke-width=".7" stroke-linejoin="round">{g}</g></symbol>'
    return o+'</svg>'
def mk(k,st,size,dl=0):
    i=N.index(k); s=A[k]; e=''
    for x,y,w,h,_ in s['e']:
        e+=f'<polygon points="{x-w/2:.1f},{y} {x-w/4:.1f},{y-h/2} {x+w/4:.1f},{y-h/2} {x+w/2:.1f},{y} {x+w/4:.1f},{y+h/2} {x-w/4:.1f},{y+h/2}"/>'
    sweep=''
    if st in('work','done'):
        for t,_ in T[k]:
            c=t.mean(0); q=((c[0]+c[1])/200) if st=='work' else np.hypot(c[0]-50,c[1]-50)/60
            sweep+=f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x,y in t)}" style="animation-delay:{dl+q*1.1:.2f}s"/>'
        sweep=f'<g class="sw">{sweep}</g>'
    z='<g class="z"><path d="M78 14h12l-12 14h12"/><path d="M94 -2h8l-8 9h8"/></g>' if st=='sleep' else ''
    dot='<circle class="dot" cx="90" cy="12" r="11"/>' if st=='need' else ''
    return f'<svg class="m {st}" width="{size}" height="{size}" viewBox="-6 -6 112 112" role="img" aria-label="{k}" style="--d:{dl}s"><g class="h"><use href="#m{i}" x="-6" y="-6" width="112" height="112"/>{sweep}<g class="ey"><g class="bl" fill="{s["eye"]}">{e}</g></g></g>{z}{dot}</svg>'
CSS='''body{margin:0;font-family:var(--font-sans,"Segoe UI",sans-serif);font-size:13px}h2{font-size:15px;font-weight:600;margin:0 0 12px}h2:not(:first-of-type){margin-top:30px}b{font-size:14px;font-weight:600}
svg.m{display:block;flex:none;overflow:visible}.troop{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:18px 6px;text-align:center}.troop svg{margin:0 auto 6px}
.st{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:18px 10px;text-align:center}.st svg{margin:0 auto 10px}.st span{display:block;color:var(--muted-foreground);margin-top:2px}
.s{max-width:330px;box-sizing:border-box;background:linear-gradient(#08110e,#10231c);color:#E6EFE9;border:1px solid #253C33;border-radius:var(--radius,10px);padding:14px 16px}.r{display:flex;align-items:center;gap:10px;height:40px}.r span{margin-left:auto;color:#B4CBBF}
.h,.ey,.bl,.z path,.dot{transform-box:fill-box;transform-origin:50% 50%}.h{transform-origin:50% 90%}.bl{transform-origin:50% 50%}.sw{fill:#FFE9B0}.sw polygon{opacity:0}
.dot{fill:#F0C25C;stroke:#10231c;stroke-width:4}.z path{fill:none;stroke:#F0C25C;stroke-width:4;stroke-linecap:round;stroke-linejoin:round}
.sleep .bl{transform:scaleY(.16)}
@media (prefers-reduced-motion:no-preference){
.idle .h{animation:br 4.2s ease-in-out var(--d) infinite}.idle .bl{animation:bk 5.2s linear var(--d) infinite}.idle .ey{animation:lk 9s cubic-bezier(.6,0,.2,1) var(--d) infinite}
.work .sw polygon{animation:sw 2s ease-out infinite}.work .ey{animation:rd 2s ease-in-out var(--d) infinite}
.need .h{animation:hop 2.4s cubic-bezier(.3,0,.3,1) var(--d) infinite}.need .dot{animation:pl 2.4s ease-out var(--d) infinite}.need .bl{animation:wd 2.4s ease-out var(--d) infinite}
.done .h{animation:nod 3.2s cubic-bezier(.3,0,.2,1) var(--d) infinite}.done .sw polygon{animation:fl 3.2s ease-out infinite}.done .bl{animation:hp 3.2s ease-out var(--d) infinite}
.sleep .h{animation:sl 4.8s ease-in-out var(--d) infinite}.sleep .z path{animation:zz 4.8s ease-out var(--d) infinite}.sleep .z path+path{animation-delay:calc(var(--d) + .7s)}}
@keyframes br{50%{transform:scale(1.025,1.035)}}@keyframes bk{0%,45%,49%,92%,95%,98%,100%{transform:none}47%,93.500%,96.500%{transform:scaleY(.08)}}
@keyframes lk{0%,28%,62%,100%{transform:none}33%,43%{transform:translateX(-3px)}48%,57%{transform:translateX(3px)}}
@keyframes sw{0%,45%,100%{opacity:0}14%{opacity:.5}}@keyframes rd{0%,100%{transform:translate(-2.500px,1.500px)}50%{transform:translate(2.500px,1.500px)}}
@keyframes hop{0%,40%,100%{transform:none}8%{transform:scale(1.06,.92)}17%{transform:translateY(-13px) rotate(-5deg) scale(.97,1.04)}26%{transform:scale(1.04,.95)}33%{transform:translateY(-4px) rotate(3deg)}}
@keyframes pl{0%,100%{transform:none}17%{transform:scale(1.35)}35%{transform:none}}@keyframes wd{0%,45%,100%{transform:none}12%,35%{transform:scaleY(1.35)}}
@keyframes nod{0%,34%,100%{transform:none}8%{transform:translateY(5px) scale(1.03,.95)}18%{transform:translateY(-6px) scale(.98,1.04)}}@keyframes fl{0%,30%,100%{opacity:0}9%{opacity:.6}}@keyframes hp{0%,6%,48%,100%{transform:none}12%,42%{transform:scaleY(.3)}}
@keyframes sl{0%,100%{transform:translateY(2px)}50%{transform:translateY(2px) scale(1.03,1.05)}}@keyframes zz{0%{opacity:0;transform:translate(-8px,8px) scale(.6)}25%,55%{opacity:1}85%,100%{opacity:0;transform:translate(5px,-9px)}}
'''
def page(freeze=None):
    c=CSS+(f'*{{animation-play-state:paused!important}}' if freeze is not None else '')
    z=freeze or 0
    STS=[('idle','Gorila','Parado','respira, pisca e olha em volta'),('work','Mico-leão','Trabalhando','a luz corre pelas faces'),('need','Mandril','Precisa de você','pula e acende o aviso'),('done','Orangotango','Terminou','acena e brilha uma vez'),('sleep','Bugio','Sem uso','dorme')]
    return f'<!doctype html><meta charset="utf-8"><style>{c}</style>{defs()}<h2>A turma</h2><div class="troop">'+''.join(f'<div>{mk(k,"idle",92,round(-z-i*.9,2))}{k}</div>' for i,k in enumerate(N))+'</div><h2>O que cada animação diz</h2><div class="st">'+''.join(f'<div>{mk(k,s,92,-z)}<b>{t}</b><span>{d}</span></div>' for s,k,t,d in STS)+'</div><h2>Na barra lateral, tamanho real</h2><div class="s">'+''.join(f'<div class="r">{mk(k,s,28,-z)}<b>{n}</b><span>{t}</span></div>' for k,s,n,t in [('Gorila','work','Nova','Trabalhando'),('Mandril','need','Rex','Precisa de você'),('Imperador','done','Bia','Terminou'),('Sagui','sleep','Tom','Sem uso')])+'</div>'
open('macacos-anim.html','w',encoding='utf8').write(page()); 
import re
body=''.join('<div class="st" style="margin:26px 0">'+''.join(mk(k,st,92,-z) for st,k in [('idle','Gorila'),('work','Mico-leão'),('need','Mandril'),('done','Orangotango'),('sleep','Bugio')])+'</div>' for z in (.25,.42,.8,1.6,2.45))
open('freeze.html','w',encoding='utf8').write('<!doctype html><meta charset="utf-8"><style>'+CSS.replace('(prefers-reduced-motion:no-preference)','all')+'*{animation-play-state:paused!important}</style>'+defs()+body)
print({k:len(v) for k,v in T.items()})
