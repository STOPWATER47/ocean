from PIL import Image, ImageDraw, ImageFont
F='/home/claude/w/font/'
bg=Image.open('hero.jpg').convert('RGB')
W=1200; bg=bg.resize((W,int(bg.height*W/bg.width)),Image.LANCZOS)
surf=int(352*W/2000)            # water line in px
top=surf-250                     # shift crop so the word sits higher in frame
img=bg.crop((0,max(0,top),W,max(0,top)+630)); surf-=max(0,top)
d=ImageDraw.Draw(img)
big=ImageFont.truetype(F+'Pretendard-Black.otf',250)
word='OCEAN'
bb=d.textbbox((0,0),word,font=big); tw=bb[2]-bb[0]; th=bb[3]-bb[1]
x=(W-tw)//2-bb[0]; y=surf-th//2-bb[1]
def layer(color):
    L=Image.new('RGBA',img.size,(0,0,0,0)); ImageDraw.Draw(L).text((x,y),word,font=big,fill=color); return L
top_l=layer((13,45,99,255)); bot_l=layer((178,228,255,170))
mtop=Image.new('L',img.size,0); ImageDraw.Draw(mtop).rectangle((0,0,W,surf),fill=255)
mbot=Image.new('L',img.size,0); ImageDraw.Draw(mbot).rectangle((0,surf,W,630),fill=255)
base=img.convert('RGBA')
base=Image.composite(Image.alpha_composite(base,top_l),base,mtop)
base=Image.composite(Image.alpha_composite(base,bot_l),base,mbot)
d=ImageDraw.Draw(base)
brand=ImageFont.truetype(F+'Pretendard-ExtraBold.otf',34)
# three-wave mark, same path as the site logo (32-unit box scaled to 44px)
k=44/32; ox,oy=56,36
def wave(y):
    pts=[]
    import math
    for i in range(0,61):
        t=i/60; x=5+22.6*t
        pts.append((ox+x*k, oy+(y-2.4*math.sin(t*2*math.pi*1.45))*k))
    return pts
for y in (10.5,16.5,22.5):
    d.line(wave(y),fill=(124,200,242),width=4,joint='curve')
d.text((56+50,40),'Ocean Bridge',font=brand,fill=(230,242,255))
sub=ImageFont.truetype(F+'Pretendard-Regular.otf',36)
s='MARINE LITTER WATCH FOR JEJU AND DA NANG'
# letter-spaced subtitle
sp=4; widths=[d.textlength(ch,font=sub)+sp for ch in s]; sx=(W-sum(widths)+sp)/2; sy=surf+150
for ch,w in zip(s,widths): d.text((sx,sy),ch,font=sub,fill=(232,244,255)); sx+=w
tag=ImageFont.truetype(F+'Pretendard-Bold.otf',24)
t='Find litter from the sky, clean it with people'
tw2=d.textlength(t,font=tag); px,py=(W-tw2)/2,sy+70
P=Image.new('RGBA',base.size,(0,0,0,0)); ImageDraw.Draw(P).rounded_rectangle((px-22,py-10,px+tw2+22,py+40),radius=30,outline=(255,255,255,235),width=2,fill=(255,255,255,40))
base=Image.alpha_composite(base,P); d=ImageDraw.Draw(base)
d.text((px,py),t,font=tag,fill=(255,255,255))
base.convert('RGB').save('og.png',optimize=False)
print(base.size, surf)
