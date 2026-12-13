#!/usr/bin/env python3
"""Converte as malhas extraidas do .skp (pelo conector SketchUp, ver references/sketchup.md) em OBJ para a ficha.

Entrada: JSON {"escala": 0.5, "pecas": {"nome": {"v": "x,y,z x,y,z ...", "f": "a,b,c ...",
                 "espelho_de": "outra", "espelho_x": 915.4}}}
  - v: vertices em inteiros (mm = valor * escala), eixos do SketchUp (z para cima)
  - f: triangulos (indices 0..n-1)
  - espelho_de / espelho_x: peca igual a outra espelhada em x (x' = espelho_x - x), sem mandar a malha de novo
Saida: OBJ em mm, eixos da cena (x direita, y para cima, z para a frente), canto minimo do conjunto em 0,0,0,
um objeto por peca (o nome vira o "objeto" da ficha). Use "manter_posicao": true na ficha.

Uso: python3 malha_para_obj.py malhas.json saida.obj
"""
import json, sys

def ler(m, esc):
    V = [tuple(int(c) * esc for c in s.split(',')) for s in m['v'].split()]
    F = [tuple(int(c) for c in s.split(',')) for s in m['f'].split()]
    usados = sorted({i for f in F for i in f})
    novo = {o: n for n, o in enumerate(usados)}
    return [V[i] for i in usados], [tuple(novo[i] for i in f) for f in F]

def main(entrada, saida):
    d = json.load(open(entrada))
    esc = d.get('escala', 1)
    partes = {}
    for nome, m in d['pecas'].items():
        if 'v' in m:
            partes[nome] = ler(m, esc)
    for nome, m in d['pecas'].items():
        if 'espelho_de' in m:
            V, F = partes[m['espelho_de']]
            ex = m['espelho_x']
            partes[nome] = ([(ex - x, y, z) for x, y, z in V], [(a, c, b) for a, b, c in F])
    ordem = list(d['pecas'])
    conv = {k: ([(x, z, -y) for x, y, z in partes[k][0]], partes[k][1]) for k in ordem}
    mn = [min(p[i] for V, _ in conv.values() for p in V) for i in range(3)]
    mx = [max(p[i] for V, _ in conv.values() for p in V) for i in range(3)]
    out, base = ['# convertido do bloco SketchUp (mm)'], 1
    for k in ordem:
        V, F = conv[k]
        out.append('o ' + k)
        out += ['v %.1f %.1f %.1f' % (x - mn[0], y - mn[1], z - mn[2]) for x, y, z in V]
        out += ['f %d %d %d' % tuple(i + base for i in f) for f in F]
        base += len(V)
        print(f'{k}: {len(F)} triangulos', file=sys.stderr)
    open(saida, 'w').write('\n'.join(out) + '\n')
    print('medidas (L x A x P): %.0f x %.0f x %.0f mm' % tuple(mx[i] - mn[i] for i in range(3)), file=sys.stderr)

if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(*sys.argv[1:])
