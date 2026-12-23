# Builds Névoa from Mata's own CSS, with its gold replaced by mint.
import json,re
base=json.load(open('../../mata2/mata.json',encoding='utf-8'))
T={'nevoa':('Névoa','#A9E3CB','169 227 203','#C6F0DF','#8FD3B8')}
for id,(name,acc,glow,hi,lo) in T.items():
    d=json.loads(json.dumps(base)); css=d['css']
    for a,b in {'#f3c969':acc,'243 201 105':glow,'255 236 184':glow,'#ffe6a3':hi,'#eebb4d':lo,'#1a1606':'#0b1713','#7a6324':'#2f6b56','#fffaeb':'#f4fbf7'}.items():
        assert a in css,a; css=css.replace(a,b)
    # The lantern becomes a thin edge of light.
    css=css.replace('/ .62)','/ .5)').replace('/ .32)','/ .08)').replace('/ .26)','/ .10)').replace('/ .22)','/ .0)')
    c=d['colors']
    c.update(accent=acc,focus=acc,terminalCursor=acc,messageAction=acc,messageActionHover=hi,accentSurface='#1C3A30',accentSurfaceForeground=hi,
      searchMatchBackground='#24493C',searchMatchForeground='#F1FAF5',searchMatchActiveBackground=acc)
    d.update(css=css,id=id,name=name,canvas=c['canvas'],accent=acc)
    left=re.findall(r'#(?:e2b74b|f0c25c|f3c969|eebb4d)',json.dumps(d),re.I); print(id,left)
    json.dump(d,open(f'../{id}.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
