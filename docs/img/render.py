import numpy as np, cv2, sys
rng=np.random.default_rng(7)
import os as _o
W,H=2000,(1640 if _o.environ.get('MODE','hero')=='hero' else 1260)
import os
MODE=os.environ.get('MODE','hero')
SURF=352 if MODE=='hero' else 60
def fbm(w,h,octs=(4,8,16,32,64),seed=0,aspect=1.0):
    r=np.random.default_rng(seed); out=np.zeros((h,w),np.float32); amp=1;tot=0
    for o in octs:
        g=r.random((max(2,int(o*aspect*h/w)+2), o+2)).astype(np.float32)
        out+=amp*cv2.resize(g,(w,h),interpolation=cv2.INTER_CUBIC); tot+=amp; amp*=0.55
    out/=tot; return (out-out.min())/(out.max()-out.min())
y=np.linspace(0,1,H,dtype=np.float32)[:,None]; x=np.linspace(0,1,W,dtype=np.float32)[None,:]
def lerp(a,b,t): return a+(b-a)*t
def grad(stops,t):
    t=np.clip(t,0,1); out=np.zeros(t.shape+(3,),np.float32)
    for (t0,c0),(t1,c1) in zip(stops,stops[1:]):
        m=(t>=t0)&(t<=t1); k=((t-t0)/(t1-t0))[...,None]
        out=np.where(m[...,None], np.array(c0,np.float32)+(np.array(c1,np.float32)-np.array(c0,np.float32))*k, out)
    return out
# colors in RGB 0..1
def C(h): h=h.lstrip('#'); return [int(h[i:i+2],16)/255 for i in (0,2,4)]
# --- above surface: hazy sky/sea blue
sky=grad([(0,C('#3E86C9')),(0.6,C('#5FA3DA')),(1,C('#8CC3EA'))], np.broadcast_to(y/(SURF/H),(H,W)))
# --- underwater
uy=np.broadcast_to((y*H-SURF)/(H-SURF),(H,W))
water=grad([(0,C('#4FA6DE')),(0.12,C('#2E86CC')),(0.45,C('#1A62A8')),(0.8,C('#0F4482')),(1,C('#0A2F60'))],uy) if MODE=='hero' else grad([(0,C('#3FA7A8')),(0.2,C('#1F8088')),(0.55,C('#13616C')),(1,C('#08404B'))],uy)
# horizontal light falloff: brighter center
cx=np.exp(-((x-0.5)/0.42)**2)
water*= (0.82+0.22*cx)[...,None]
# light rays from surface
ang=fbm(W,1,octs=(30,60,120),seed=3)[0]
rays=np.zeros((H,W),np.float32)
for i,yy in enumerate(range(SURF,H)):
    d=(yy-SURF)/(H-SURF)
    shift=int((0.5-0)*0)  # vertical rays slightly slanted
    xs=(np.arange(W)+ (yy-SURF)*0.18).astype(int)%W
    rays[yy]=ang[xs]
rays=np.clip((rays-0.55)*3,0,1)**1.5
rays*=np.exp(-uy*2.6)*(uy>0)
rays=cv2.GaussianBlur(rays,(0,0),6)
water+= rays[...,None]*np.array(C('#BFE6FF'))*0.55
# soft caustic shimmer near surface
ca=fbm(W,H,octs=(40,80,160),seed=5,aspect=2.2); ca=np.abs(ca-0.5)*2; ca=np.clip(1-ca*3,0,1)**2; ca=cv2.GaussianBlur(ca,(0,0),2.5)
water+= (ca*np.exp(-uy*9)*(uy>0))[...,None]*np.array(C('#E2F5FF'))*0.16
img=np.where((y*H<SURF)[...,None], sky, water)
# --- water surface band: wavy edge + foam texture
wav=fbm(W,1,octs=(6,12,24,48,96,192),seed=11)[0]
edge=SURF + (wav-0.5)*34
yy=np.arange(H,dtype=np.float32)[:,None]
dist=yy-edge[None,:]
# underside of surface: bright reflective band just below edge
foam=fbm(W,H,octs=(20,40,90,180),seed=13,aspect=2.5)
band=np.exp(-np.clip(dist,0,None)/22.0)*(dist>=0)
glint=np.clip((foam-0.45)*2.2,0,1)
streak=fbm(W,H,octs=(30,60,120,240),seed=17,aspect=0.12)
thick=((dist>=0)&(dist<70)).astype(np.float32)*np.exp(-np.clip(dist,0,None)/40.0)
img+= (thick*np.clip((streak-0.4)*2,0,1))[...,None]*np.array(C('#8FE0F0'))*0.35
img+= (band*(0.25+0.75*glint))[...,None]*np.array(C('#EAF7FF'))*0.7
# above edge: crest highlight and spray
crest=np.exp(-((dist+3)/5.0)**2)
img+= (crest*(0.5+0.5*glint))[...,None]*np.array(C('#F5FBFF'))*0.9
spray=np.exp(-np.clip(-dist,0,None)/10.0)*(dist<0)*np.clip((foam-0.6)*3,0,1)
img+= spray[...,None]*np.array(C('#FFFFFF'))*0.6
# --- rocks / coral at left & right bottom
def rock(seed,side):
    n=fbm(W,H,octs=(8,16,32,64,128),seed=seed)
    r=np.random.default_rng(seed); f=np.full((H,W),-1.0,np.float32)
    if side=='r': blobs=[(0.98,0.70,0.15,0.27),(0.88,0.85,0.12,0.22),(1.0,0.95,0.2,0.2),(0.93,0.50,0.07,0.12)]
    else: blobs=[(0.0,0.78,0.12,0.26),(0.08,0.95,0.12,0.14),(0.03,0.62,0.05,0.09)]
    for bx,by,rx,ry in blobs:
        f=np.maximum(f,1-(((x-bx)/rx)**2+((y-by)/ry)**2))
    m=np.clip((f+(n-0.5)*0.55)*10,0,1)
    return m,n
