// Ganhos em dB relativos à voz.
const { testarTom } = require('./testar-tom.js');
const { misturar } = require('./ambiente.js');

testarTom('conversa mais alta que a música', (v, a, r) => misturar([[v, 0], [a, 0], [r.conversa, 6]]));
testarTom('palmas e chiado', (v, a, r) => misturar([[v, 0], [a, 0], [r.palmas, 8], [r.chiado, 5]]));
