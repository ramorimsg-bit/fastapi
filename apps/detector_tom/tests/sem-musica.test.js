const test = require('node:test');
const assert = require('node:assert');
const { sorteio, RUIDOS, misturar } = require('./ambiente.js');
const { TAXA, ouvir, ruidos, zumbido } = require('./ouvir.js');

test('não inventa tom quando só há barulho', () => {
  const n = TAXA * 20, falsos = [];
  for (let s = 1; s <= 6; s++) {
    const conversa = RUIDOS.conversa(n, TAXA, sorteio(s * 97)), r = ruidos(n);
    for (const [nome, x] of Object.entries({ conversa, mistura: misturar([[conversa, 0], [r.chiado, 0], [r.palmas, 0]]), ...(s === 1 && { ...r, zumbido: zumbido(n), silencio: new Float32Array(n) }) })) {
      const a = ouvir(x);
      if (a.suficiente) falsos.push(`${nome}: ${a.tons[0].nome} p=${a.tons[0].pontos.toFixed(2)} af=${a.afinacao.toFixed(2)}`);
    }
  }
  assert.deepEqual(falsos, []);
});
