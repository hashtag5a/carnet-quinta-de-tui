# Marca de agua de patrocinadores para los fondos temáticos del panel (Navidad, Magosto...).
# Capa PNG transparente con los logos en blanco, en diagonal y muy suave: el panel la pinta encima
# del fondo (después del oscurecido) en las versiones «+ patrocinadores» de cada fondo.
# Usa los mismos logos y niveles que fondo.py. Ejecutar: python3 tools/patrocinadores/marca.py
import os, itertools, math
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__))
logos={1:[],2:[],3:[]}
for f in sorted(os.listdir(D+'/logos')):
    logos[int(f[0])].append((f[2:-4], Image.open(D+'/logos/'+f).convert('RGBA')))
order1=['persa','seta','mensatui']
logos[1].sort(key=lambda x: order1.index(x[0]))
# alto máx, ancho máx, opacidad, tamaño (raíz del área). Más pequeño y más suave que el fondo «Patrocinadores».
CFG={1:(96,220,0.20,140),2:(60,160,0.15,86),3:(44,130,0.12,60)}
GAP=150; ROWGAP=120; ANG=-18
def fit(im,t,k):
    h,mw,_,sz=CFG[t]; h*=k; mw*=k; sz*=k
    s=min(h/im.height, mw/im.width, sz/((im.width*im.height)**0.5))
    return im.resize((max(1,int(im.width*s)),max(1,int(im.height*s))), Image.LANCZOS)
def put(base,im,x,y,op):
    im2=im.copy(); im2.putalpha(im.split()[3].point(lambda v:int(v*op))); base.alpha_composite(im2,(int(x),int(y)))
def capa(W,H,path):
    k=W/1080; S=int(math.hypot(W,H))+40
    base=Image.new('RGBA',(S,S),(0,0,0,0))
    t2=itertools.cycle(logos[2]); t3=itertools.cycle(logos[3]); rot=0; row=0; y=0
    while y<S:
        if row%2==0:
            seq=itertools.cycle(logos[1][rot%3:]+logos[1][:rot%3]); rot+=1; rh=int(CFG[1][0]*k)
            x=-int((row%4)*60*k)
            while x<S:
                _,im=next(seq); im=fit(im,1,k); put(base,im,x,y+(rh-im.height)/2,CFG[1][2]); x+=im.width+int(GAP*1.6*k)
        else:
            rh=int(CFG[2][0]*k); x=-int((row%4)*40*k)
            for t in itertools.cycle([2,3]):
                if x>=S: break
                _,im=next(t2) if t==2 else next(t3); im=fit(im,t,k)
                put(base,im,x,y+(rh-im.height)/2,CFG[t][2]); x+=im.width+int(GAP*k)
        y+=rh+int(ROWGAP*k); row+=1
    base=base.rotate(ANG,resample=Image.BICUBIC)
    l=(S-W)//2; t=(S-H)//2
    base.crop((l,t,l+W,t+H)).save(path,optimize=True)
OUT=os.path.join(D,'..','..','docs','panel','fondos')
for n,(W,H) in {'story':(1080,1920),'post':(1080,1350),'cuadrado':(1080,1080)}.items():
    capa(W,H,os.path.join(OUT,f'marca-{n}.png')); print(n)
