import json
d=json.load(open('../../mata3/nevoa.json',encoding='utf-8')); c=d['colors']
A,W,M='#8FB3FF','#F1F1F3','#A9A9B2'
new=dict(canvas='#0B0B0D',chrome='#0B0B0D',toolbar='#0B0B0D',toolbarForeground=W,toolbarBorder='#1D1D21',toolbarControl='#19191C',toolbarControlForeground=W,toolbarControlHover='#26262B',
 surface='#141417',surfaceRaised='#1A1A1E',surfaceOverlay='#1E1E22',text=W,textMuted=M,border='#2A2A2F',input='#19191C',focus=A,accent=A,accentForeground='#0B1020',secondary='#1D1D21',secondaryForeground=W,
 muted='#1D1D21',mutedForeground=M,placeholder='#92929C',secondaryLabel=M,iconMuted='#A0A0AA',update=A,updateForeground='#0B1020',updateSurface='#1A2338',accentSurface='#26262B',accentSurfaceForeground=W,
 messageSurface='#1D1D21',messageForeground=W,messageAction=W,messageActionForeground='#131416',messageActionHover='#FFFFFF',codeBackground='#131316',codeForeground='#E6E6EA',
 searchMatchBackground='#2C3F6B',searchMatchForeground='#F4F7FF',searchMatchActiveBackground=A,searchMatchActiveForeground='#0B1020',
 sidebar='#262C2D',sidebarForeground='#FFFFFF',sidebarMutedForeground='#DFE3E2',sidebarControlSurface='#3A4142',sidebarRowHover='#FFFFFF1F',sidebarRowActive='#FFFFFF33',sidebarRowSelected='#FFFFFF33',sidebarBorder='#4A5152',
 terminalBackground='#0B0B0D',terminalForeground='#E6E6EA',terminalCursor=A,terminalSelection='#2C3F6B',terminalScrollbar='#34343A',terminalScrollbarHover='#55555D')
assert set(new)<=set(c),set(new)-set(c)
c.update(new); print('kept',{k:v for k,v in c.items() if k not in new})
d.update(id='vidro',name='Vidro',canvas=c['canvas'],accent=A,css=open('vidro.css',encoding='utf-8').read())
json.dump(d,open('../vidro.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
