# Imita la contraportada de un libro vista por una cámara: inclinada, algo borrosa y con ruido
import cv2,numpy as np,subprocess
L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];P=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];n='9788498381443'
R=lambda x:x.translate(str.maketrans('01','10'));G=lambda x:R(x)[::-1];s='101'+''.join((L if P[int(n[0])][i-1]=='L' else [G(a) for a in L])[int(n[i])] for i in range(1,7))+'01010'+''.join(R(L[int(n[i])]) for i in range(7,13))+'101'
def escena(ang,des,esc,t=0,cod=True,W=1280,H=720):
    im=np.full((H,W,3),(92,120,150),np.uint8); cv2.randn(im,(92,120,150),(9,9,9))
    if cod:
        m=4;q=np.full((300,95*m+80,3),245,np.uint8)
        for i,b in enumerate(s):
            if b=='1': q[20:250,40+i*m:40+(i+1)*m]=(25,20,22)
        cv2.putText(q,n,(70,288),0,1,(20,20,20),2); h,w=q.shape[:2];M=cv2.getRotationMatrix2D((w/2,h/2),ang,esc);M[:,2]+=(W/2-w/2+6*np.sin(t),H/2-h/2);cv2.warpAffine(q,M,(W,H),im,cv2.INTER_AREA,cv2.BORDER_TRANSPARENT)
    im=cv2.GaussianBlur(im,(0,0),des);return np.clip(im+np.random.normal(0,7,im.shape),0,255).astype(np.uint8)
cv2.imwrite('/tmp/foto.jpg',cv2.resize(escena(9,1.3,.8),None,fx=2.4,fy=2.4),[1,80]);cv2.imwrite('/tmp/nada.jpg',escena(0,1,1,cod=False))
for i in range(24): cv2.imwrite(f'/tmp/f{i:02}.jpg',escena(5+i%3,1.2,.8,i/3),[1,85])
subprocess.run('ffmpeg -loglevel error -y -framerate 12 -i /tmp/f%02d.jpg -c:v mjpeg -q:v 4 -f mjpeg /tmp/video.mjpeg',shell=True,check=True)
