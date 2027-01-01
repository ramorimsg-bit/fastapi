const test = require('node:test');
const assert = require('node:assert');
const { cantar, MELODIAS } = require('./canto.js');
const { acompanhar } = require('./ambiente.js');
const { TAXA, ouvir, ruidos } = require('./ouvir.js');

// montar(v, a, r): v = voz, a = acompanhamento, r = ruídos.
const testarTom = (cenario, montar) => test(`acerta o tom: ${cenario}`, () => {
  const erros = [];
  Object.entries(MELODIAS).forEach(([nome, m], j) => {
    for (let t = j % 3; t < 12; t += 3) {
      const tonica = 52 + t, altura = tonica + 0.1 * (t % 4); // conjunto até 30 cents fora do padrão
      const v = cantar(m, altura, TAXA);
      const r = ouvir(montar(v, acompanhar(m, altura, TAXA), ruidos(v.length)));
      const [melhor] = r.tons;
      if (!r.suficiente || melhor.tonica !== tonica % 12 || (melhor.modo === 'menor') !== !!m.menor)
        erros.push(`${nome} ${tonica % 12}: ${melhor.nome} suf=${r.suficiente} p=${melhor.pontos.toFixed(2)} af=${r.afinacao.toFixed(2)} s=${r.total.toFixed(1)}`);
    }
  });
  assert.deepEqual(erros, []);
});

module.exports = { testarTom };
