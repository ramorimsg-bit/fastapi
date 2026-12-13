---
name: video-montagem-pollo-decor
description: "Gera o vídeo vertical em 4K (2160x3840, MP4; Full HD com --hd) de instruções de montagem de móveis da Pollo Decor (estantes de nichos, mesas, aparadores e outros 'Monte você mesmo'), em animação 3D: abertura, cada etapa com as peças entrando em destaque terracota, zoom nos pontos de parafuso, tela 'Pronto' com giro de câmera e cartão final com logo e nome do produto, tudo no padrão do Manual da Marca (paleta oficial e fonte Jost). Para as peças ficarem idênticas às reais, importa o arquivo 3D do projeto (GLB/OBJ/STL, exportado do SketchUp, Promob ou AutoCAD) ou o desenho de corte (DXF/SVG), e gera uma prancha de conferência (frente, lateral, topo e perspectiva ao lado da foto real) para aprovação antes do vídeo. Também transforma um vídeo anexado (filmagem da montagem real, vídeo de fornecedor, tutorial, animação antiga) em animação 3D: extrai quadros, textos e fala, monta a ficha do produto e confirma as dúvidas antes de renderizar. Use quando pedirem vídeo de montagem, tutorial de montagem, passo a passo animado, 'vídeo igual ao da Estante Ventrone', ou quando anexarem um vídeo de montagem de qualquer produto Pollo Decor."
---

# Vídeo de montagem Pollo Decor

Reproduz o processo do vídeo da **Estante Ventrone**: uma animação 3D em formato de story/reels que ensina o cliente a montar o móvel peça a peça. Serve para estantes de nichos (`nichos`) e para qualquer móvel (`pecas`): peças simples descritas na ficha (caixas, tampos, perfis recortados, hastes) ou, para ficar idêntico ao real, peças importadas do arquivo 3D do projeto (GLB/OBJ/STL) ou do desenho de corte (DXF/SVG), como a **Mesa de Jantar Donna** (`exemplos/donna.json`). Responda sempre em português. O visual segue o **Manual da Marca Pollo Decor 2025** (o mesmo da skill `identidade-visual-pollo-decor`): só as 4 cores da paleta mais branco, fonte única Jost e logo oficial.

Tudo o que a animação precisa está nesta pasta: o motor 3D (Three.js), as fontes e o script de renderização. O trabalho de Claude é **montar a ficha JSON do produto**, gerar a prévia, conferir e renderizar.

As informações podem vir de dois jeitos:
- **Do usuário, por texto** (medidas, etapas, parafusos): siga do passo 1.
- **De um vídeo anexado** (celular filmando a montagem, vídeo do fornecedor, tutorial, animação antiga): siga primeiro o passo 0. Ele extrai do vídeo tudo o que der e, depois, segue para o passo 2.

## Estrutura do vídeo (gerada automaticamente)

| Trecho | Duração | O que aparece |
|---|---|---|
| Abertura | 2,4 s | Pilastra e piso vazios; "Monte você mesmo" em Jost Light; linha de apoio (ex.: "o nicho já vem montado · 2 pessoas") |
| Cada etapa | ~5,9 s | "ETAPA n DE N" + título; o nicho entra (pela direita ou de cima) em **terracota** `#B49D7D`; a câmera dá zoom nos parafusos (círculos marcados), volta, e o nicho fica **branco** (montado). Rodapé com a letra e a especificação da fixação. A linha de progresso avança. |
| Pronto | 4,5 s | Móvel completo, câmera girando; "PRONTO", nome e medidas |
| Encerramento | 4 s | Padrão de capa do manual: marrom `#5D4B3D` sólido, moldura dupla fina terracota, logo areia centralizada, filete curto e nome em Jost Light caixa alta espaçada (sem foto e sem texto extra) |

Com 4 etapas e `"ritmo": 1` o vídeo dá ~34 s. O ritmo aprovado pela Pollo Decor é **1,3** (cerca de 30% mais devagar, mais fácil de acompanhar): use-o por padrão. Menor que 1 acelera; maior desacelera.

## Fidelidade: as peças do vídeo têm de ser idênticas às reais
O cliente monta o móvel olhando o vídeo. Peça com formato errado confunde e gera reclamação. Por isso, o formato de cada peça vem de **dado real**, nunca de palpite. A ordem de preferência das fontes:

