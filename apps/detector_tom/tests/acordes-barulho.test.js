const { testarAcordes, misturar } = require('./testar-acordes.js');

testarAcordes('voz, instrumento e barulho', (v, a, r) => misturar([[v, 0], [a, 3], [r.conversa, 2], [r.chiado, 0], [r.palmas, 2]]), { certos: 0.92, primeiro: 3, soVoz: false });
