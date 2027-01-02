const test = require('node:test');
const assert = require('node:assert');
const { cantar, MELODIAS } = require('./canto.js');
const { sorteio, acompanhar, pregar, misturar } = require('./ambiente.js');
const { TAXA, ouvir } = require('./ouvir.js');

const musica = MELODIAS['Ode à alegria'], altura = 55;
const voz = cantar(musica, altura, TAXA), juntos = misturar([[voz, 0], [acompanhar(musica, altura, TAXA), 0]]);
for (const [nome, x] of Object.entries({ 'só voz': voz, 'voz e instrumento': juntos }))
  test(`o acorde some quando começa a pregação: ${nome}`, t => {
    for (let s = 1; s <= 4; s++) {
      const fim = x.length / TAXA, tudo = new Float32Array(x.length + 20 * TAXA);
      tudo.set(x);
      tudo.set(pregar(20 * TAXA, TAXA, sorteio(s * 53), s % 2), x.length);
      const depois = ouvir(tudo).filter(r => r.segundo > fim + 5);
      const visivel = depois.filter(r => r.acorde).length / depois.length;
      t.diagnostic(visivel.toFixed(2));
      assert.ok(visivel < 0.1, `acorde na tela em ${(100 * visivel).toFixed(0)}% do tempo`);
    }
  });
