// Voz sintética: harmônicos, vibrato, deslize entre notas e respiração de fundo.
function cantar({ notas }, tonica, taxa) {
  const bpm = 110, partes = [];
  let fase = 0, tom = tonica + notas[0][0], n = 0, s = 1;
  for (const [grau, tempos] of notas) {
    const total = Math.round(tempos * 60 / bpm * taxa);
    for (let i = 0; i < total; i++, n++) {
      tom += (tonica + grau - tom) * (1 - Math.exp(-1 / (0.025 * taxa)));
      const midi = tom + 0.3 * Math.sin(2 * Math.PI * 5.5 * n / taxa);
      fase += 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / taxa;
      const env = Math.min(1, i / (0.03 * taxa), (total - i) / (0.04 * taxa));
      s = s * 48271 % 2147483647;
      let v = 0;
      for (const [h, a] of [[1, .5], [2, .7], [3, .4], [4, .2], [5, .1]]) v += a * Math.sin(h * fase);
      partes.push(0.15 * env * v + 0.006 * (s / 2147483647 - 0.5));
    }
  }
  return Float32Array.from(partes);
}

// [semitons acima da tônica, duração em tempos]
const MELODIAS = {
  'Parabéns a você': { notas: [[-5,.75],[-5,.25],[-3,1],[-5,1],[0,1],[-1,2],[-5,.75],[-5,.25],[-3,1],[-5,1],[2,1],[0,2],[-5,.75],[-5,.25],[7,1],[4,1],[0,1],[-1,1],[-3,1],[5,.75],[5,.25],[4,1],[0,1],[2,1],[0,2]] },
  'Brilha, brilha, estrelinha': { notas: [[0,1],[0,1],[7,1],[7,1],[9,1],[9,1],[7,2],[5,1],[5,1],[4,1],[4,1],[2,1],[2,1],[0,2]] },
  'Ode à alegria': { notas: [[4,1],[4,1],[5,1],[7,1],[7,1],[5,1],[4,1],[2,1],[0,1],[0,1],[2,1],[4,1],[2,1.5],[0,.5],[0,2]] },
  'Greensleeves': { menor: true, notas: [[0,1],[3,2],[5,1],[7,1.5],[8,.5],[7,1],[5,2],[2,1],[-2,1.5],[0,.5],[2,1],[3,2],[0,1],[0,1.5],[-1,.5],[0,1],[2,2],[-1,1],[-5,2],[0,1],[3,2],[5,1],[7,1.5],[8,.5],[7,1],[5,2],[2,1],[-2,1.5],[0,.5],[2,1],[3,1.5],[2,.5],[0,1],[-1,1.5],[-3,.5],[-1,1],[0,4]] },
  'Escala menor natural': { menor: true, notas: [[0,2],[2,1],[3,1],[5,1],[7,2],[8,1],[7,1],[5,1],[3,1],[2,1],[0,3]] },
};
module.exports = { cantar, MELODIAS };
