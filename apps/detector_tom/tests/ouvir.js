// Passa um áudio pela mesma análise que a página usa.
const fs = require('node:fs');
const path = require('node:path');
const { sorteio, RUIDOS, espectro } = require('./ambiente.js');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const codigo = html.match(/<script id="analise">([\s\S]*?)<\/script>/)[1];
const { acharPicos, notasSustentadas, analisarTom, PASSO } =
  new Function(codigo + ';return {acharPicos,notasSustentadas,analisarTom,PASSO}')();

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

const ruidos = n => Object.fromEntries(Object.entries(RUIDOS).map(([nome, f], i) => [nome, f(n, TAXA, sorteio(40 + i))]));
const zumbido = n => Float32Array.from({ length: n }, (_, i) =>
  [1, 2, 3, 4, 5].reduce((s, h) => s + Math.sin(2 * Math.PI * 60 * h * i / TAXA) / h, 0));

module.exports = { TAXA, ouvir, ruidos, zumbido };
