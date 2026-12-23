# Uso: python3 gerar_macedo_obj.py [saida.obj]
# Gera macedo.obj (mm) da Mesa de Jantar Macedo, pela listagem da fabrica e pelo video do montador:
# tampo 2400 x 1200 x 25 (contorno arredondado), 4 pes em gota 720 x 460 em dois pares em V,
# 8 sapatas, 2 travessas menores 290 x 55 x 30 (corte 45), travessa maior 1200 x 50 x 30 e 2 detalhes 290 x 30.
import math, sys
V=[]; out=[]
def obj(n): out.append(f"o {n}")
def vtx(p): V.append(p); return len(V)
def face(*i): out.append("f "+" ".join(map(str,i)))
def prisma(base, y0, y1):
    """poligono no plano xz (anti-horario visto de cima), extrudado de y0 a y1"""
    b=[vtx((x,y0,z)) for x,z in base]; t=[vtx((x,y1,z)) for x,z in base]; n=len(base)
    for i in range(n):
        j=(i+1)%n; face(b[i],b[j],t[j],t[i])
    face(*reversed(b)); face(*t)
def lamina(perfil, esp, org, ang):
    """perfil (u,v) no plano vertical, espessura esp; girado ang graus em planta e posto em org (x,z)"""
    c,s=math.cos(math.radians(ang)),math.sin(math.radians(ang))
    def P(u,v,w): return (org[0]+u*c-w*s, v, org[1]+u*s+w*c)
    a=[vtx(P(u,v,-esp/2)) for u,v in perfil]; b=[vtx(P(u,v,esp/2)) for u,v in perfil]; n=len(perfil)
    for i in range(n):
        j=(i+1)%n; face(a[i],a[j],b[j],b[i])
    face(*a); face(*reversed(b))
def cilindro(cx,cz,y0,y1,r,n=8):
    prisma([(cx+r*math.cos(2*math.pi*i/n), cz-r*math.sin(2*math.pi*i/n)) for i in range(n)], y0, y1)
L,P,H=2400,1200,750
CX,CZ=L/2,P/2
# tampo: superelipse 2400 x 1200, y 725-750
obj("tampo")
pts=[]
for i in range(96):
    a=2*math.pi*i/96; c,s=math.cos(a),math.sin(a)
    pts.append((CX+1200*math.copysign(abs(c)**(2/3.2),c), CZ-600*math.copysign(abs(s)**(2/3.2),s)))
prisma(pts,725.6,750)   # 0,6 mm de folga: sem faces coincidentes (evita piscar)
# pe em gota: 460 de largura no alto, afinando ate a base arredondada; 698 de altura (sapata de 12 embaixo)
# pe em gota (ovo): base reta, mais largo embaixo (460), afinando ate o topo de 300 preso no contra tampo
GOTA=[(0,110),(8,150),(25,182),(60,208),(120,224),(200,230),(300,226),(400,212),(500,192),(600,170),(698,150)]
perfil=[(-hw,12+v) for v,hw in GOTA]+[(hw,12+v) for v,hw in reversed(GOTA)]
ESP=60
pes=[]
for lado in (1,-1):                      # +1: par da direita, -1: par da esquerda
    xv=CX+lado*413                       # vertice do V, voltado para o centro
    for sz in (1,-1):
        ang=math.degrees(math.atan2(sz,lado))   # direcao do pe saindo do vertice
        d=230+20
        org=(xv+lado*d/math.sqrt(2), CZ+sz*d/math.sqrt(2))
        pes.append((org,ang))
for k,(org,ang) in enumerate(pes,1):
    obj(f"pe{k}"); lamina(perfil,ESP,org,ang)
    c,s=math.cos(math.radians(ang)),math.sin(math.radians(ang))
    for u in (-70,70):                   # 2 sapatas reguláveis por pe
        cilindro(org[0]+u*c, org[1]+u*s, 0, 11.4, 14)
# travessas menores: 290 x 55 x 30, de lado a lado do V, encostadas no contra tampo (y 655-710)
for k,lado in enumerate((1,-1),1):
    x0=CX+lado*600; x1=x0+lado*30
    xa,xb=min(x0,x1),max(x0,x1)
    obj(f"travessa_menor{k}")            # corte 45: face de dentro 290, face de fora 350
    xi,xo=x0,x1
    q=[(xi,CZ-144.2),(xo,CZ-174.2),(xo,CZ+174.2),(xi,CZ+144.2)]
    if lado>0: q=q[::-1]
    prisma(q,655,709.4)
    obj(f"detalhe{k}")                   # laminado 290 x 30 x 3,6 sobre a face com os furos (voltada para fora)
    xf=xb if lado>0 else xa
    xf=xf+lado*0.6; xg=xf+lado*3.6
    prisma([(min(xf,xg),CZ+145),(max(xf,xg),CZ+145),(max(xf,xg),CZ-145),(min(xf,xg),CZ-145)],667,707)
# travessa maior 1200 x 50 x 30 entre as menores, no eixo da mesa
obj("travessa_maior")
prisma([(CX-599.4,CZ-15),(CX+599.4,CZ-15),(CX+599.4,CZ+15),(CX-599.4,CZ+15)][::-1],660,709.4)
open(sys.argv[1] if len(sys.argv)>1 else 'macedo.obj','w').write("# Mesa de Jantar Macedo (mm)\n"+"\n".join(f"v {x:.1f} {y:.1f} {z:.1f}" for x,y,z in V)+"\n"+"\n".join(out)+"\n")
print(len(V),'vertices',sum(1 for l in out if l[0]=='f'),'faces')
