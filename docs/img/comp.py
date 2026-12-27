import cv2, numpy as np
W,H,SURF=2400,1350,422
coral=cv2.imread('ob-hero-coral.jpg'); split=cv2.imread('ob-hero-split.jpg')
HC,HS=722,1440
U=H-SURF
under=coral[HC:HC+U,:W].copy()
above=coral[HC-SURF:HC,:W].copy()
rock=split[HS:HS+U,900:2400].copy()
# blend rock into right side of underwater with feathered mask
mask=np.zeros(rock.shape[:2],np.float32); mask[:, :]=np.clip(np.arange(rock.shape[1])/520,0,1)[None,:]**1.3
x0=W-rock.shape[1]
u=under.astype(np.float32); u[:,x0:]=u[:,x0:]*(1-mask[...,None])+rock.astype(np.float32)*mask[...,None]
under=u.astype(np.uint8)
def tint(img, Lgain, Lgamma, a, b, sat_keep=0.12):
    lab=cv2.cvtColor(img,cv2.COLOR_BGR2LAB).astype(np.float32)
    L=lab[...,0]/255; L=np.clip((L**Lgamma)*Lgain,0,1)*255
    lab[...,0]=L
    lab[...,1]=lab[...,1]*sat_keep+a*(1-sat_keep)
    lab[...,2]=lab[...,2]*sat_keep+b*(1-sat_keep)
    return cv2.cvtColor(np.clip(lab,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR)
# OpenCV LAB: a,b centered at 128. blue = a~135, b~85
under_t=tint(under,1.25,0.95,140,66,0.08)
above_t=tint(above,0.80,1.25,136,74,0.05)
out=np.vstack([above_t,under_t]).astype(np.float32)/255
yy=np.linspace(0,1,H,dtype=np.float32)[:,None]
depth=np.clip((yy*H-SURF)/U,0,1)
out*= (1.0-0.45*depth)[...,None]
out+= (np.exp(-depth*3.2)*(yy*H>SURF))[...,None]*np.array([0.30,0.16,0.03],np.float32)*0.55
# saturate toward deep ocean blue at depth
deep=np.array([0.38,0.16,0.03],np.float32)  # BGR #08294F-ish
out=out*(1-0.35*depth[...,None])+deep*0.35*depth[...,None]
# surface highlight + light rays
d=np.abs(np.arange(H)[:,None]-SURF).astype(np.float32)
# (no extra highlight line: the page draws the water line itself)
r=np.random.default_rng(3).random((1,70)).astype(np.float32)
rays=cv2.resize(r,(W,1),interpolation=cv2.INTER_CUBIC)[0]
ry=np.zeros((H,W),np.float32)
for y in range(SURF,H): ry[y]=np.roll(rays,int((y-SURF)*0.15))
ry=np.clip((ry-0.55)*3,0,1)*np.exp(-depth*2.4)*(yy*H>SURF)
ry=cv2.GaussianBlur(ry,(0,0),10)
out+= ry[...,None]*np.array([1.0,0.92,0.75],np.float32)*0.22
# fade bottom to page colour #092C5A
k=np.clip((yy-0.86)/0.14,0,1)[...,None]
out=out*(1-k)+np.array([0x5A,0x2C,0x09],np.float32)/255*k
out=np.clip(out,0,1)
o8=(out*255).astype(np.uint8)
cv2.imwrite('hero.jpg',o8,[cv2.IMWRITE_JPEG_QUALITY,82]); cv2.imwrite('hero_s.jpg',cv2.resize(o8,(1000,562)))
