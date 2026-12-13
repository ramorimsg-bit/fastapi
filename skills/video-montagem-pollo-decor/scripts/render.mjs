#!/usr/bin/env node
// Gera o video de montagem Pollo Decor a partir de uma ficha JSON.
// Uso:
//   node render.mjs ficha.json saida.mp4            -> video completo em 4K vertical (2160x3840, 30 fps)
//   node render.mjs ficha.json saida.mp4 --hd       -> Full HD (1080x1920), reduzido do 4K (bordas mais limpas)
//   node render.mjs ficha.json saida.mp4 --previa   -> so a folha de previa (PNG) com os momentos-chave
//   node render.mjs ficha.json saida.mp4 --quadro 22  -> so o quadro do segundo 22, em PNG grande (para conferir a modelagem)
//   node render.mjs ficha.json saida.mp4 --conferencia [--foto real.jpg] [--angulo -40,24] [--so pe1,pe2]
//        -> prancha de conferencia: frente, lado, topo e perspectiva do produto montado (+ foto real ao lado)
//   opcoes: --fps 30   --qualidade 14 (CRF do x264; menor = melhor)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({chromium} = require('playwright')); }
catch { ({chromium} = await import('playwright')); }

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const COM_VALOR = ['--fps', '--qualidade', '--quadro', '--foto', '--angulo', '--so'];
const [fichaArq, saida] = args.filter((a, i) => !a.startsWith('--') && !COM_VALOR.includes(args[i - 1]));
if (!fichaArq || !saida) { console.error('uso: node render.mjs ficha.json saida.mp4 [--previa] [--fps 30]'); process.exit(1); }
const PREVIA = args.includes('--previa');
const QUADRO = opt('--quadro', null);
const CONFERENCIA = args.includes('--conferencia');
const FPS = Number(opt('--fps', 30));
const CRF = String(opt('--qualidade', 14));
const HD = args.includes('--hd');   // padrao: 4K; tudo e desenhado em escala 2 (2160x3840)

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fichaDir = path.dirname(path.resolve(fichaArq));
const spec = JSON.parse(fs.readFileSync(fichaArq, 'utf8'));