| Fonte | Resultado | Como usar |
|---|---|---|
| 1. **Arquivo 3D do projeto** (SketchUp, Promob, AutoCAD, Fusion, Blender…) em **GLB/GLTF, OBJ ou STL**, ou o **.skp** original | idêntico | tipo `modelo`, uma peça por objeto do arquivo (`objeto`), com `manter_posicao`. O .skp é lido pelo conector SketchUp: veja `references/sketchup.md` |
| 2. **Desenho de corte** de cada peça (o arquivo da CNC ou o desenho técnico) em **DXF ou SVG** | idêntico no contorno; você só define posição e espessura | `scripts/dxf_para_perfil.py` gera `pontos` e `furos`; ou `perfil` com `"svg"` |
| 3. **Desenho técnico em PDF ou imagem com cotas**, ou lista de corte com medidas | fiel às cotas | redesenhe com `perfil`/`caixa` usando as cotas; confira pela prancha |
| 4. **Fotos** (frente, lateral, de cima, de baixo, peças soltas) | aproximado | modele, faça a prancha e confirme com o usuário antes do vídeo |
| 5. Uma foto só, ou o vídeo da montagem | estimativa | **não basta** para peças de formato especial: peça as fontes 1 a 3 antes de modelar |

**Sempre peça primeiro o arquivo 3D ou o desenho de corte.** Diga ao usuário que é o mesmo arquivo que a fábrica usa para produzir ou cortar a peça. No SketchUp: Arquivo > Exportar > Modelo 3D > `.glb`, `.obj` ou `.stl`, ou `.dwg/.dxf` para o desenho 2D. No Promob e no AutoCAD: exportar em DXF ou OBJ. Dê nomes às peças no projeto (ex.: `Pe_Esquerdo`, `Tampo`), porque esses nomes viram o `objeto` da ficha.

**Prancha de conferência, antes de qualquer vídeo.** Com a ficha pronta, gere e mostre ao usuário:
```bash
node <pasta-da-skill>/scripts/render.mjs ficha.json saida.mp4 --conferencia --foto foto_real.jpg --angulo -50,24
```
A prancha traz o produto montado em frente, lateral e vista de cima (vistas ortográficas, sem perspectiva) e em perspectiva no ângulo da foto (`--angulo yaw,pitch`), com a foto real ao lado e as medidas totais do modelo. Com `--so pe1,pe2` ela mostra só essas peças, o que serve para conferir um pé isolado. Abra a prancha e compare você mesmo com a foto antes de mandar. Envie a prancha e pergunte se as peças estão iguais às reais. **Só renderize o vídeo depois do "sim" do usuário.** Corrigir a prancha leva segundos; refazer o vídeo leva minutos.

**Lições da Mesa Donna (o pé foi refeito cinco vezes por falta disso):**
- Uma foto oblíqua engana: a mesma imagem serve para "placa de frente", "placa atravessada", "V" ou "L". Não deduza a orientação das peças pela perspectiva. Pergunte, ou peça uma foto de cima e uma de frente.
- Logo na primeira dúvida sobre o formato, faça perguntas de múltipla escolha com desenho em texto: vista de cima (no comprimento, na largura, em diagonal) e como as peças se unem. Uma descrição do usuário ("as laterais se unem na direção da cabeceira", "parece uma vela de barco") vale mais que horas analisando a foto.
- Ao propor um formato, descreva-o em palavras simples e com uma comparação. O usuário confirma ou corrige muito mais rápido.
- Prefira mostrar a peça isolada (`--so`) ao lado da foto da mesma peça, no mesmo ângulo.

## Passo a passo

### 0. Se o usuário anexou um vídeo: extrair as informações dele
1. **Preparar o vídeo:**
   ```bash
   python3 <pasta-da-skill>/scripts/analisar_video.py VIDEO analise/
   ```
   O script cria em `analise/`:
   - `LEIA-ME.md` com o resumo;
   - folhas de contato (`folhas/`, um quadro por segundo com o tempo escrito no canto);
   - quadros em resolução cheia (`quadros/`, nos cortes de cena e a cada ~2 s);
   - o áudio (`audio.wav`) e, se houver fala e o `faster-whisper` estiver instalado, a `transcricao.txt`.

   Use `--intervalo 0.5` para vídeos curtos e rápidos e `--intervalo 3` para vídeos longos.
   - **Sem transcrição:** se o vídeo tem fala e não saiu transcrição, tente `pip install faster-whisper` e rode de novo. O modelo precisa ser baixado da internet. Se falhar, peça ao usuário um resumo do que é dito, porque é ali que costumam estar os parafusos e a ordem.
