// Rodar: node --test   (dentro de apps/detector_tom)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { cantar, MELODIAS } = require('./canto.js');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const codigo = html.match(/<script id="analise">([\s\S]*?)<\/script>/)[1];
const { detectarFrequencia, paraMidi, analisarTom } =
  new Function(codigo + ';return {detectarFrequencia,paraMidi,analisarTom}')();

function ouvir(audio, taxa) {
  const amostras = [], passo = Math.round(taxa * 0.05);
  for (let i = 0; i + 2048 <= audio.length; i += passo) {
    const f = detectarFrequencia(audio.subarray(i, i + 2048), taxa);
    if (f) amostras.push({ midi: paraMidi(f), dt: 0.05 });
  }
  return amostras;
}

test('mede a frequência na extensão da voz, com erro menor que 5 cents', () => {
  for (const taxa of [44100, 48000]) for (const f of [75, 110, 220, 440, 880, 1000]) {
    const x = Float32Array.from({ length: 2048 }, (_, i) =>
      [1, 2, 3, 4].reduce((s, h) => s + 0.1 / h * Math.sin(2 * Math.PI * f * h * i / taxa), 0));
    const cents = 100 * (paraMidi(detectarFrequencia(x, taxa)) - paraMidi(f));
    assert.ok(Math.abs(cents) < 5, `${f} Hz a ${taxa}: ${cents} cents`);
  }
});

test('ignora silêncio e ruído', () => {
  assert.equal(detectarFrequencia(new Float32Array(2048), 48000), null);
  let s = 1;
  const ruido = Float32Array.from({ length: 2048 }, () => ((s = s * 48271 % 2147483647) / 2147483647 - 0.5) * 0.2);
  assert.equal(detectarFrequencia(ruido, 48000), null);
});

for (const [nome, m] of Object.entries(MELODIAS)) test(`acerta o tom: ${nome}, nas 12 tônicas e desafinada`, () => {
  const erros = [];
  for (let t = 0; t < 12; t++) for (const desvio of [0, 0.35]) {
    const r = analisarTom(ouvir(cantar(m, 52 + t + desvio, 48000), 48000), true);
    const [cifra] = r.tons[0].nome.match(/\(.*\)/);
    const esperado = ['C', 'D♭/C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭/G♯', 'A', 'B♭', 'B'][(52 + t) % 12]
      .split('/').map(n => `(${n}${m.menor ? 'm' : ''})`);
    if (!r.suficiente || !esperado.includes(cifra)) erros.push(`${esperado} -> ${r.tons[0].nome}`);
  }
  assert.deepEqual(erros, []);
});

test('não arrisca um tom com poucas notas', () => {
  const r = analisarTom(ouvir(cantar({ notas: [[0, 8], [2, 8]] }, 60, 48000), 48000), true);
  assert.equal(r.suficiente, false);
});
