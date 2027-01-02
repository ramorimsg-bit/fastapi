const test = require('node:test');
const assert = require('node:assert');
const { criarApp } = require('../servidor/app.js');

function montar() {
  let guardado = JSON.stringify({ usuarios: {} }), versao = 0, hora = 1e12;
  const armazem = {
    async ler() { return { dados: JSON.parse(guardado), versao }; },
    async gravar(d, v) { if (v !== versao) return false; guardado = JSON.stringify(d); versao++; return true; },
  };
  const app = criarApp({ armazem, segredo: 's'.repeat(32), codigoInicial: 'ativar-123', paginaApp: 'APP <!-- conta -->', agora: () => hora });
  // Cada pessoa é um navegador com seu próprio cookie.
  const pessoa = (ip = '1.1.1.1') => {
    const p = { cookie: '' };
    p.pedir = async (url, campos, origin = 'https://app.test') => {
      const corpo = campos && new URLSearchParams(campos).toString();
      const req = { method: campos ? 'POST' : 'GET', url, headers: { host: 'app.test', origin: campos ? origin : undefined, cookie: p.cookie, 'x-real-ip': ip }, async *[Symbol.asyncIterator]() { if (corpo) yield corpo; } };
      const h = {}; let texto;
      const res = { setHeader: (n, v) => { h[n] = v; }, end: t => { texto = t; } };
      await app(req, res);
      if (h['set-cookie']) p.cookie = h['set-cookie'].split(';')[0];
      return { status: res.statusCode, para: h.location, texto, h };
    };
    return p;
  };
  return { pessoa, passar: dias => { hora += dias * 864e5; }, guardado: () => guardado };
}
const senhaDe = r => r.texto.match(/Senha provisória: (\S+)</)[1];
async function comAdmin() {
  const m = montar(), admin = m.pessoa();
  const r = await admin.pedir('/primeiro-acesso', { codigo: 'ativar-123', nome: 'Ana Lúcia Souza', nova: 'senha-da-ana', repetida: 'senha-da-ana' });
  assert.equal(r.status, 200);
  assert.match(r.texto, /ana\.souza/);
  return { ...m, admin };
}

test('o primeiro administrador exige o código e só pode ser criado uma vez', async () => {
  const m = montar(), p = m.pessoa();
  assert.equal((await p.pedir('/')).para, '/primeiro-acesso');
  const dados = { nome: 'Intruso', nova: 'qualquer-uma', repetida: 'qualquer-uma' };
  assert.equal((await p.pedir('/primeiro-acesso', { ...dados, codigo: 'errado' })).status, 401);
  assert.equal(m.guardado(), '{"usuarios":{}}');
  const c = await comAdmin(), outro = c.pessoa();
  assert.equal((await outro.pedir('/primeiro-acesso', { ...dados, codigo: 'ativar-123' })).para, '/entrar');
  assert.equal((await outro.pedir('/primeiro-acesso')).para, '/entrar');
});

test('fluxo completo: cadastro, senha provisória, troca obrigatória e uso', async () => {
  const { admin, pessoa, guardado } = await comAdmin();
  const r = await admin.pedir('/admin', { acao: 'criar', nome: 'João da Conceição' });
  const senha = senhaDe(r), joao = pessoa();
  assert.match(r.texto, /Login: joao\.conceicao/);
  assert.ok(!guardado().includes(senha));
  assert.equal((await joao.pedir('/')).para, '/entrar');
  assert.equal((await joao.pedir('/entrar', { login: ' Joao.Conceicao ', senha })).para, '/trocar-senha');
  assert.equal((await joao.pedir('/')).para, '/trocar-senha');
  assert.equal((await joao.pedir('/trocar-senha', { nova: 'curta', repetida: 'curta' })).status, 400);
  assert.equal((await joao.pedir('/trocar-senha', { nova: senha, repetida: senha })).status, 400);
  assert.equal((await joao.pedir('/trocar-senha', { nova: 'minha-senha-1', repetida: 'minha-senha-1' })).para, '/');
  const app = await joao.pedir('/');
  assert.match(app.texto, /^APP <nav>/);
  assert.ok(!app.texto.includes('/admin'));
  assert.equal((await pessoa().pedir('/entrar', { login: 'joao.conceicao', senha })).status, 401);
  await joao.pedir('/sair', {});
  assert.equal((await joao.pedir('/')).para, '/entrar');
});

