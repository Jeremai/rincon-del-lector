# Genera todos los iconos a partir de icono.png, lo más grande posible sin que el móvil recorte nada
import cv2,os,glob,numpy as np
from PIL import Image
I=Image.open('pruebas/icono.png').convert('RGBA'); a=np.array(I)[:,:,3]; (cx,cy),R=cv2.minEnclosingCircle(cv2.findNonZero((a>60).astype(np.uint8))); W=Image.open('web/arte/pared.webp').convert('RGBA').crop((300,60,900,660))
def circulo(n,radio,fondo=None): # el dibujo entero cabe en un círculo de ese radio (en proporción al lado)
    k=radio*n/R; o=I.resize((round(I.width*k),round(I.height*k)),Image.LANCZOS); b=W.resize((n,n),Image.LANCZOS) if fondo else Image.new('RGBA',(n,n)); b.alpha_composite(o,(max(0,round(n/2-cx*k)),max(0,round(n/2-cy*k)))); return b
def alto(n,h,fondo=None):
    k=h*n/I.height; o=I.resize((round(I.width*k),round(I.height*k)),Image.LANCZOS); b=W.resize((n,n),Image.LANCZOS) if fondo else Image.new('RGBA',(n,n)); b.alpha_composite(o,((n-o.width)//2,(n-o.height)//2)); return b
for n in(192,512): alto(n,1).save(f'web/icono-{n}.png',optimize=True)
circulo(512,.44,True).convert('RGB').save('web/icono-mascara.png',optimize=True); alto(180,.94,True).convert('RGB').save('web/icono-apple.png',optimize=True)
q=I.resize((round(I.width*520/I.height),520),Image.LANCZOS); q.save('web/arte/farol-libros.webp',quality=88)
r='android/app/src/main/res/'
for d,k in(('mdpi',1),('hdpi',1.5),('xhdpi',2),('xxhdpi',3),('xxxhdpi',4)):
    p=f'{r}mipmap-{d}/'; circulo(int(108*k),35.5/108).save(p+'ic_launcher_foreground.png',optimize=True)
    for f in('ic_launcher','ic_launcher_round'): alto(int(48*k),1).save(p+f+'.png',optimize=True)
    W.convert('RGB').resize((int(108*k),)*2,Image.LANCZOS).save(p+'ic_launcher_background.png',optimize=True)
print('radio',round(R),'alto del dibujo en el icono', round(I.height*(35.5/R)/72*100),'% del círculo visible')
