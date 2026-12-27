import cv2,numpy as np
img=cv2.imread('ob-clownfish.jpg'); crop=img[1450:2500,550:1750].copy()
hsv=cv2.cvtColor(crop,cv2.COLOR_BGR2HSV)
H,S,V=[hsv[...,i].astype(int) for i in range(3)]
bg=(H>=95)&(H<=135)&(S>110)&(V>60)
fg=~bg
fg=cv2.morphologyEx(fg.astype(np.uint8)*255,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
n,lab,st,_=cv2.connectedComponentsWithStats(fg); keep=1+np.argmax(st[1:,cv2.CC_STAT_AREA]); fg=np.where(lab==keep,255,0).astype(np.uint8)
# fill holes
ff=fg.copy(); h,w=ff.shape; m2=np.zeros((h+2,w+2),np.uint8); cv2.floodFill(ff,m2,(0,0),255); fg=fg|cv2.bitwise_not(ff)
# grabcut refine around edges
gc=np.where(fg>0,cv2.GC_PR_FGD,cv2.GC_PR_BGD).astype(np.uint8)
gc[cv2.erode(fg,np.ones((25,25),np.uint8))>0]=cv2.GC_FGD
gc[cv2.dilate(fg,np.ones((25,25),np.uint8))==0]=cv2.GC_BGD
b1=np.zeros((1,65));f1=np.zeros((1,65)); cv2.grabCut(crop,gc,None,b1,f1,4,cv2.GC_INIT_WITH_MASK)
m=np.where((gc==1)|(gc==3),255,0).astype(np.uint8)
n,lab,st,_=cv2.connectedComponentsWithStats(m); keep=1+np.argmax(st[1:,cv2.CC_STAT_AREA]); m=np.where(lab==keep,255,0).astype(np.uint8)
m=cv2.GaussianBlur(m,(0,0),1.4)
ys,xs=np.where(m>20); crop=crop[ys.min():ys.max()+1,xs.min():xs.max()+1]; m=m[ys.min():ys.max()+1,xs.min():xs.max()+1]
b,g,r=cv2.split(crop.astype(np.float32)); e=(m<240); b[e]=np.minimum(b[e],np.maximum(g[e],r[e]))
rgba=cv2.merge([b,g,r,m.astype(np.float32)]).clip(0,255).astype(np.uint8)
h,w=rgba.shape[:2]; sc=520/max(h,w); rgba=cv2.resize(rgba,(int(w*sc),int(h*sc)),interpolation=cv2.INTER_AREA)
cv2.imwrite('fish.png',rgba); print(rgba.shape)
for name,col in (('fish_pv1.jpg',(90,40,10)),('fish_pv2.jpg',(230,230,230))):
    pv=np.full(rgba.shape[:2]+(3,),col,np.uint8); a=rgba[...,3:]/255; cv2.imwrite(name,(rgba[...,:3]*a+pv*(1-a)).astype(np.uint8))
import subprocess
a=cv2.imread('fish_pv1.jpg');c=cv2.imread('fish_pv2.jpg');cv2.imwrite('fish_pv.jpg',np.hstack([a,c]))