for seed,side in (((21,'r'),(23,'l')) if MODE=='hero' else ()):
    m,n=rock(seed,side)
    tex=fbm(W,H,octs=(60,120,240),seed=seed+1)
    col=grad([(0,C('#0B2448')),(0.5,C('#163C6E')),(1,C('#2C5E8E'))],tex*0.7+n*0.3)
    # coral tint highlights
    pink=np.clip((tex-0.72)*5,0,1)*np.clip((y-0.6)/0.2,0,1)
    col+= pink[...,None]*np.array(C('#C06A8A'))*0.35
    hgt=cv2.GaussianBlur(m*0.6+tex*0.4,(0,0),3)
    lit=np.clip(-np.gradient(hgt,axis=0)*60-np.gradient(hgt,axis=1)*20,0,1)
    col+= lit[...,None]*np.array(C('#5FA0CF'))*0.8
    col*= (0.8+0.2*(1-y))[...,None]
    m=cv2.GaussianBlur(m,(0,0),1.0)
    haze=np.clip(0.38-0.25*(y-0.5),0.15,0.45)[...,None]
    col=col*(1-haze)+img*haze
    img=img*(1-m[...,None])+col*m[...,None]
# --- particles & bubbles
pl=np.zeros((H,W),np.float32)
for _ in range(700):
    px,py=rng.integers(0,W),rng.integers(SURF+10,H); r=rng.random()
    cv2.circle(pl,(int(px),int(py)),1 if r<0.85 else 2,float(0.25+0.5*rng.random()),-1,cv2.LINE_AA)
pl=cv2.GaussianBlur(pl,(0,0),0.8)
img+= pl[...,None]*np.array(C('#D6EEFF'))*0.6
bub=np.zeros((H,W),np.float32)
for _ in range(60 if MODE=='hero' else 140):
    bx=int(rng.normal(0.5,0.25)*W); by=int(rng.uniform(SURF+60,H*0.85)) if MODE=='hero' else int(abs(rng.normal(0,0.22))*H+SURF+20); br=int(rng.integers(3,11))
    cv2.circle(bub,(bx,by),br,0.55,1,cv2.LINE_AA); cv2.circle(bub,(bx-br//3,by-br//3),max(1,br//4),0.9,-1,cv2.LINE_AA)
bub=cv2.GaussianBlur(bub,(0,0),0.7)
img+= bub[...,None]*np.array(C('#E8F6FF'))*0.7
# --- fish silhouettes (small, depth-blurred)
fl=np.zeros((H,W),np.float32)
def fish(cx,cy,s,flip=1,val=1.0):
    pts=np.array([[-1,0],[-0.55,-0.32],[0.1,-0.36],[0.6,-0.18],[0.75,0],[0.6,0.18],[0.1,0.34],[-0.55,0.3]],np.float32)
    tail=np.array([[0.7,0],[1.05,-0.32],[0.98,0],[1.05,0.32]],np.float32)
    for p in (pts,tail):
        q=(p*np.array([flip*s,s])+np.array([cx,cy])).astype(np.int32)
        cv2.fillPoly(fl,[q],val,cv2.LINE_AA)
for (fx,fy,s,f) in ([] if MODE!='hero' else [(0.70,0.52,40,1),(0.745,0.565,28,1),(0.22,0.62,30,-1),(0.88,0.38,20,-1),(0.12,0.47,18,1),(0.6,0.45,14,1),(0.33,0.40,12,-1)]):
    fish(fx*W,fy*H,s,f)
flb=cv2.GaussianBlur(fl,(0,0),1.6)
img=img*(1-flb[...,None]*0.6)+np.array(C('#0D3566'))*(flb[...,None]*0.6)
# vignette & slight grain
v=1-0.28*(((x-0.5)/0.7)**2+((y-0.55)/0.9)**2)
img*=np.clip(v,0.6,1)[...,None]
img+= (rng.random((H,W,1)).astype(np.float32)-0.5)*0.018
img=np.clip(img,0,1)
if MODE=='hero':
    k=np.clip((y-0.80)/0.2,0,1)[...,None]
    img=img*(1-k)+np.array(C('#092C5A'),np.float32)*k
out=(img[...,::-1]*255).astype(np.uint8)
name='hero' if MODE=='hero' else 'help'
cv2.imwrite(name+'.jpg',out,[cv2.IMWRITE_JPEG_QUALITY,84])
cv2.imwrite(name+'_small.jpg',cv2.resize(out,(1000,630),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,85])
print('surf',SURF)
