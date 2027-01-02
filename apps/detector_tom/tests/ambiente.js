// Ambiente sintético: acompanhamento, coro, conversa, palmas e ruído.
function sorteio(semente) {
  let s = semente;
  return () => (s = s * 48271 % 2147483647) / 2147483647;
}

// Uma batida de violão ou teclado: baixo, três notas e oitava.
function bater(x, a, tonica, inicio, duracao, taxa) {
  for (const [k, g] of [a[0] - 12, ...a, a[0] + 12].entries()) {
    const f = 440 * 2 ** ((48 + (tonica % 12) + g - 69) / 12);
    const i0 = Math.round(inicio + k * 0.012 * taxa);
    for (let i = i0; i < Math.min(x.length, i0 + duracao); i++) {
      const t = (i - i0) / taxa;
      let v = 0;
      for (let h = 1; h <= 6; h++) v += Math.exp(-t * (1.5 + h)) / h * Math.sin(2 * Math.PI * f * h * t);
      x[i] += 0.1 * v * Math.min(1, t / 0.005);
    }
  }
}

// Acordes I, IV, V (i, iv, V no menor) a cada 2 tempos, escolhidos pelas notas da melodia.
function acompanhar({ notas, menor }, tonica, taxa) {
  const bpm = 110, tempo = 60 / bpm * taxa;
  const acordes = menor ? [[0, 3, 7], [5, 8, 0], [7, 11, 2]] : [[0, 4, 7], [5, 9, 0], [7, 11, 2]];
  const total = notas.reduce((s, [, t]) => s + t, 0);
  const x = new Float32Array(Math.round(total * tempo));
  for (let inicio = 0; inicio < total; inicio += 2) {
    const nota = acordes.map(a => {
      let t = 0, soma = inicio === 0 && a[0] === 0 ? 0.1 : 0;
      for (const [grau, dur] of notas) {
        if (a.includes(((grau % 12) + 12) % 12)) soma += Math.max(0, Math.min(t + dur, inicio + 2) - Math.max(t, inicio));
        t += dur;
      }
      return soma;
    });
    const a = acordes[nota.indexOf(Math.max(...nota))];
    for (const batida of [0, 1]) bater(x, a, tonica, (inicio + batida) * tempo, tempo, taxa);
  }
  return x;
}

const RUIDOS = {
  chiado(n, taxa, r) { // ventilador, ar-condicionado
    let b0 = 0, b1 = 0, b2 = 0;
    return Float32Array.from({ length: n }, () => {
      const w = r() - 0.5;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
      return b0 + b1 + b2 + w * 0.1848;
    });
  },
  palmas(n, taxa, r) { // palmas ou bateria, a cada 0,27 s
    const x = new Float32Array(n);
    for (let i0 = 0; i0 < n; i0 += Math.round(taxa * (0.25 + 0.04 * r())))
      for (let i = i0; i < Math.min(n, i0 + taxa * 0.08); i++) x[i] += (r() - 0.5) * Math.exp(-(i - i0) / (0.015 * taxa));
    return x;
  },
  conversa(n, taxa, r) { // seis pessoas falando, com entonação variando
    const x = new Float32Array(n);
    for (let p = 0; p < 6; p++) {
      const base = 95 + 130 * r();
      let fase = 0;
      for (let i = 0; i < n;) {
        const dur = Math.round(taxa * (0.1 + 0.15 * r())), f0 = base * (0.8 + 0.5 * r()), f1 = base * (0.8 + 0.5 * r());
        const formante = 400 + 900 * r(), pausa = r() < 0.2;
        for (let j = 0; j < dur && i < n; j++, i++) {
          const f = f0 + (f1 - f0) * j / dur;
          fase += 2 * Math.PI * f / taxa;
          if (pausa) continue;
          let v = 0;
          for (let h = 1; h <= 12; h++) v += Math.sin(h * fase) / (1 + ((h * f - formante) / 250) ** 2);
          x[i] += v * Math.sin(Math.PI * j / dur);
        }
      }
    }
    return x;
  },
};

// Uma pessoa falando: sílabas ligadas, com a altura deslizando o tempo todo.
function pregar(n, taxa, r, devagar) {
  const x = new Float32Array(n), base = 95 + 110 * r();
  let f = base, fase = 0;
  for (let i = 0; i < n;) {
    const dur = Math.round(taxa * (devagar ? 0.18 + 0.22 * r() : 0.1 + 0.15 * r()));
    const f0 = f, f1 = base * 2 ** ((r() - 0.5) * (devagar ? 0.7 : 0.9)), formante = 400 + 900 * r(), pausa = r() < 0.18;
    for (let j = 0; j < dur && i < n; j++, i++) {
      const g = f0 + (f1 - f0) * j / dur;
      fase += 2 * Math.PI * g / taxa;
      if (pausa) continue;
      let v = 0;
      for (let h = 1; h <= 12; h++) v += Math.sin(h * fase) / (1 + ((h * g - formante) / 250) ** 2);
      x[i] = v * Math.min(1, j / (0.02 * taxa), (dur - j) / (0.02 * taxa));
    }
    f = f1;
  }
  return x;
}

const volume = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

// Soma as fontes, cada uma com ganho em dB relativo à primeira.
function misturar(fontes) {
  const ref = volume(fontes[0][0]), y = new Float32Array(fontes[0][0].length);
  for (const [x, db] of fontes) {
    const g = ref / volume(x) * 10 ** (db / 20);
    for (let i = 0; i < y.length; i++) y[i] += g * (x[i] || 0);
  }
  return y;
}

// Espectro em dB com janela de Blackman, como o AnalyserNode do navegador.
function espectro(x, inicio, n) {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const w = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / n) + 0.08 * Math.cos(4 * Math.PI * i / n);
    re[j] = (x[inicio + i] || 0) * w;
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
  }
  for (let t = 2; t <= n; t <<= 1) for (let k = 0; k < t / 2; k++) {
    const c = Math.cos(2 * Math.PI * k / t), s = -Math.sin(2 * Math.PI * k / t);
    for (let a = k; a < n; a += t) {
      const b = a + t / 2, p = re[b] * c - im[b] * s, q = re[b] * s + im[b] * c;
      re[b] = re[a] - p; im[b] = im[a] - q; re[a] += p; im[a] += q;
    }
  }
  return Float32Array.from({ length: n / 2 }, (_, i) => 20 * Math.log10(Math.hypot(re[i], im[i]) / n + 1e-12));
}

module.exports = { sorteio, bater, acompanhar, RUIDOS, pregar, misturar, espectro };