2. **Assistir com atenção:** abra **todas** as folhas de contato com a ferramenta de leitura de imagem, em ordem. Depois abra os quadros cheios onde houver texto, etiqueta, medida, manual ou parafuso visível, para ler os detalhes. Leia a transcrição.
3. **Extrair**, anotando sempre o tempo do vídeo de onde veio cada informação:
   - **produto e categoria:** nome na embalagem, etiqueta, fala ou texto na tela;
   - **peças/nichos:** quantos são, a ordem em que entram e a posição final de cada um (ao lado, em cima, preso na parede ou na pilastra);
   - **medidas:** só as que aparecem escritas ou são ditas. Proporções vistas na imagem servem para as divisões internas, nunca para as medidas finais;
   - **divisão interna de cada nicho:** prateleiras e divisórias, de baixo para cima, como proporções;
   - **fixação de cada etapa:** tipo, bitola e comprimento do parafuso, bucha, quantidade, de onde se parafusa (lateral, tampo, por baixo, de dentro do nicho) e a letra (A, B, C…) se o vídeo ou o manual usar;
   - **onde ficam os parafusos:** em que peça e em que altura, aproximada;
   - **observações para a abertura:** quantas pessoas, se o nicho já vem montado, ferramentas.
4. **Montar o relatório de extração e confirmar com o usuário antes de renderizar.** Use uma tabela por etapa com: nicho, de onde entra, fixação, pontos de parafuso, tempo no vídeo e confiança (alta / média / baixa). Logo abaixo, faça uma lista curta e objetiva do que **não deu para ver**, como medidas ou bitolas. Pergunte só isso. Se o usuário pedir para seguir sem responder, gere com o que houver: deixe a fixação sem bitola, use medidas proporcionais e avise na entrega que o vídeo está pendente de conferência.
5. Com as respostas, escreva a ficha (passo 2) e siga normalmente: prévia, conferência e render. Na conferência da prévia, compare lado a lado com os quadros do vídeo original: a ordem das etapas e a posição de cada nicho precisam bater.

Vídeo de montagem real (pessoas montando) não vira filmagem. Ele vira a mesma animação 3D limpa e padronizada deste guia. Mãos, ferramentas, cenário e embalagem ficam de fora; só a sequência de montagem e as fixações passam para a animação.

### 1. Levantar as informações (pergunte o que faltar; nunca invente medidas ou parafusos)
- Nome e categoria do produto (ex.: "Ventrone", "Estante").
- Quantos nichos, com **largura x altura x profundidade (mm)** de cada um e onde cada um fica (coordenada do canto inferior esquerdo).
- A divisão interna de cada nicho (prateleiras e divisórias). Se não tiver o desenho, aproxime a partir de foto e avise que é aproximado.
- A ordem de montagem e, para cada etapa: o título, a letra do parafuso e a especificação (ex.: "A · 3 parafusos 5,0 x 70 com bucha nº 8, pela lateral") e onde ficam os parafusos.
- Se há pilastra ou parede de apoio (e as medidas dela).
- A linha de apoio da abertura (ex.: quantas pessoas, se o nicho vem montado) e as medidas finais para a tela "Pronto".
- **O arquivo 3D do projeto ou o desenho de corte das peças**, para peças com formato que não seja retangular simples: pés recortados, curvas, rasgos ou peças em ângulo. Veja a seção "Fidelidade". Sem isso, avise que o formato será aproximado e confirme pela prancha.
- O encerramento não leva foto do produto, e a logo oficial já está na skill: não peça nenhuma das duas.

### 2. Escrever a ficha JSON
Copie `exemplos/ventrone.json` e adapte. Ela é o exemplo completo do vídeo original. Referência dos campos:

