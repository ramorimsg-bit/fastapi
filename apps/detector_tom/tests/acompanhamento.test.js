// Ganhos em dB relativos à voz.
const { testarTom } = require('./testar-tom.js');
const { misturar } = require('./ambiente.js');

testarTom('só a voz', v => v);
testarTom('acompanhamento mais alto que a voz', (v, a) => misturar([[v, 0], [a, 8]]));
