// Banda tocada numa caixa de som pequena: sem graves, com eco e notas que não são do acorde.
const test = require('node:test');
const assert = require('node:assert');
const { cantar } = require('./canto.js');
const { sorteio, misturar, RUIDOS } = require('./ambiente.js');
const { TAXA, ouvir } = require('./ouvir.js');
const HINOS = require('./hinos.js');

function nota(x, midi, inicio, dur, volume) {
  const f = 440 * 2 ** ((midi - 69) / 12), i0 = Math.round(inicio * TAXA);
  for (let i = i0; i < Math.min(x.length, i0 + dur * TAXA); i++) {
    const t = (i - i0) / TAXA;
    for (let h = 1; h <= 6; h++) x[i] += volume * Math.exp(-t * 0.3) / h ** 1.2 * Math.sin(2 * Math.PI * f * h * t + h) * Math.min(1, t / 0.03, (dur - t) / 0.1);
  }
}

// Corta abaixo de 200 Hz, como um alto-falante pequeno.
function semGraves(x) {
  const a = 1 / (1 + 2 * Math.PI * 200 / TAXA);
  for (let vez = 0; vez < 2; vez++) {
    const y = new Float32Array(x.length);
    for (let i = 1; i < x.length; i++) y[i] = a * (y[i - 1] + x[i] - x[i - 1]);
    x = y;
  }
  return x;
}

test('acordes: banda em caixa de som pequena, com eco', t => {
  let certos = 0, total = 0;
  ['Parabéns a você', 'Brilha, brilha, estrelinha', 'Quão bondoso amigo é Cristo', 'Amazing Grace', 'Jingle bells'].forEach((musica, j) => {
    const tempo = 60 / 72, tonica = 45 + j * 5 % 12, r = sorteio(70 + j), harmonia = [];
    const x = new Float32Array(HINOS[musica].acordes.reduce((s, [, , d]) => s + d, 0) * tempo * TAXA), baixo = new Float32Array(x.length), cor = new Float32Array(x.length);
    let b = 0;
    for (const [g, menor, tempos] of HINOS[musica].acordes) {
      const raiz = (tonica + g) % 12, inicio = b * tempo, dur = tempos * tempo;
      harmonia.push({ inicio, raiz, tipo: menor ? 'menor' : 'maior' });
      for (let i = 0; i < tempos; i++) nota(baixo, 28 + (raiz + 8) % 12, inicio + i * tempo, tempo, 0.24);
      for (const n of [0, menor ? 3 : 4, 7]) for (const oitava of [48, 60]) nota(x, oitava + (raiz + n) % 12, inicio, dur, 0.05);
      // Sétima ou nona, e uma nota parada que atravessa os acordes.
      nota(cor, 60 + (raiz + (menor ? 10 : 2)) % 12, inicio, dur, 0.06);
      for (const n of [67, 72]) nota(cor, n + tonica % 12, inicio, dur, 0.03);
      b += tempos;
    }
    const voz = cantar({ notas: HINOS[musica].notas.map(([g, d]) => [g, d * tempo * 110 / 60]) }, tonica, TAXA).subarray(0, x.length);
    const tudo = misturar([[x, 0], [baixo, -2], [voz, 0], [cor, -4], [RUIDOS.palmas(x.length, TAXA, r), 0]]), eco = Float32Array.from(tudo);
    for (let k = 0; k < 40; k++) {
      const atraso = Math.round((0.01 + 0.6 * r()) * TAXA), ganho = (r() < 0.5 ? -0.2 : 0.2) * Math.exp(-3.5 * atraso / TAXA);
      for (let i = atraso; i < x.length; i++) eco[i] += ganho * tudo[i - atraso];
    }
    for (const { segundo, acorde } of ouvir(semGraves(eco))) {
      const certo = harmonia.filter(h => h.inicio <= segundo).at(-1);
      if (!acorde || segundo - certo.inicio < 1) continue;
      total++;
      certos += acorde.raiz === certo.raiz && acorde.tipo === certo.tipo;
    }
  });
  t.diagnostic((certos / total).toFixed(2));
  assert.ok(certos / total >= 0.93, `${(100 * certos / total).toFixed(0)}% certos`);
});
