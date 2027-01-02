const test = require('node:test');
const assert = require('node:assert');
const { cantar } = require('./canto.js');
const { sorteio, bater, misturar } = require('./ambiente.js');
const { TAXA, ouvir, ruidos } = require('./ouvir.js');
const HINOS = require('./hinos.js');

const mediana = v => v.sort((a, b) => a - b)[v.length >> 1];

// Mede, em todas as músicas: acertos a partir de 1 s depois de cada troca, e quando sai o 1º acorde.
// A voz desafina até 35 centésimos de semitom em cada nota.
function testarAcordes(nome, montar, { certos, primeiro, soVoz }) {
  test(`acordes: ${nome}`, t => {
    let ok = 0, total = 0, comoVoz = 0, mudos = 0;
    const primeiros = [], atrasos = [];
    Object.values(HINOS).forEach((hino, j) => {
      const r = sorteio(500 + 7 * j), lento = j % 2 ? 1.45 : 1.05, tempo = 60 / 110 * lento;
      const tonica = 46 + j * 5 % 14, altura = tonica + 0.1 * (j % 4);
      const voz = cantar({ notas: hino.notas.map(([g, d]) => [g + 0.7 * (r() - 0.5), d * lento]) }, altura, TAXA);
      const inst = new Float32Array(voz.length), trocas = [];
      let b = 0;
      for (const [g, menor, tempos] of hino.acordes) {
        trocas.push({ inicio: b * tempo, raiz: (tonica + g) % 12, tipo: menor ? 'menor' : 'maior' });
        for (let i = 0; i < tempos; i++) bater(inst, [g, g + (menor ? 3 : 4), g + 7], altura, (b + i) * tempo * TAXA, tempo * TAXA, TAXA);
        b += tempos;
      }
      const saida = ouvir(montar(voz, inst, ruidos(voz.length)));
      const inicio = saida.find(s => s.acorde)?.segundo;
      if (!inicio) return mudos++;
      primeiros.push(inicio);
      for (const { segundo, acorde, soVoz: v } of saida) {
        if (segundo < inicio) continue;
        const certo = trocas.filter(x => x.inicio <= segundo).at(-1);
        const bateu = acorde?.raiz === certo.raiz && acorde.tipo === certo.tipo;
        if (bateu && !certo.visto && certo.inicio > inicio) { certo.visto = true; atrasos.push(segundo - certo.inicio); }
        if (segundo - certo.inicio < 1) continue;
        total++; ok += bateu; comoVoz += v;
      }
    });
    const medido = { certos: ok / total, primeiro: mediana(primeiros), atraso: mediana(atrasos), soVoz: comoVoz / total, mudos };
    t.diagnostic(JSON.stringify(medido));
    assert.equal(mudos, 0);
    assert.ok(medido.certos >= certos && medido.primeiro <= primeiro, JSON.stringify(medido));
    assert.ok(soVoz ? medido.soVoz > 0.9 : medido.soVoz < 0.1, JSON.stringify(medido));
  });
}
module.exports = { testarAcordes, misturar };