// imagens locais (logo) viram data URL
const MIME = {'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
function dataUrl(p) {
  if (!p || /^(data:|https?:)/.test(p)) return p;
  const abs = path.isAbsolute(p) ? p : path.join(fichaDir, p);
  if (!fs.existsSync(abs)) { console.warn('AVISO: imagem nao encontrada:', abs); return null; }
  return `data:${MIME[path.extname(abs).toLowerCase()] || 'image/png'};base64,${fs.readFileSync(abs).toString('base64')}`;
}
const LOGO_PADRAO = path.join(SKILL, 'assets', 'logo_areia.png');
spec.logo = dataUrl(spec.logo || (fs.existsSync(LOGO_PADRAO) ? LOGO_PADRAO : null));
if (!spec.logo) console.warn('AVISO: sem logo oficial; usando logo tipografica provisoria');

// arquivos reais das pecas (modelo 3D do projeto, SVG de corte): servidos em /arq/
const arquivos = [];
for (const p of (spec.pecas || [])) {
  const rel = p.tipo === 'modelo' ? p.arquivo : p.svg;
  if (!rel) continue;
  const abs = path.isAbsolute(rel) ? rel : path.join(fichaDir, rel);
  if (!fs.existsSync(abs)) { console.error(`ERRO: arquivo da peca "${p.id}" nao encontrado: ${abs}`); process.exit(1); }
  let i = arquivos.indexOf(abs); if (i < 0) { arquivos.push(abs); i = arquivos.length - 1; }
  p._url = `/arq/${i}${path.extname(abs).toLowerCase()}`;
}

// servidor local (modulos ES nao carregam via file://)
const TIPOS = {'.html':'text/html','.js':'text/javascript','.woff2':'font/woff2','.ttf':'font/ttf','.png':'image/png'};
const srv = http.createServer((req, res) => {
  const rota = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const m = rota.match(/^\/arq\/(\d+)\./);
  const f = m ? arquivos[Number(m[1])] : path.join(SKILL, rota);
  if (!f || (!m && !f.startsWith(SKILL)) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {'content-type': TIPOS[path.extname(f)] || 'application/octet-stream'});
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/scripts/player.html`;

const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1080, height: 1920}, deviceScaleFactor: 2});
page.on('pageerror', e => console.error('ERRO NA PAGINA:', e.message));
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver')) console.error('console:', m.text()); });
await page.goto(url);
await page.waitForFunction(() => window.__pronto === true);
const info = await page.evaluate(s => window.__preparar(s), spec);
console.log(`duracao: ${info.duracao.toFixed(1)} s`);
for (const m of info.marcos) console.log(`  ${m.tipo}${m.i !== undefined ? ' ' + (m.i + 1) : ''}: ${m.a.toFixed(1)}s - ${m.b.toFixed(1)}s`);

async function foto(t) {
  await page.evaluate(t => window.__quadro(t), t);
  return page.screenshot({type: 'png'});
}

function ffmpeg(argv) {
  const p = spawn('ffmpeg', ['-v', 'error', '-y', ...argv], {stdio: ['pipe', 'inherit', 'inherit']});
  const fim = new Promise((ok, erro) => p.on('close', c => c === 0 ? ok() : erro(new Error('ffmpeg saiu com ' + c))));
  return {p, fim};
}
const escrever = (p, buf) => new Promise(r => p.stdin.write(buf) ? r() : p.stdin.once('drain', r));

if (CONFERENCIA) {
  // prancha de conferencia: 4 vistas do produto montado, com medidas totais; foto real opcional
  const so = opt('--so', null)?.split(',');
  const [yaw, pitch] = (opt('--angulo', null) || `${spec.camera?.yaw ?? 26},${spec.camera?.pitch ?? 14}`).split(',').map(Number);
  const clip = {x: 0, y: 340, width: 1080, height: 1010};
  const base = saida.replace(/\.mp4$/i, '');
  const vistas = [['frente', 'FRENTE'], ['lado', 'LATERAL DIREITA'], ['topo', 'VISTA DE CIMA'], ['perspectiva', `PERSPECTIVA (${yaw}°, ${pitch}°)`]];
  let med;
  const pngs = [];
  for (const [tipo] of vistas) {
    med = await page.evaluate(o => window.__vista(o), {tipo, yaw, pitch, so});
    const f = `${base}_vista_${tipo}.png`;
    fs.writeFileSync(f, await page.screenshot({type: 'png', clip}));
    pngs.push(f);
  }
  const fonte = path.join(SKILL, 'assets', 'fonts', 'Jost-VariableFont_wght.ttf').replace(/:/g, '\\:');
  const rot = (i, txt) => `[${i}:v]scale=720:-1,pad=720:720:0:(oh-ih)/2+40:white,drawtext=fontfile='${fonte}':text='${txt}':x=24:y=18:fontsize=26:fontcolor=0x5D4B3D[v${i}]`;
  const entradas = pngs.flatMap(f => ['-i', f]);
  let filtro = vistas.map(([, t], i) => rot(i, t)).join(';');
  let n = 4;
  const foto = opt('--foto', null);
  if (foto) {
    entradas.push('-i', foto);
    filtro += `;[4:v]scale=-1:1440,pad=iw+20:1440:20:0:white[vf]`;
  }
  const medTxt = `MEDIDAS DO MODELO  ${med.largura} x ${med.profundidade} x ${med.altura} mm (L x P x A)`;
  filtro += `;[v0][v1]hstack[t];[v2][v3]hstack[b];[t][b]vstack[g]` + (foto ? `;[g][vf]hstack[h]` : '') +
            `;[${foto ? 'h' : 'g'}]pad=iw:ih+70:0:0:white,drawtext=fontfile='${fonte}':text='${medTxt}':x=24:y=h-52:fontsize=30:fontcolor=0x5D4B3D[out]`;
  const out = `${base}_conferencia.png`;
  await new Promise((ok, erro) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', ...entradas, '-filter_complex', filtro, '-map', '[out]', '-frames:v', '1', out], {stdio: 'inherit'});
    p.on('close', c => c === 0 ? ok() : erro(new Error('ffmpeg falhou na prancha')));
  });
  pngs.forEach(f => fs.unlinkSync(f));
  console.log('conferencia:', out, '|', medTxt);
} else if (QUADRO !== null) {
  const out = saida.replace(/\.mp4$/i, '') + `_quadro_${QUADRO}.png`;
  fs.writeFileSync(out, await foto(Number(QUADRO)));
  console.log('quadro:', out);
} else if (PREVIA) {
  // momentos-chave: abertura, e em cada etapa: entrada, zoom nos parafusos, final; pronto; encerramento
  const ts = [];
  for (const m of info.marcos) {
    const d = m.b - m.a;
    if (m.tipo === 'etapa') ts.push(m.a + 1.0, m.a + d * 0.5, m.b - 0.05);
    else ts.push(m.a + d * 0.6);
  }
  const col = 6, lin = Math.ceil(ts.length / col);
  const out = saida.replace(/\.mp4$/i, '') + '_previa.png';
  const {p, fim} = ffmpeg(['-f', 'image2pipe', '-framerate', '1', '-i', '-', '-vf', `scale=360:-1,tile=${col}x${lin}:padding=8:color=white`, '-frames:v', '1', out]);
  for (const t of ts) await escrever(p, await foto(t));
  p.stdin.end(); await fim;
  console.log('previa:', out, '| tempos:', ts.map(t => t.toFixed(1)).join(', '));
} else {
  const total = Math.round(info.duracao * FPS);
  const {p, fim} = ffmpeg(['-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    ...(HD ? ['-vf', 'scale=1080:1920:flags=lanczos'] : []),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', CRF, '-preset', 'slow', '-tune', 'animation',
    '-profile:v', 'high', '-level', HD ? '4.2' : '5.2', '-movflags', '+faststart', saida]);
  const t0 = Date.now();
  for (let f = 0; f < total; f++) {
    await escrever(p, await foto(f / FPS));
    if (f % FPS === 0) process.stdout.write(`\r  quadro ${f}/${total}`);
  }
  p.stdin.end(); await fim;
  console.log(`\nvideo: ${saida} (${total} quadros, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
await browser.close();
srv.close();
