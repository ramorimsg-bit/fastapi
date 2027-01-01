// Ganhos em dB relativos à voz.
const { testarTom } = require('./testar-tom.js');
const { misturar } = require('./ambiente.js');
const { zumbido } = require('./ouvir.js');

testarTom('tudo junto com zumbido', (v, a, r) => misturar([[v, 0], [a, 0], [r.conversa, 2], [r.chiado, 2], [r.palmas, 2], [zumbido(v.length), -3]]));