test('só administrador entra na administração', async () => {
  const { admin, pessoa } = await comAdmin();
  const senha = senhaDe(await admin.pedir('/admin', { acao: 'criar', nome: 'Rui' })), rui = pessoa();
  await rui.pedir('/entrar', { login: 'rui', senha });
  assert.equal((await rui.pedir('/admin', { acao: 'criar', nome: 'X' })).para, '/trocar-senha');
  await rui.pedir('/trocar-senha', { nova: 'senha-do-rui', repetida: 'senha-do-rui' });
  assert.equal((await rui.pedir('/admin')).status, 403);
  assert.equal((await rui.pedir('/admin', { acao: 'remover', login: 'ana.souza' })).status, 403);
  assert.equal((await pessoa().pedir('/admin', { acao: 'criar', nome: 'X' })).para, '/entrar');
});

test('remover ou gerar nova senha derruba a sessão aberta', async () => {
  const { admin, pessoa } = await comAdmin(), rui = pessoa();
  await rui.pedir('/entrar', { login: 'rui', senha: senhaDe(await admin.pedir('/admin', { acao: 'criar', nome: 'Rui' })) });
  await rui.pedir('/trocar-senha', { nova: 'senha-do-rui', repetida: 'senha-do-rui' });
  const nova = senhaDe(await admin.pedir('/admin', { acao: 'nova-senha', login: 'rui' }));
  assert.equal((await rui.pedir('/')).para, '/entrar');
  assert.equal((await rui.pedir('/entrar', { login: 'rui', senha: nova })).para, '/trocar-senha');
  assert.match((await admin.pedir('/admin', { acao: 'remover', login: 'rui' })).texto, /foi removido/);
  assert.equal((await rui.pedir('/')).para, '/entrar');
  assert.equal((await admin.pedir('/admin', { acao: 'remover', login: 'ana.souza' })).status, 400);
});

test('a senha provisória e a sessão vencem', async () => {
  const { admin, pessoa, passar } = await comAdmin(), rui = pessoa();
  const senha = senhaDe(await admin.pedir('/admin', { acao: 'criar', nome: 'Rui' }));
  passar(8);
  assert.match((await rui.pedir('/entrar', { login: 'rui', senha })).texto, /venceu/);
  passar(23);
  assert.equal((await admin.pedir('/')).para, '/entrar');
});

test('bloqueia adivinhação de senha, cookie falso e formulário de outro site', async () => {
  const { admin, pessoa } = await comAdmin(), x = pessoa('9.9.9.9');
  for (let i = 0; i < 8; i++) assert.equal((await x.pedir('/entrar', { login: 'ana.souza', senha: 'chute' + i })).status, 401);
  assert.equal((await x.pedir('/entrar', { login: 'ana.souza', senha: 'senha-da-ana' })).status, 429);
  assert.equal((await pessoa('2.2.2.2').pedir('/entrar', { login: 'ana.souza', senha: 'senha-da-ana' })).para, '/');
  assert.equal((await admin.pedir('/admin', { acao: 'criar', nome: 'X' }, 'https://mau.test')).status, 403);
  const falso = pessoa();
  falso.cookie = '__Host-sessao=' + Buffer.from(JSON.stringify({ l: 'ana.souza', s: 'x', e: 9e15 })).toString('base64url') + '.assinatura';
  assert.equal((await falso.pedir('/admin')).para, '/entrar');
  assert.equal((await falso.pedir('/entrar', { login: '__proto__', senha: 'x' })).status, 401);
});

test('homônimos recebem logins diferentes e nomes não viram código na página', async () => {
  const { admin } = await comAdmin();
  assert.match((await admin.pedir('/admin', { acao: 'criar', nome: 'Ana Souza' })).texto, /Login: ana\.souza2/);
  const r = await admin.pedir('/admin', { acao: 'criar', nome: '<script>x</script>' });
  assert.ok(!r.texto.includes('<script>x'));
});
