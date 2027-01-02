const { testarAcordes, misturar } = require('./testar-acordes.js');

testarAcordes('voz e instrumento', (v, a) => misturar([[v, 0], [a, 0]]), { certos: 0.95, primeiro: 3, soVoz: false });
