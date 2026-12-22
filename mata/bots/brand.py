from t3icon import make
from PIL import Image
B,Sm=make('facetas'),make('paisagem',False); r=lambda z:(B if z>48 else Sm).resize((z,z),Image.LANCZOS)
def ico(path,zs): r(max(zs)).save(path,format='ICO',sizes=[(z,z) for z in zs],append_images=[r(z) for z in zs])
B.resize((512,512),Image.LANCZOS).save('../icon/t3-mata.png'); ico('../icon/mata-t3.ico',[16,20,24,32,40,48,64,128,256])
pub='../../apps/web/public/'
for f,z in(('apple-touch-icon.png',180),('favicon-16x16.png',16),('favicon-32x32.png',32),('icon-192x192.png',192),('icon-512x512.png',512)): r(z).save(pub+f,optimize=True)
ico(pub+'favicon.ico',[16,24,32,48,64,128,256])
print(sorted(Image.open('../icon/mata-t3.ico').info['sizes']))