```jsonc
{
  "produto": "Ventrone", "categoria": "Estante", "site": "pollodecor.com.br",
  "logo": "outra_logo.png",          // opcional: só para substituir a logo oficial assets/logo_areia.png
  "abertura": {"titulo": "Monte você mesmo", "subtitulo": "o nicho já vem montado · 2 pessoas"},
  "pronto": {"titulo": "Estante Ventrone", "subtitulo": "4 nichos · 1.800 x 2.694 mm"},
  "encerramento": {"titulo": "Estante Ventrone"},
  "cena": {
    "pilastra": {"largura": 260, "profundidade": 420, "altura": 3400, "x": -260},  // omita se não houver
    "piso": true
  },
  "camera": {"yaw": 26, "pitch": 12, "giro_final": -42, "marcador_mm": 60, "fov": 24},
  "ritmo": 1.3,
  "nichos": [{
    "id": "n1", "x": 0, "y": 0, "z": 0,              // canto inferior esquerdo, em mm (y = altura do chão)
    "largura": 900, "altura": 1347, "profundidade": 350, "espessura": 18,
    "linhas": [                                        // de BAIXO para CIMA
      {"altura": 0.22, "divisoes": [0.36, 0.28, 0.36]}, // proporções; viram prateleiras e divisórias
      {"altura": 0.26, "divisoes": [0.58, 0.42]}
    ],
    "fundo": {"furo_largura": 34, "furo_altura": 14, "passo_x": 48, "passo_y": 30}  // opcional: muxarabi do fundo
  }],
  "etapas": [{
    "nicho": "n1",
    "entrada": "direita",                 // direita | esquerda | cima | frente
    "titulo": "O primeiro nicho, preso na pilastra",
    "fixacao": {"letra": "A", "texto": "3 parafusos 5,0 x 70 com bucha nº 8, pela lateral"},
                                          // várias fixações na mesma etapa: lista [{"letra":"B",...},{"letra":"C",...}]
                                          // (uma linha cada) e "letra" em cada ponto, que aparece dentro do marcador
    "parafusos": [                        // posições em mm, relativas ao nicho "em" (padrão: o nicho da etapa)
      {"x": 18, "y": 200, "z": 175},      // x=18 é a face interna da lateral esquerda (espessura 18)
      {"em": "n1", "x": 160, "y": 1329, "z": 175}   // y = altura - espessura é a face de baixo do tampo
    ],
    "zoom": {"altura_vista_mm": 1150, "yaw": 10, "pitch": 5},   // opcional: enquadramento do zoom
    "vista": {"yaw": 26, "pitch": 12, "folga": 1.32}            // opcional: enquadramento geral da etapa
  }]
}
```

#### Móveis que não são nichos: `pecas`
Para mesas, aparadores, bancos e afins, descreva as peças em `pecas`; nas etapas, use `"pecas": ["id1", "id2"]` no lugar de `"nicho"`. Exemplo completo em `exemplos/donna.json`.

```jsonc
"cena": {"iniciais": ["pe1", "pe2"], "piso": true, "piso_cor": "areia"},  // iniciais: já aparecem na abertura (ex.: os pés)
"camera": {"folga": 1.08},                                              // < 1,32 aproxima a câmera; > 1,32 afasta
"pecas": [
  {"id": "pe1", "tipo": "perfil", "plano": "zy", "x": 455, "y": 0, "z": 120, "profundidade": 90,
   "pontos": [[0, 0], [760, 0], [640, 712], [300, 712], [235, 400], [150, 400], [215, 712], [150, 712]]},
   // contorno livre em mm (horizontal, altura); "plano": "zy" = o pé atravessa a largura da mesa, espessura em x
  {"id": "base",  "tipo": "caixa", "x": 200, "y": 712, "z": 150, "largura": 1600, "altura": 18, "profundidade": 700},
  {"id": "tampo", "tipo": "tampo", "x": 0,   "y": 730, "z": 0,   "largura": 2000, "altura": 30, "profundidade": 1000, "raio": 90}
],
"etapas": [{"pecas": ["base"], "entrada": "cima", "parafusos": [{"x": 240, "y": 18, "z": 220}], ...}]
```

