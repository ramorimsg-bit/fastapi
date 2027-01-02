// Passa um áudio pela mesma análise que a página usa.
const fs = require('node:fs');
const path = require('node:path');
const { sorteio, RUIDOS, espectro } = require('./ambiente.js');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const codigo = html.match(/<script id="analise">([\s\S]*?)<\/script>/)[1];
const { acharPicos, notasSustentadas, semZumbido, analisarTom, seguirAcordes, PASSO } =
  new Function(codigo + ';return {acharPicos,notasSustentadas,semZumbido,analisarTom,seguirAcordes,PASSO}')();

const TAXA = 24000, N = 8192;
function ouvir(x) {
  const amostras = [];
  let anteriores = [], leitura = 0;
  for (let i = 0; i + N <= x.length; i += TAXA * PASSO) {
    const picos = acharPicos(espectro(x, i, N), TAXA / N);
    amostras.push(...notasSustentadas(picos, anteriores, leitura++));
    anteriores = picos;
  }
  return analisarTom(amostras);
}

// Acorde mostrado a cada leitura: [segundo, acorde], depois que o tom aparece.
function ouvirAcordes(x) {
  const seguir = seguirAcordes(), saida = [];
  let amostras = [], anteriores = [], leitura = 0, tom = null, desvio = 0;
  for (let i = 0; i + N <= x.length; i += TAXA * PASSO) {
    const picos = acharPicos(espectro(x, i, N), TAXA / N);
    amostras.push(...notasSustentadas(picos, anteriores, ++leitura));
    anteriores = picos;
    if (tom) saida.push([(i + N) / TAXA, seguir(semZumbido(amostras).filter(a => a.leitura === leitura), tom, desvio)]);
    if (leitura % 3) continue;
    const r = analisarTom(amostras);
    desvio = r.desvio;
    if (r.suficiente) tom = r.tons[0];
  }
  return saida;
}

const ruidos = n => Object.fromEntries(Object.entries(RUIDOS).map(([nome, f], i) => [nome, f(n, TAXA, sorteio(40 + i))]));
const zumbido = n => Float32Array.from({ length: n }, (_, i) =>
  [1, 2, 3, 4, 5].reduce((s, h) => s + Math.sin(2 * Math.PI * 60 * h * i / TAXA) / h, 0));

module.exports = { TAXA, ouvir, ouvirAcordes, ruidos, zumbido };
