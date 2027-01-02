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
      const { tom } = ouvir(montar(v, acompanhar(m, altura, TAXA), ruidos(v.length))).at(-1);
      if (tom?.tonica !== tonica % 12 || (tom.modo === 'menor') !== !!m.menor) erros.push(`${nome} ${tonica % 12}: ${tom?.nome}`);
    }
  });
  assert.deepEqual(erros, []);
});

module.exports = { testarTom };