- **Tipos de peça:**
  - `caixa`: bloco retangular, para tábuas, travessas, laterais e prateleiras.
  - `tampo`: placa de cantos arredondados, com `raio`.
  - `trapezio`: pé ou painel de perfil trapezoidal, com `rasgo` opcional.
  - `cilindro`: haste redonda em pé (`raio`, `altura`; opcionais `raio_base` para afunilar, `desloc_topo_x`/`desloc_topo_z` para inclinar e `topo_arredondado`). x e z são o centro da base. Na Mesa Donna, é o "mastro" inclinado onde se prendem as duas placas em forma de vela de cada pé.
  - `modelo`: peça vinda do **arquivo 3D do projeto** (`"arquivo": "projeto.glb"`, relativo à ficha; aceita `.glb`, `.gltf`, `.obj` e `.stl`). Opções:
    - `objeto`: nome da peça dentro do arquivo. Aceita nome exato ou parte dele, sem diferenciar maiúsculas. Se não achar, o erro lista os nomes disponíveis.
    - `unidade`: `mm`, `cm`, `m` ou `pol`. O padrão é `m` para GLB/GLTF e `mm` para OBJ/STL. Confira as medidas na prancha.
    - `z_para_cima`: `true` para arquivos de CAD com o eixo Z para cima.
    - `rotacao`: `[rx, ry, rz]`, em graus.
    - `manter_posicao`: `true` para manter a posição que a peça tem no projeto. Use quando todas as peças vêm do mesmo arquivo; aí x, y e z da ficha são só um deslocamento. Sem essa opção, o canto inferior-esquerdo-de-trás da peça vai para x, y, z.

    Ex.: `{"id": "pe1", "tipo": "modelo", "arquivo": "donna.glb", "objeto": "Pe_Esquerdo", "manter_posicao": true}`.
  - `perfil` com desenho de corte: em vez de `pontos`, use `"svg": "pe.svg"` (desenhado em mm; senão, `"escala"` = mm por unidade do SVG). O contorno, os furos e os recortes do SVG entram exatamente como desenhados. Para DXF, rode `python3 scripts/dxf_para_perfil.py pe.dxf --id pe1 --espessura 25 --svg conferir.svg`. O script gera a peça com `pontos` (maior contorno fechado) e `furos` (contornos dentro dele) e um SVG para conferir. Se o desenho tem cotas, textos ou várias vistas, use `--camada` com a camada do corte. Precisa de `pip install ezdxf`.
  - `perfil`: contorno livre (`pontos`, com `furos` opcionais: lista de contornos internos fechados), para pés recortados, com rasgos abertos ou fechados (`rasgos`: `de`, `ate`, `largura`). Sem `plano`, o contorno fica no plano x-y (frente do móvel) e a espessura em z; com `"plano": "zy"`, fica atravessando a largura e a espessura vai em x. Para pés iguais girados 180°, espelhe os pontos.
    Para lâminas em ângulo na planta (pés em V, como na Mesa Donna), use `"giro_y"` em graus: a lâmina gira em torno da sua aresta `u = 0`, que fica no ponto x, z da peça, com a espessura centrada. Por exemplo, duas lâminas com `giro_y` -45 e 45 no mesmo ponto formam um V com a ponta voltada para a esquerda; com -135 e 135, a ponta fica voltada para a direita.

  Antes de modelar um pé, confira na foto de capa para que lado está a face larga (de frente ou atravessando a mesa), onde fica o rasgo e se ele é aberto em cima. Compare a prévia com a foto antes de renderizar: `node scripts/render.mjs ficha.json saida.mp4 --quadro 1.4` gera um quadro grande isolado (aqui, o segundo 1,4, só com as peças iniciais). Para comparar, use na ficha temporária o mesmo ângulo da foto (`camera.yaw`, `camera.pitch`).

  Móveis mais complexos se resolvem compondo várias peças.
- **Cor da peça montada:** use `"cor"`, só com cores da paleta (`branco`, que é o padrão, `areia`, `terracota`, `verde` ou `marrom`). Ao entrar, a peça sempre fica em terracota.
- **Entrada:** `direita`, `esquerda`, `cima`, `baixo`, `frente` ou `tras`.
- **Parafusos por baixo (ex.: tampo):** use `"em"` na peça onde o parafuso entra e um zoom com `pitch` levemente negativo (-2 a -6), para a câmera ver por baixo sem atravessar o piso.
- **Peças viradas:** se a montagem real é feita de cabeça para baixo (comum em mesas), anime na posição final, de pé. É mais claro para o cliente. Diga na fixação de onde se parafusa ("por baixo, pela base").

