# Dibuja el código de un cómic de grapa (977 + cinco cifras del número) como lo vería una cámara
import cv2,numpy as np,sys
L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];P=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];P5=['GGLLL','GLGLL','GLLGL','GLLLG','LGGLL','LLGGL','LLLGG','LGLGL','LGLLG','LLGLG']
R=lambda x:x.translate(str.maketrans('01','10'));G=lambda x:R(x)[::-1]
def barras(n,a): 
    m='101'+''.join(L[int(d)] if p=='L' else G(L[int(d)]) for d,p in zip(n[1:7],P[int(n[0])]))+'01010'+''.join(R(L[int(d)]) for d in n[7:])+'101'
    k=(sum(int(x) for x in a[::2])*3+sum(int(x) for x in a[1::2])*9)%10
    return m,'1011'+'01'.join(L[int(d)] if p=='L' else G(L[int(d)]) for d,p in zip(a,P5[k]))
def imagen(n='9773081286007',a='00020',u=5,ang=0,borr=0,ruido=0,sem=1):
    m,s=barras(n,a); W=(len(m)+len(s)+40)*u; im=np.full((110*u,W,3),255,np.uint8)
    for i,b in enumerate(m):
        if b=='1': im[15*u:90*u,(14+i)*u:(15+i)*u]=20
    for i,b in enumerate(s):
        if b=='1': im[24*u:90*u,(14+95+10+i)*u:(15+95+10+i)*u]=20
    f=np.full((720,1280,3),(120,140,170),np.uint8); h,w=im.shape[:2]; k=min(900/w,1); im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); h,w=im.shape[:2]; f[(720-h)//2:(720-h)//2+h,(1280-w)//2:(1280-w)//2+w]=im
    if ang: f=cv2.warpAffine(f,cv2.getRotationMatrix2D((640,360),ang,1),(1280,720),borderValue=(120,140,170))
    if borr: f=cv2.GaussianBlur(f,(0,0),borr)
    if ruido: f=np.clip(f+np.random.default_rng(sem).normal(0,ruido,f.shape),0,255).astype(np.uint8)
    return f
if __name__=='__main__':
    cv2.imwrite('/tmp/grapa.jpg',imagen(ang=2,borr=.8,ruido=5)); v=[cv2.imencode('.jpg',imagen(ang=a,borr=.9,ruido=6,sem=i))[1].tobytes() for i,a in enumerate((0,1,2,1,0,-1,-2,-1)*4)]; open('/tmp/grapa.mjpeg','wb').write(b''.join(v))
    for i,(a,b,r) in enumerate(((0,0,0),(2,.8,5),(4,1.2,8),(-3,1.5,8),(0,1.9,6))): cv2.imwrite(f'/tmp/g{i}.png',imagen(ang=a,borr=b,ruido=r))
