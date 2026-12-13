#!/usr/bin/env python3
"""Converte o desenho de corte de uma peca (DXF, exportado do AutoCAD, Promob, SketchUp, CNC...)
em contorno para a ficha do video: tipo "perfil" com "pontos" (contorno externo) e "furos".

Uso:
  python3 dxf_para_perfil.py peca.dxf                 -> imprime o JSON da peca
  python3 dxf_para_perfil.py peca.dxf --camada CORTE  -> so as entidades dessa camada
  python3 dxf_para_perfil.py peca.dxf --unidade cm    -> se o desenho nao estiver em mm
  python3 dxf_para_perfil.py peca.dxf --svg previa.svg  -> tambem grava um SVG para conferir

O maior contorno fechado vira "pontos"; os outros contornos fechados dentro dele viram "furos".
Arcos, circulos, elipses e splines sao convertidos em segmentos curtos (precisao --passo, em mm).
Requer: pip install ezdxf
"""
import argparse
import json
import math
import sys

try:
    import ezdxf
    from ezdxf import path as dxfpath
except ImportError:
    sys.exit("Falta o ezdxf: pip install ezdxf")

MM_POR = {"mm": 1.0, "cm": 10.0, "m": 1000.0, "pol": 25.4}
INSUNITS = {1: "pol", 4: "mm", 5: "cm", 6: "m"}


def area(pts):
    return 0.5 * sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]))


def dentro(pt, poli):
    x, y = pt
    ok = False
    for (x1, y1), (x2, y2) in zip(poli, poli[1:] + poli[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            ok = not ok
    return ok


def encadear(segmentos, tol):
    """Junta segmentos abertos (linhas, arcos soltos) em contornos fechados."""
    abertos = [list(s) for s in segmentos]
    fechados = []
    while abertos:
        cad = abertos.pop(0)
        mudou = True
        while mudou and math.dist(cad[0], cad[-1]) > tol:
            mudou = False
            for i, s in enumerate(abertos):
                if math.dist(cad[-1], s[0]) <= tol:
                    cad += s[1:]
                elif math.dist(cad[-1], s[-1]) <= tol:
                    cad += s[::-1][1:]
                elif math.dist(cad[0], s[-1]) <= tol:
                    cad = s[:-1] + cad
                elif math.dist(cad[0], s[0]) <= tol:
                    cad = s[::-1][:-1] + cad
                else:
                    continue
                abertos.pop(i)
                mudou = True
                break
        if math.dist(cad[0], cad[-1]) <= tol and len(cad) > 3:
            fechados.append(cad[:-1])
    return fechados


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dxf")
    ap.add_argument("--camada", help="usar so esta camada (layer)")
    ap.add_argument("--unidade", choices=MM_POR, help="unidade do desenho (padrao: a do arquivo, ou mm)")
    ap.add_argument("--passo", type=float, default=2.0, help="precisao das curvas, em mm (padrao 2)")
    ap.add_argument("--id", default="peca")
    ap.add_argument("--espessura", type=float, default=18, help="espessura da chapa/madeira em mm")
    ap.add_argument("--svg", help="grava um SVG do contorno para conferir")
    a = ap.parse_args()

    doc = ezdxf.readfile(a.dxf)
    msp = doc.modelspace()
    und = a.unidade or INSUNITS.get(doc.header.get("$INSUNITS", 4), "mm")
    k = MM_POR[und]

    fechados, soltos = [], []
    for e in msp:
        if a.camada and e.dxf.layer != a.camada:
            continue
        if e.dxftype() not in ("LINE", "ARC", "CIRCLE", "ELLIPSE", "SPLINE", "LWPOLYLINE", "POLYLINE"):
            continue
        try:
            p = dxfpath.make_path(e)
        except Exception:
            continue
        pts = [(v.x * k, v.y * k) for v in p.flattening(distance=a.passo / k / 4)]
        if len(pts) < 2:
            continue
        if math.dist(pts[0], pts[-1]) < 0.01 and len(pts) > 3:
            fechados.append(pts[:-1])
        else:
            soltos.append(pts)
    fechados += encadear(soltos, tol=0.5)
    if not fechados:
        sys.exit("Nenhum contorno fechado encontrado. Confira a camada (--camada) e se o desenho esta fechado.")

    fechados.sort(key=lambda c: abs(area(c)), reverse=True)
    externo = fechados[0]
    furos = [c for c in fechados[1:] if dentro(c[0], externo)]
    ignorados = len(fechados) - 1 - len(furos)

    x0 = min(x for x, _ in externo)
    y0 = min(y for _, y in externo)
    norm = lambda c: [[round(x - x0, 1), round(y - y0, 1)] for x, y in c]
    peca = {"id": a.id, "tipo": "perfil", "x": 0, "y": 0, "z": 0, "profundidade": a.espessura,
            "pontos": norm(externo)}
    if furos:
        peca["furos"] = [norm(f) for f in furos]

    larg = max(x for x, _ in externo) - x0
    alt = max(y for _, y in externo) - y0
    print(f"// {a.dxf}: contorno {larg:.0f} x {alt:.0f} mm, {len(externo)} pontos, {len(furos)} furo(s)"
          + (f", {ignorados} contorno(s) fora da peca ignorado(s)" if ignorados else "")
          + f"; unidade do desenho: {und}", file=sys.stderr)
    print(json.dumps(peca, ensure_ascii=False))

    if a.svg:
        def caminho(c):
            return "M " + " L ".join(f"{x - x0:.1f},{alt - (y - y0):.1f}" for x, y in c) + " Z"
        d = " ".join(caminho(c) for c in [externo] + furos)
        with open(a.svg, "w") as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 {larg + 20:.0f} {alt + 20:.0f}">'
                    f'<path d="{d}" fill="#D3C3AA" fill-rule="evenodd" stroke="#5D4B3D" stroke-width="2"/></svg>')


if __name__ == "__main__":
    main()
