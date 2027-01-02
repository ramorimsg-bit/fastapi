const test = require('node:test');
const assert = require('node:assert');
const { sorteio, RUIDOS, pregar, misturar } = require('./ambiente.js');
const { TAXA, ouvir, ruidos, zumbido } = require('./ouvir.js');

const n = TAXA * 20;
function conferir(sons) {
  const falsos = [];
  for (const [nome, x] of Object.entries(sons)) {
    const errada = ouvir(x).find(r => r.tom || r.acorde);
    if (errada) falsos.push(`${nome}: ${errada.tom?.nome ?? errada.acorde.cifra} aos ${errada.segundo.toFixed(1)} s`);
  }
  assert.deepEqual(falsos, []);
}

test('não inventa tom nem acorde quando só há barulho', () => {
  const r = ruidos(n), sons = { ...r, zumbido: zumbido(n), silencio: new Float32Array(n) };
  for (let s = 1; s <= 6; s++) {
    sons['conversa ' + s] = RUIDOS.conversa(n, TAXA, sorteio(s * 97));
    sons['mistura ' + s] = misturar([[sons['conversa ' + s], 0], [r.chiado, 0], [r.palmas, 0]]);
  }
  conferir(sons);
});

test('não inventa tom nem acorde durante uma pregação', () => {
  const r = ruidos(n), sons = {};
  for (let s = 1; s <= 8; s++) {
    sons['fala ' + s] = pregar(n, TAXA, sorteio(s * 61), s % 2);
    sons['fala com ambiente ' + s] = misturar([[sons['fala ' + s], 0], [r.chiado, -6], [r.conversa, -8]]);
  }
  conferir(sons);
});
