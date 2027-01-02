const test = require('node:test');
const assert = require('node:assert');
const { cantar } = require('./canto.js');
const { bater, misturar } = require('./ambiente.js');
const { TAXA, ouvirAcordes, ruidos } = require('./ouvir.js');
const HINOS = require('./hinos.js');

// Parte do tempo com o acorde certo, a partir de 1 s depois de cada troca.
function medir(montar) {
  let certos = 0, total = 0, soVoz = 0;
  Object.values(HINOS).forEach((hino, j) => {
    const lento = j % 2 ? 1.4 : 1, tempo = 60 / 110 * lento, tonica = 47 + j * 3, altura = tonica + 0.1 * (j % 4);
    const voz = cantar({ notas: hino.notas.map(([g, d]) => [g, d * lento]) }, altura, TAXA);
    const inst = new Float32Array(voz.length), trocas = [];
    let t = 0;
    for (const [g, menor, tempos] of hino.acordes) {
      trocas.push([t * tempo, (tonica + g) % 12, menor ? 'menor' : 'maior']);
      for (let i = 0; i < tempos; i++) bater(inst, [g, g + (menor ? 3 : 4), g + 7], altura, (t + i) * tempo * TAXA, tempo * TAXA, TAXA);
      t += tempos;
    }
    for (const [s, a] of ouvirAcordes(montar(voz, inst, ruidos(voz.length)))) {
      const [inicio, raiz, tipo] = trocas.filter(x => x[0] <= s).at(-1);
      if (s - inicio < 1) continue;
      total++;
      certos += a.raiz === raiz && a.tipo === tipo;
      soVoz += a.soVoz;
    }
  });
  return { certos: certos / total, soVoz: soVoz / total };
}
const conferir = (nome, montar, minimo, vozEsperada) => test(`acordes: ${nome}`, t => {
  const r = medir(montar);
  t.diagnostic(`certos ${(100 * r.certos).toFixed(0)}%, tratado como só voz ${(100 * r.soVoz).toFixed(0)}%`);
  assert.ok(r.certos >= minimo, `certos: ${r.certos}`);
  assert.ok(vozEsperada ? r.soVoz > 0.7 : r.soVoz < 0.2, `só voz: ${r.soVoz}`);
});

conferir('voz e instrumento', (v, a) => misturar([[v, 0], [a, 0]]), 0.95, false);
conferir('voz, instrumento e barulho', (v, a, r) => misturar([[v, 0], [a, 3], [r.conversa, 2], [r.chiado, 0], [r.palmas, 2]]), 0.9, false);
// Só com voz há mais de um acorde possível; aqui se exige só que a sugestão valha mais que o acaso.
conferir('só voz', v => v, 0.5, true);
