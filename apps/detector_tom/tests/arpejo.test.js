// Teclado tocado nota por nota: o acorde da tela deve acompanhar a harmonia, não cada nota.
const test = require('node:test');
const assert = require('node:assert');
const { cantar } = require('./canto.js');
const { misturar } = require('./ambiente.js');
const { TAXA, ouvir } = require('./ouvir.js');
const HINOS = require('./hinos.js');

function tecla(x, midi, inicio, dur, volume) {
  const f = 440 * 2 ** ((midi - 69) / 12), i0 = Math.round(inicio * TAXA);
  for (let i = i0; i < Math.min(x.length, i0 + (dur + 0.12) * TAXA); i++) {
    const t = (i - i0) / TAXA;
    let v = 0;
    for (let h = 1; h <= 6; h++) v += Math.exp(-t * (0.9 + 0.7 * h)) / h ** 1.3 * Math.sin(2 * Math.PI * f * h * t);
    x[i] += volume * v * Math.min(1, t / 0.005, (dur + 0.12 - t) / 0.1);
  }
}

// Ordem das notas do acorde [fundamental, terça, quinta], duas por tempo, em semitons.
const DESENHOS = {
  'arpejo aberto': (t, q) => [0, q, 12, 12 + t, 12, q],
  'baixo de Alberti': (t, q) => [0, q, t, q],
};
for (const [nome, desenho] of Object.entries(DESENHOS)) for (const comVoz of [false, true])
  test(`${nome}${comVoz ? ' com voz' : ''}: não troca de acorde a cada nota`, t => {
    let trocas = 0, reais = 0, certos = 0, total = 0;
    ['Noite feliz', 'Amazing Grace', 'Auld lang syne', 'Greensleeves'].forEach((musica, j) => {
      const hino = HINOS[musica], tempo = 60 / 110 * 1.45, tonica = 48 + j * 3;
      const voz = cantar({ notas: hino.notas.map(([g, d]) => [g, d * 1.45]) }, tonica, TAXA);
      const x = new Float32Array(voz.length), harmonia = [];
      let b = 0;
      for (const [g, menor, tempos] of hino.acordes) {
        const raiz = (tonica + g) % 12, notas = desenho(menor ? 3 : 4, 7);
        harmonia.push({ inicio: b * tempo, raiz, tipo: menor ? 'menor' : 'maior' });
        for (let i = 0; i < tempos * 2; i++) tecla(x, 48 + raiz + notas[i % notas.length], (b + i / 2) * tempo, tempo / 2, 0.12);
        b += tempos;
      }
      const saida = ouvir(comVoz ? misturar([[x, 0], [voz, 0]]) : x).filter(s => s.acorde);
      reais += harmonia.filter(h => h.inicio > saida[0].segundo).length;
      saida.forEach(({ segundo, acorde }, i) => {
        if (i && acorde.cifra !== saida[i - 1].acorde.cifra) trocas++;
        const certo = harmonia.filter(h => h.inicio <= segundo).at(-1);
        if (segundo - certo.inicio < 1) return;
        total++;
        certos += acorde.raiz === certo.raiz && acorde.tipo === certo.tipo;
      });
    });
    const medido = { trocas, reais, certos: certos / total };
    t.diagnostic(JSON.stringify(medido));
    assert.ok(trocas <= reais * 1.4 && medido.certos >= 0.85, JSON.stringify(medido));
  });
