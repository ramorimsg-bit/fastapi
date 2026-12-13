#!/usr/bin/env python3
"""Prepara um video de referencia para Claude extrair as informacoes de montagem.

Uso:
    python3 analisar_video.py VIDEO [PASTA_SAIDA] [--intervalo 1.0] [--sem-transcricao]

Gera em PASTA_SAIDA (padrao: analise_<nome-do-video>/):
    LEIA-ME.md          resumo: duracao, resolucao, audio, lista de arquivos e tempos
    folhas/folha_NN.png folhas de contato (12 quadros cada, com o tempo escrito em cada quadro)
    quadros/t_SSS.s.png quadros em resolucao cheia nas mudancas de cena (para ler textos e medidas)
    audio.wav           audio em 16 kHz mono (se o video tiver audio)
    transcricao.txt     fala transcrita com tempos (se houver audio e faster-whisper/whisper instalado)

So usa ffmpeg/ffprobe (obrigatorios) e, opcionalmente, faster-whisper ou openai-whisper.
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
FONTE = os.path.join(AQUI, '..', 'assets', 'fonts', 'Jost-VariableFont_wght.ttf')


def rodar(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def sondar(video):
    r = rodar(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', video])
    if r.returncode != 0:
        sys.exit('ffprobe nao conseguiu ler o video: ' + r.stderr.strip())
    d = json.loads(r.stdout)
    v = next((s for s in d['streams'] if s['codec_type'] == 'video'), None)
    if not v:
        sys.exit('o arquivo nao tem faixa de video')
    a = next((s for s in d['streams'] if s['codec_type'] == 'audio'), None)
    dur = float(d['format'].get('duration') or v.get('duration') or 0)
    w, h = int(v['width']), int(v['height'])
    rot = 0
    for sd in v.get('side_data_list', []) or []:
        if 'rotation' in sd:
            rot = int(sd['rotation'])
    if abs(rot) in (90, 270):
        w, h = h, w
    num, den = (v.get('avg_frame_rate') or '0/1').split('/')
    fps = float(num) / float(den) if float(den) else 0
    return {'duracao': dur, 'largura': w, 'altura': h, 'fps': fps, 'audio': a is not None}


def mudancas_de_cena(video, limiar=0.25, maximo=40):
    """Tempos (s) em que a imagem muda bastante: bons pontos para ler textos de cada etapa."""
    r = rodar(['ffmpeg', '-hide_banner', '-i', video, '-vf', f"select='gt(scene,{limiar})',showinfo", '-f', 'null', '-'])
    ts = [float(m) for m in re.findall(r'pts_time:([0-9.]+)', r.stderr)]
    # descarta mudancas muito proximas (transicoes de varios quadros)
    out = []
    for t in ts:
        if not out or t - out[-1] > 0.8:
            out.append(t)
    if len(out) > maximo:
        passo = len(out) / maximo
        out = [out[int(i * passo)] for i in range(maximo)]
    return out


def texto_tempo(t):
    return f'{int(t // 60)}:{t % 60:04.1f}'


def extrair_quadro(video, t, destino, largura=None):
    vf = [] if not largura else [f'scale={largura}:-2']
    cmd = ['ffmpeg', '-v', 'error', '-y', '-ss', f'{t:.3f}', '-i', video, '-frames:v', '1']
    if vf:
        cmd += ['-vf', ','.join(vf)]
    rodar(cmd + [destino])
    return os.path.exists(destino)


def folhas_de_contato(video, info, pasta, intervalo):
    """Folhas 4x3 com um quadro a cada `intervalo` s e o tempo escrito no canto."""
    dur = info['duracao']
    n = max(1, min(240, int(math.ceil(dur / intervalo))))
    intervalo = dur / n
    os.makedirs(pasta, exist_ok=True)
    tmp = os.path.join(pasta, '_tmp')
    os.makedirs(tmp, exist_ok=True)
    larg = 360 if info['altura'] >= info['largura'] else 480
    fonte = os.path.abspath(FONTE).replace(':', r'\:')
    tempos = []
    for i in range(n):
        t = min(dur - 0.05, (i + 0.5) * intervalo)
        tempos.append(t)
        rotulo = texto_tempo(t).replace(':', r'\:')
        draw = (f"drawtext=fontfile='{fonte}':text='{rotulo}':x=8:y=8:fontsize=26:"
                f"fontcolor=white:box=1:boxcolor=0x5D4B3D@0.85:boxborderw=6")
        rodar(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t:.3f}', '-i', video, '-frames:v', '1',
               '-vf', f'scale={larg}:-2,{draw}', os.path.join(tmp, f'{i:04d}.png')])
    folhas = []
    for k in range(0, n, 12):
        saida = os.path.join(pasta, f'folha_{k // 12 + 1:02d}.png')
        qtd = min(12, n - k)
        linhas = math.ceil(qtd / 4)
        rodar(['ffmpeg', '-v', 'error', '-y', '-start_number', str(k), '-i', os.path.join(tmp, '%04d.png'),
               '-frames:v', '1', '-vf', f'tile=4x{linhas}:padding=6:color=white', saida])
        folhas.append((saida, tempos[k], tempos[k + qtd - 1]))
    shutil.rmtree(tmp, ignore_errors=True)
    return folhas, intervalo


def transcrever(wav, destino):
    """Tenta faster-whisper, depois openai-whisper. Retorna mensagem de status."""
    try:
        from faster_whisper import WhisperModel  # type: ignore
        modelo = WhisperModel(os.environ.get('WHISPER_MODELO', 'small'), device='cpu', compute_type='int8')
        segs, _ = modelo.transcribe(wav, language='pt', vad_filter=True)
        linhas = [f'[{texto_tempo(s.start)} - {texto_tempo(s.end)}] {s.text.strip()}' for s in segs]
    except ImportError:
        try:
            import whisper  # type: ignore
            modelo = whisper.load_model(os.environ.get('WHISPER_MODELO', 'small'))
            r = modelo.transcribe(wav, language='pt')
            linhas = [f'[{texto_tempo(s["start"])} - {texto_tempo(s["end"])}] {s["text"].strip()}' for s in r['segments']]
        except ImportError:
            return ('sem transcricao: instale com `pip install faster-whisper` e rode de novo '
                    '(ou ouca/peca ao usuario o que e dito no video)')
    except Exception as e:  # modelo nao baixou (sem internet), etc.
        return f'sem transcricao: falhou ({e.__class__.__name__}: {e})'
    with open(destino, 'w', encoding='utf-8') as f:
        f.write('\n'.join(linhas) + '\n')
    return f'transcricao.txt ({len(linhas)} trechos)' if linhas else 'audio sem fala detectada'


def main():
    args = sys.argv[1:]
    if not args or args[0] in ('-h', '--help'):
        print(__doc__)
        sys.exit(0)
    intervalo = 1.0
    if '--intervalo' in args:
        i = args.index('--intervalo')
        intervalo = float(args[i + 1])
        del args[i:i + 2]
    sem_transc = '--sem-transcricao' in args
    args = [a for a in args if a != '--sem-transcricao']
    video = os.path.abspath(args[0])
    nome = re.sub(r'[^\w-]+', '_', os.path.splitext(os.path.basename(video))[0])[:40]
    pasta = os.path.abspath(args[1] if len(args) > 1 else f'analise_{nome}')
    os.makedirs(pasta, exist_ok=True)

    info = sondar(video)
    folhas, passo = folhas_de_contato(video, info, os.path.join(pasta, 'folhas'), intervalo)

    qdir = os.path.join(pasta, 'quadros')
    os.makedirs(qdir, exist_ok=True)
    cenas = mudancas_de_cena(video)
    # cortes de cena + quadros regulares (animacoes tem transicoes suaves que a deteccao de cena nao pega)
    dur = info['duracao']
    passo_cheio = max(2.0, dur / 30)
    candidatos = [0.3, max(0, dur - 0.5)] + [min(dur - 0.1, t + 0.6) for t in cenas]
    candidatos += [k * passo_cheio for k in range(1, int(dur / passo_cheio) + 1) if k * passo_cheio < dur - 0.3]
    pontos = []
    for t in sorted(candidatos):
        if not pontos or t - pontos[-1] > 0.8:
            pontos.append(t)
    quadros = []
    for t in pontos:
        arq = os.path.join(qdir, f't_{t:06.1f}.png')
        if extrair_quadro(video, t, arq, largura=1080 if info['largura'] > 1080 else None):
            quadros.append((arq, t))

    status_audio = 'sem audio'
    if info['audio']:
        wav = os.path.join(pasta, 'audio.wav')
        rodar(['ffmpeg', '-v', 'error', '-y', '-i', video, '-vn', '-ac', '1', '-ar', '16000', wav])
        status_audio = 'audio.wav extraido; ' + ('transcricao pulada (--sem-transcricao)' if sem_transc
                                                  else transcrever(wav, os.path.join(pasta, 'transcricao.txt')))

    with open(os.path.join(pasta, 'LEIA-ME.md'), 'w', encoding='utf-8') as f:
        f.write(f'# Analise de {os.path.basename(video)}\n\n')
        f.write(f'- Duracao: {info["duracao"]:.1f} s | {info["largura"]}x{info["altura"]} | {info["fps"]:.0f} fps\n')
        f.write(f'- Audio: {status_audio}\n')
        f.write(f'- Mudancas de cena: {", ".join(texto_tempo(t) for t in cenas) or "nenhuma detectada"}\n\n')
        f.write(f'## Folhas de contato (1 quadro a cada {passo:.1f} s; tempo no canto de cada quadro)\n')
        for arq, a, b in folhas:
            f.write(f'- {os.path.relpath(arq, pasta)}: {texto_tempo(a)} a {texto_tempo(b)}\n')
        f.write(f'\n## Quadros em resolucao cheia (inicio, fim, mudancas de cena e 1 a cada {passo_cheio:.1f} s)\n')
        for arq, t in quadros:
            f.write(f'- {os.path.relpath(arq, pasta)}: {texto_tempo(t)}\n')
        f.write('\nProximo passo: olhar TODAS as folhas, ler os quadros cheios para textos e medidas, '
                'ler a transcricao (se houver) e preencher a ficha conforme o SKILL.md.\n')

    print(open(os.path.join(pasta, 'LEIA-ME.md'), encoding='utf-8').read())
    print('pasta:', pasta)


if __name__ == '__main__':
    main()
