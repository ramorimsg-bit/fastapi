# Uso: python3 gerar_belissima_obj.py [saida.obj]
# Gera belissima.obj (mm) com as medidas do Manual de Montagem Belissima 2200:
# base de pes (13), batentes canelados (8) e as 4 gavetas montadas (9 a 12) com o trilho pequeno.
import math, sys
V=[]; out=[]
def obj(nome): out.append(f"o {nome}")
def vtx(x,y,z):
    V.append((x,y,z)); return len(V)
def face(*ids): out.append("f "+" ".join(map(str,ids)))
def caixa(x0,y0,z0,x1,y1,z1):
    p=[vtx(x,y,z) for x in (x0,x1) for y in (y0,y1) for z in (z0,z1)]
    q=lambda a,b,c:p[4*a+2*b+c]
    for f in [(q(0,0,0),q(0,0,1),q(0,1,1),q(0,1,0)),(q(1,0,0),q(1,1,0),q(1,1,1),q(1,0,1)),
              (q(0,0,0),q(1,0,0),q(1,0,1),q(0,0,1)),(q(0,1,0),q(0,1,1),q(1,1,1),q(1,1,0)),
              (q(0,0,0),q(0,1,0),q(1,1,0),q(1,0,0)),(q(0,0,1),q(1,0,1),q(1,1,1),q(0,1,1))]:
        face(*f)
def perna(cx,cz,y0,y1,r0,r1,n=16):
    b=[vtx(cx+r0*math.cos(2*math.pi*i/n),y0,cz+r0*math.sin(2*math.pi*i/n)) for i in range(n)]
    t=[vtx(cx+r1*math.cos(2*math.pi*i/n),y1,cz+r1*math.sin(2*math.pi*i/n)) for i in range(n)]
    for i in range(n):
        j=(i+1)%n; face(b[i],t[i],t[j],b[j])
    face(*b); face(*reversed(t))
def canelado(x0,x1,y0,y1,z0,z1,passo=16,larg=10,prof=5):
    caixa(x0,y0,z0,x1,y1,z1)
    n=int((x1-x0-6)//passo); m=(x1-x0-n*passo)/2
    for i in range(n):
        a=x0+m+i*passo+(passo-larg)/2
        caixa(a,y0+2,z1,a+larg,y1-2,z1+prof)
W,D=2200,450
P=425            # profundidade das laterais: frente do gaveteiro
# base de pes (13), ~2300 x 450 x 420, ja montada: 4 pes redondos, travessas longas,
# 2 travessas laterais curtas e 1 central (onde entram os parafusos J) e o pe central
obj("quadro_pes")
for cx in (-25,W+25):
    for cz in (30,D-30):
        perna(cx,cz,0,420,25,16)
for cz in (10,D-50):
    caixa(-25,140,cz,W+25,180,cz+40)            # travessas longas (o gaveteiro apoia em y=180)
for cx in (30,W/2-25,W-80):
    caixa(cx,140,50,cx+50,180,D-50)              # travessas curtas: 2 laterais e 1 central
perna(W/2,D-30,0,140,18,12)                      # pe central
vaos=[(15,1087.5),(1112.5,2185)]
# batentes canelados (8) 1070 x 70 x 18, um no meio de cada vao, entre as gavetas
for k,(a,b) in enumerate(vaos,1):
    c=(a+b)/2; obj(f"batente{k}"); canelado(c-535,c+535,359,429,P,P+18)
# gavetas: frente canelada (9) 1094 x 178, laterais (10) 350 x 150, traseiro (11), fundo (12), trilho pequeno
for k,(vao,(y0,yb)) in enumerate([(v,f) for f in ((429,440),(181,200)) for v in vaos],1):
    a,b=vao; c=(a+b)/2; obj(f"gaveta{k}")
    canelado(c-547,c+547,y0,y0+178,P,P+18)
    xa,xb=c-524,c+524; zb=P-350
    caixa(xa,yb,zb,xa+15,yb+150,P)                # laterais
    caixa(xb-15,yb,zb,xb,yb+150,P)
    caixa(xa+15,yb+20,zb,xb-15,yb+150,zb+15)      # traseiro
    caixa(xa+15,yb+10,zb+15,xb-15,yb+13,P)        # fundo
    caixa(xa-10,yb+60,P-310,xa,yb+95,P)           # trilho pequeno (I)
    caixa(xb,yb+60,P-310,xb+10,yb+95,P)
open(sys.argv[1] if len(sys.argv) > 1 else 'belissima.obj','w').write("# Bancada Belissima 2200 (mm, medidas do manual de montagem)\n"+"\n".join(f"v {x:.1f} {y:.1f} {z:.1f}" for x,y,z in V)+"\n"+"\n".join(out)+"\n")
print(len(V),'vertices', sum(1 for l in out if l[0]=='f'),'faces')
