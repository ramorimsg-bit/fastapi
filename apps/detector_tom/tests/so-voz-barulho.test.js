// Só com voz há mais de um acorde possível; compara-se com a harmonia usual de cada música.
const { testarAcordes, misturar } = require('./testar-acordes.js');

testarAcordes('só voz, com barulho', (v, a, r) => misturar([[v, 0], [r.conversa, -5], [r.chiado, -3], [r.palmas, -3]]), { certos: 0.6, primeiro: 4, soVoz: true });
