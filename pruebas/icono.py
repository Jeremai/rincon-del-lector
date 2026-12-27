from PIL import Image,ImageFilter
import os
p=Image.open('web/arte/pared.webp').convert('RGB').crop((300,60,900,660)).resize((1024,1024)); b=Image.open('/mnt/user-data/uploads/62607bb0-image.png').convert('RGBA'); b=b.crop(b.getchannel('A').point(lambda v:255*(v>60)).getbbox())
def ico(h,fondo=True):
    i=(p.convert('RGBA') if fondo else Image.new('RGBA',(1024,1024))); w=round(b.width*h/b.height); o=b.resize((w,h),Image.LANCZOS); x,y=(1024-w)//2,(1024-h)//2
    s=Image.new('RGBA',(1024,1024)); s.paste((60,24,8,120),(x+10,y+16),o.getchannel('A')); i.alpha_composite(s.filter(ImageFilter.GaussianBlur(16))); i.alpha_composite(o,(x,y)); return i
g=ico(800)
for n in(192,512): g.convert('RGB').resize((n,n),Image.LANCZOS).save(f'web/icono-{n}.png')
ico(640).convert('RGB').resize((512,512),Image.LANCZOS).save('web/icono-mascara.png')
R='android/app/src/main/res/'
for d,k in(('mdpi',1),('hdpi',1.5),('xhdpi',2),('xxhdpi',3),('xxxhdpi',4)):
    q=f'{R}mipmap-{d}/'; os.makedirs(q,exist_ok=True); n=int(48*k); m=int(108*k)
    for f in('ic_launcher','ic_launcher_round'): g.convert('RGB').resize((n,n),Image.LANCZOS).save(q+f+'.png')
    ico(560,False).resize((m,m),Image.LANCZOS).save(q+'ic_launcher_foreground.png'); p.resize((m,m),Image.LANCZOS).save(q+'ic_launcher_background.png')
