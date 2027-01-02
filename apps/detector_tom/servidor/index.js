// Entrada na Vercel. Os usuários ficam em um arquivo no Vercel Blob privado.
const fs = require('node:fs');
const path = require('node:path');
const { get, put, BlobPreconditionFailedError } = require('@vercel/blob');
const { criarApp } = require('./app.js');

const ARQUIVO = `usuarios-${process.env.VERCEL_ENV}.json`;
const armazem = {
  async ler() {
    const r = await get(ARQUIVO, { access: 'private', useCache: false });
    if (!r) return { dados: { usuarios: {} }, versao: null };
    return { dados: await new Response(r.stream).json(), versao: r.blob.etag };
  },
  async gravar(dados, versao) {
    try {
      await put(ARQUIVO, JSON.stringify(dados), {
        access: 'private', contentType: 'application/json', addRandomSuffix: false,
        ...(versao ? { allowOverwrite: true, ifMatch: versao } : { allowOverwrite: false }),
      });
      return true;
    } catch (erro) {
      if (erro instanceof BlobPreconditionFailedError || (!versao && /already exists/i.test(erro.message))) return false;
      throw erro;
    }
  },
};

module.exports = criarApp({
  armazem,
  segredo: process.env.SESSAO_SEGREDO,
  codigoInicial: process.env.CODIGO_INICIAL,
  paginaApp: fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8'),
});
