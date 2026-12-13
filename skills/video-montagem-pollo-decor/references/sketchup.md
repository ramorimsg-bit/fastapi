# Ler um arquivo .skp (SketchUp) direto

O .skp é um formato fechado: o motor da skill não lê. Há dois caminhos.

## A. O usuário exporta (mais simples)
No SketchUp: Arquivo > Exportar > Modelo 3D > `.obj`, `.glb` ou `.stl`. Use o arquivo exportado no tipo `modelo`.

## B. Pelo conector Trimble SketchUp (quando ele estiver conectado)
O arquivo vai para o serviço da Trimble. Avise o usuário disso.

1. `build_model` com `clean: true` e o código `result = {}`. Isso limpa a sessão antes de anexar o arquivo.
2. `create_file_upload` com o nome do arquivo. Rode o `curl` devolvido trocando `<path>` pelo caminho do .skp (até 15 min). Depois `add_file` com o `upload_id`.
3. `build_model` com `session_files.open_as_model("arquivo.skp")`.
4. Ache as peças. O bloco de fábrica costuma vir como **um componente só, com todas as faces já em triângulos**. Separe as peças por **componentes conexos** (faces que compartilham vértices) e anote a caixa e o material de cada um. Na Donna saíram 4: dois pés, base e tampo.
5. Simplifique as malhas grandes (o pé da Donna tinha 15.700 triângulos; 2.400 ficaram idênticos na prancha) e devolva cada peça como texto: `"v": "x,y,z ..."` (inteiros em meio milímetro) e `"f": "a,b,c ..."`. Se uma peça é espelho de outra, compare os vértices e mande só uma (`espelho_de`, `espelho_x`).
6. Monte o JSON da entrada de `scripts/malha_para_obj.py` com essas strings e rode-o para gerar o OBJ.

Regras do ambiente do SketchUp: sem `import`, sem `type()`; pontos têm `.x/.y/.z` (polegadas, use `to_mm`); faces: `get_vertices()`, `get_material()`, `get_num_inner_loops()`; vértices: `get_id()`, `get_position()`; componentes: `entities.get_instances()` e `inst.get_component_definition().get_entities()`; grupos: `get_groups()` e `g.get_entities()`. Guarde dados entre chamadas em `session_state`.

### Código usado na Donna

Extração e separação em peças:
```python
d = model.get_entities().get_groups()[0]  # desça pelos grupos/instâncias até a definição com as faces
fs = d.get_entities().get_faces()
vid, pos, faces = {}, [], []
for f in fs:
    idx = []
    for v in f.get_vertices():
        k = v.get_id()
        if k not in vid:
            p = v.get_position(); vid[k] = len(pos); pos.append((to_mm(p.x), to_mm(p.y), to_mm(p.z)))
        idx.append(vid[k])
    faces.append(idx)
# união-busca por vértice compartilhado -> uma peça por componente conexo
```

Simplificação (quádricas de erro, em passes, porque não há `heapq`): para cada vértice some as quádricas dos planos das faces vizinhas, ponderadas pela área. A cada passe, calcule o custo de colapsar cada aresta no vértice de menor erro, ordene, e colapse as mais baratas sem tocar vizinhanças já alteradas no passe. Recuse colapsos que virem uma face (normal nova · normal antiga < 0,5). Pare no alvo de triângulos.