Convenções: unidades em **mm**; x, y e z de cada peça são o canto inferior-esquerdo-de-trás dela; x cresce para a direita, y para cima (0 = chão), z para a frente (0 = parede). O caminho da logo é relativo ao arquivo da ficha. Uma etapa sem `parafusos` não faz zoom. Quando a etapa tem parafusos e cavilhas (ou parafusos de medidas diferentes), use uma letra para cada tipo, como no vídeo da fábrica: cada ponto recebe `"letra"` e a legenda lista as letras na ordem. Marque cada ponto no lugar exato em que a fixação entra, na face por onde o montador a coloca (a de cima ou a de baixo da peça). Se a peça tem um par igual ao lado, marque só uma e escreva "em cada" na legenda.

**Agradecimento à equipe de montagem.** Com `"agradecimento": {"rotulo": "À equipe de montagem", "titulo": "Obrigado", "texto": ["parágrafo 1", "parágrafo 2"]}` na ficha, entra uma tela marrom com moldura terracota (7,5 s) entre o "Pronto" e a logo final. Sem essa chave, a tela não aparece. Exemplo: `exemplos/donna.json`.

**Mesa virada.** Quando a fábrica monta o móvel de cabeça para baixo (tampo virado no chão, estrutura encaixada por cima), marque essas etapas com `"virado": true`. No início da primeira etapa virada, o conjunto já montado é erguido, girado 180° no eixo do comprimento e descido sobre as peças novas, que entram deitadas no chão. As etapas seguintes também ficam viradas, e no "Pronto" a peça é desvirada. As coordenadas das peças e dos parafusos continuam as da peça em pé: o player faz o giro sozinho. A `entrada` vale no mundo (use `frente` para o tampo deslizar pelo chão). Os parafusos ficam na face em que entram, que com a mesa virada fica para cima, então use `pitch` positivo no zoom. Exemplo: `exemplos/donna.json`, etapas 2 e 3.

### 3. Conferir as dependências
Precisa de Node 18+, Playwright com Chromium e ffmpeg:
```bash
node -e "require('playwright')" 2>/dev/null || npm i -g playwright   # e, se não houver navegador: npx playwright install chromium
which ffmpeg || (apt-get install -y ffmpeg || pip install imageio-ffmpeg)
```
Para desenhos DXF: `pip install ezdxf`.
Se o ffmpeg vier do `imageio-ffmpeg`, ponha o binário dele no PATH com o nome `ffmpeg`.

### 4. Conferir as peças e gerar a prévia
Primeiro, a prancha de conferência (seção "Fidelidade"), aprovada pelo usuário. Depois, a prévia da animação:
```bash
node <pasta-da-skill>/scripts/render.mjs ficha.json saida.mp4 --previa
```
Isso gera `saida_previa.png`, uma folha com os momentos-chave: abertura; entrada, zoom e fim de cada etapa; pronto; encerramento. **Abra a imagem e confira**:
- os nichos encaixam sem sobrepor e na ordem certa;
- os círculos dos parafusos caem sobre a peça certa no zoom (ajuste `x/y/z` ou `zoom`);
- os textos estão corretos (ortografia, medidas, letras A/B/C);
- nada importante sai do quadro (ajuste `vista.folga`, `camera.yaw` ou `camera.fov`).

Corrija a ficha e gere a prévia de novo até ficar certo. Ela leva poucos segundos.

### 5. Renderizar o vídeo
```bash
node <pasta-da-skill>/scripts/render.mjs ficha.json saida.mp4         # 4K vertical (2160x3840), 30 fps
node <pasta-da-skill>/scripts/render.mjs ficha.json saida_hd.mp4 --hd # Full HD (1080x1920), reduzido do 4K
```
Tudo é desenhado em escala 2, então o 4K sai nítido e o Full HD fica com as bordas suavizadas. Entregue as duas versões: o 4K para arquivo, site e YouTube, e o Full HD para WhatsApp e Instagram, que recomprimem arquivos grandes. Opções: `--fps 24`, `--qualidade 14` (CRF do x264; menor é melhor e mais pesado). Depois extraia 3 ou 4 quadros com ffmpeg para conferir e entregue o MP4 com `SendUserFile`, resumindo em poucas linhas (duração, etapas, o que foi aproximado).

## Visual (Manual da Marca Pollo Decor 2025)
Só as cores da paleta, mais branco. Não invente tons.

