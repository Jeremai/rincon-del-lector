# Saca de la pared y la estantería pintadas las versiones en otros colores. Uso: python3 pruebas/colores.py
import numpy as np
from PIL import Image
A='web/arte/'; L=np.array([.3,.59,.11],np.float32); HEX=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],np.float32)
PARED={'salvia':'#a9b08a','noche':'#46587a','terracota':'#c0714f','crema':'#ead9b8','ciruela':'#7c5263'}
MUEBLE={'nogal':('#6a4029',.9),'blanco':('#eee0c4',.42),'verde':('#5c7350',.75),'petroleo':('#4a717b',.75),'pino':('#d8a566',.6)}
def tinte(im,color,m,contraste=1,hasta=None,fuerza=.93):
    a=np.asarray(im).astype(np.float32).copy(); rgb=a[...,:3]; n=np.clip(((rgb@L/m)**contraste)[...,None]*HEX(color),0,255); k=np.full(rgb.shape[:2],fuerza,np.float32)
    if hasta: k[hasta:]=0; k[hasta-10:hasta]*=np.linspace(1,0,10)[:,None]
    a[...,:3]=rgb*(1-k[...,None])+n*k[...,None]; return Image.fromarray(a.round().astype(np.uint8),im.mode)
p=Image.open(A+'pared.webp').convert('RGB'); Y=734; m=np.median((np.asarray(p).astype(np.float32)@L)[:Y])
for k,c in PARED.items(): tinte(p,c,m,hasta=Y).save(f'{A}pared-{k}.webp',quality=80,method=6)
e=Image.open(A+'estanteria.webp').convert('RGBA'); x=np.asarray(e).astype(np.float32); m=np.percentile((x[...,:3]@L)[x[...,3]>200],88)
for k,(c,ct) in MUEBLE.items():
    for n in('estanteria','hueco1','hueco2','hueco3','lateral'): # la misma medida de luz para todas las piezas: así casan entre sí
        tinte(Image.open(f'{A}{n}.webp'),c,m,ct,fuerza=.92).save(f'{A}{n}-{k}.webp',quality=80,method=6)
