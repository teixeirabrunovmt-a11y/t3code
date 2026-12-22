import json,base64
b=lambda w:base64.b64encode(open(f'as{w}.woff2','rb').read()).decode()
css=open('mata.css',encoding='utf-8').read().replace('@@500@@',b(500)).replace('@@700@@',b(700))
d=json.load(open('../../neon/mata.json',encoding='utf-8')); d['css']=css; d['id']='mata'
d['colors'].update(accent='#F0C25C',focus='#F0C25C',textMuted='#B4CBBF',mutedForeground='#B8CEC3',placeholder='#8FAC9E',secondaryLabel='#B4CBBF',iconMuted='#A3BDB0',sidebarMutedForeground='#A9C3B6',sidebarRowHover='#1a2f27',terminalCursor='#F0C25C')
json.dump(d,open('../mata.json','w',encoding='utf-8'),ensure_ascii=False,indent=1); print(len(css))