| Elemento | Cor |
|---|---|
| Fundo da cena e dos textos | branco |
| Cabeçalho e rodapé (faixas) | marrom `#5D4B3D`, com textos e logo em areia `#D3C3AA` e filete terracota `#B49D7D` sob o cabeçalho |
| Piso | areia `#D3C3AA` |
| Pilastra/parede | verde acinzentado `#868873` |
| Nicho entrando (destaque) | terracota `#B49D7D` |
| Nicho montado | branco |
| Arestas, marcadores de parafuso, títulos e texto | marrom `#5D4B3D` |
| Barra de progresso | terracota `#B49D7D` sobre filete areia |
| Encerramento | marrom `#5D4B3D`, moldura dupla terracota, logo e título em areia |

Os tons intermediários que aparecem nas faces do 3D vêm só da iluminação sobre essas cores.

- **Tipografia:** só Jost, nos arquivos oficiais da pasta do Manual da Marca (fonte variável normal e itálica em `assets/fonts`, com a licença `OFL.txt`). Rótulos ("ETAPA 1 DE 4", categoria, rodapé) em caixa alta espaçada; título da etapa em Regular; abertura e nome no encerramento em Light. Sem serifadas, sem itálico, sem emojis, sombras ou degradês.
- **Cabeçalho:** logo areia à esquerda; categoria e nome do produto em caixa alta espaçada à direita.
- **Rodapé:** site à esquerda e "MONTE VOCÊ MESMO" à direita.

**Logo:** a skill já traz a logo oficial, extraída das Pranchetas do Manual da Marca com a receita da skill `identidade-visual-pollo-decor` (PNG 2400x930, fundo transparente):
- `assets/logo_areia.png`: logo completa (POLLO + DECOR) em areia `#D3C3AA`, da **Prancheta 2**. É a usada no vídeo, no cabeçalho e no encerramento, ambos marrons.
- `assets/logo_marrom.png`: logo completa em marrom `#5D4B3D`, da **Prancheta 1**. Use se algum dia a logo for sobre fundo claro.

Não troque, redesenhe nem redigite a logo. Respeite o respiro mínimo, cerca de 1/4 da altura da logo. Se esses arquivos sumirem, o script avisa e cai numa versão tipográfica provisória: nesse caso, peça as Pranchetas e extraia de novo.

## Arquivos
- `scripts/analisar_video.py`: prepara um vídeo anexado para leitura (folhas de contato com tempo, quadros cheios, áudio e transcrição opcional). Precisa só de ffmpeg; `faster-whisper` é opcional.
- `scripts/render.mjs`: sobe um servidor local, abre o `player.html` no Chromium, tira cada quadro e monta o MP4 com o ffmpeg. Também gera a prévia (`--previa`), um quadro isolado (`--quadro T`) e a prancha de conferência (`--conferencia`).
- `scripts/malha_para_obj.py`: monta o OBJ da ficha a partir das malhas tiradas de um .skp pelo conector SketchUp (roteiro em `references/sketchup.md`).
- `exemplos/donna.obj`: a Mesa Donna convertida do bloco 3D oficial (pés, base e tampo), usada por `exemplos/donna.json`.
- `scripts/dxf_para_perfil.py`: converte o desenho de corte (DXF) de uma peça em `pontos` e `furos` para a ficha, com SVG de conferência. Precisa de `ezdxf`.
- `assets/addons/`: carregadores do Three.js r170 para GLB/GLTF, OBJ, STL e SVG (MIT).
- `scripts/player.html`: a cena 3D, a linha do tempo e os textos. Ajuste aqui as durações (`montarTimeline`), as cores (`COR`) ou o layout (CSS).
- `assets/`: Three.js r170 (licença MIT em `three-LICENSE.txt`) a fonte Jost oficial do Manual da Marca (variável, com `OFL.txt`; a licença exige que o arquivo acompanhe a fonte), embutida para funcionar sem internet, e as logos oficiais `logo_areia.png` e `logo_marrom.png`.
- `exemplos/ventrone.json`: a ficha da Estante Ventrone (as divisões internas e as posições dos parafusos são aproximadas a partir do vídeo).
- `exemplos/donna.json`: a ficha da Mesa de Jantar Donna, extraída de uma filmagem real da montagem (fixações lidas do vídeo; medidas proporcionais, a confirmar).
