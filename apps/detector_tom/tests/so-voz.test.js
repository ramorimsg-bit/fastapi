// Só com voz há mais de um acorde possível; compara-se com a harmonia usual de cada música.
const { testarAcordes, misturar } = require('./testar-acordes.js');

testarAcordes('só voz', v => v, { certos: 0.6, primeiro: 4, soVoz: true });
