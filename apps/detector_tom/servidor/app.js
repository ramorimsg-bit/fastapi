// Login, sessão e administração. Recebe um armazém com ler() e gravar(dados, versao).
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const paginas = require('./paginas.js');

const scrypt = promisify(crypto.scrypt);
const DIA = 24 * 3600 * 1000;
const SESSAO_DIAS = 30, PROVISORIA_DIAS = 7, SENHA_MINIMA = 8;
const COOKIE = '__Host-sessao';

const igual = (a, b) => {
  const x = crypto.createHash('sha256').update(a).digest(), y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
};

async function embaralhar(senha, sal = crypto.randomBytes(16).toString('hex')) {
  return `${sal}:${(await scrypt(senha.normalize('NFKC'), sal, 32)).toString('hex')}`;
}
const confere = async (senha, guardada) => igual(await embaralhar(senha, guardada.split(':')[0]), guardada);

// Sem letras e números que se confundem (l/1, o/0).
function gerarSenha() {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  const grupo = () => Array.from({ length: 4 }, () => letras[crypto.randomInt(letras.length)]).join('');
  return `${grupo()}-${grupo()}-${grupo()}`;
}

function gerarLogin(nome, usuarios) {
  const partes = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').split(' ').filter(Boolean);
  if (!partes.length) return null;
  const base = partes.length > 1 ? `${partes[0]}.${partes.at(-1)}` : partes[0];
  for (let n = 1; ; n++) {
    const login = n === 1 ? base : base + n;
    if (!Object.hasOwn(usuarios, login)) return login;
  }
}

function criarApp({ armazem, segredo, codigoInicial, paginaApp, agora = Date.now }) {
  if (!segredo || segredo.length < 32) throw new Error('SESSAO_SEGREDO ausente ou curto');
  let hashFalso;
  const falhas = new Map();

  const assinar = texto => crypto.createHmac('sha256', segredo).update(texto).digest('base64url');
  const cookie = (valor, segundos) => `${COOKIE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${segundos}`;
  const abrirSessao = (login, u) => {
    const corpo = Buffer.from(JSON.stringify({ l: login, s: u.serie, e: agora() + SESSAO_DIAS * DIA })).toString('base64url');
    return cookie(`${corpo}.${assinar(corpo)}`, SESSAO_DIAS * 24 * 3600);
  };
  const lerSessao = (texto, usuarios) => {
    const valor = (texto || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    const [corpo, assinatura] = (valor || '').split('.');
    if (!corpo || !assinatura || !igual(assinar(corpo), assinatura)) return null;
    const { l, s, e } = JSON.parse(Buffer.from(corpo, 'base64url'));
    const u = Object.hasOwn(usuarios, l) ? usuarios[l] : null;
    // A série muda a cada troca de senha, o que encerra as sessões antigas.
    return u && u.serie === s && e > agora() ? { login: l, ...u } : null;
  };

  // Limite de tentativas em memória: 8 por pessoa e 40 por rede a cada 15 minutos.
  const bloqueado = (chave, limite) => {
    const f = falhas.get(chave);
    if (f && f.ate < agora()) falhas.delete(chave);
    return f && f.ate >= agora() && f.n >= limite;
  };
  const anotarFalha = chave => {
    if (falhas.size > 5000) falhas.clear();
    const f = falhas.get(chave);
    if (f && f.ate >= agora()) f.n++;
    else falhas.set(chave, { n: 1, ate: agora() + 15 * 60 * 1000 });
  };

  const novaSerie = () => crypto.randomBytes(9).toString('base64url');
  async function provisoria() {
    const senha = gerarSenha();
    return { senha, campos: { senha: await embaralhar(senha), provisoria: true, venceEm: agora() + PROVISORIA_DIAS * DIA, serie: novaSerie() } };
  }

  // Lê, altera e grava; se outra pessoa gravou no meio, refaz sobre os dados novos.
  async function alterar(mudar) {
    for (let i = 0; i < 4; i++) {
      const { dados, versao } = await armazem.ler();
      const erro = mudar(dados.usuarios);
      if (erro) return erro;
      if (await armazem.gravar(dados, versao)) return null;
    }
    throw new Error('Conflito ao gravar usuários');
  }

  const html = (corpo, status = 200, extra = {}) => ({ status, corpo, headers: { 'content-type': 'text/html; charset=utf-8', ...extra } });
  const ir = (para, extra = {}) => ({ status: 303, corpo: '', headers: { location: para, ...extra } });
  const validarNova = (nova, repetida, login) =>
    nova.length < SENHA_MINIMA ? `Use pelo menos ${SENHA_MINIMA} caracteres.`
      : nova.length > 200 ? 'Essa senha é longa demais.'
      : nova !== repetida ? 'As duas senhas não são iguais.'
      : nova.toLowerCase() === login ? 'A senha não pode ser igual ao login.' : null;

  async function entrar(f, ip) {
    const login = (f.get('login') || '').trim().toLowerCase(), senha = (f.get('senha') || '').slice(0, 200);
    if (bloqueado('p:' + login + ip, 8) || bloqueado('r:' + ip, 40))
      return html(paginas.entrar({ login, erro: 'Muitas tentativas. Espere 15 minutos e tente de novo.' }), 429);
    const { usuarios } = (await armazem.ler()).dados;
    const u = Object.hasOwn(usuarios, login) ? usuarios[login] : null;
    hashFalso ??= await embaralhar('x');
    const certa = await confere(senha, u ? u.senha : hashFalso); // mesmo tempo, exista ou não o login
    if (!u || !certa) {
      anotarFalha('p:' + login + ip); anotarFalha('r:' + ip);
      return html(paginas.entrar({ login, erro: 'Login ou senha incorretos.' }), 401);
    }
    if (u.provisoria && u.venceEm < agora())
      return html(paginas.entrar({ login, erro: 'Essa senha provisória venceu. Peça outra ao administrador.' }), 401);
    falhas.delete('p:' + login + ip);
    return ir(u.provisoria ? '/trocar-senha' : '/', { 'set-cookie': abrirSessao(login, u) });
  }

  async function primeiroAcesso(f, ip) {
    if (bloqueado('c:' + ip, 8)) return html(paginas.primeiroAcesso({ erro: 'Muitas tentativas. Espere 15 minutos e tente de novo.' }), 429);
    const nome = (f.get('nome') || '').trim().slice(0, 80), nova = f.get('nova') || '';
    if (!codigoInicial || !igual(f.get('codigo') || '', codigoInicial)) {
      anotarFalha('c:' + ip);
      return html(paginas.primeiroAcesso({ nome, erro: 'Código de ativação incorreto.' }), 401);
    }
    const login = gerarLogin(nome, {});
    const erro = login ? validarNova(nova, f.get('repetida'), login) : 'Escreva seu nome.';
    if (erro) return html(paginas.primeiroAcesso({ nome, erro }), 400);
    const u = { nome, admin: true, senha: await embaralhar(nova), provisoria: false, serie: novaSerie() };
    const ocupado = await alterar(usuarios => {
      if (Object.keys(usuarios).length) return 'ocupado';
      usuarios[login] = u;
    });
    if (ocupado) return ir('/entrar');
    return html(paginas.adminCriado({ nome, login }), 200, { 'set-cookie': abrirSessao(login, u) });
  }

  async function trocarSenha(f, eu, ip) {
    const nova = f.get('nova') || '';
    const falhar = (erro, status = 400) => html(paginas.trocarSenha({ eu, erro }), status);
    if (!eu.provisoria) {
      if (bloqueado('p:' + eu.login + ip, 8)) return falhar('Muitas tentativas. Espere 15 minutos e tente de novo.', 429);
      if (!await confere((f.get('atual') || '').slice(0, 200), eu.senha)) { anotarFalha('p:' + eu.login + ip); return falhar('A senha atual não confere.'); }
    }
    const erro = validarNova(nova, f.get('repetida'), eu.login);
    if (erro) return falhar(erro);
    if (await confere(nova, eu.senha)) return falhar('Escolha uma senha diferente da atual.');
    const campos = { senha: await embaralhar(nova), provisoria: false, serie: novaSerie() };
    const sumiu = await alterar(us => {
      if (us[eu.login]?.serie !== eu.serie) return 'sumiu';
      Object.assign(us[eu.login], campos); delete us[eu.login].venceEm;
    });
    return sumiu ? ir('/entrar') : ir('/', { 'set-cookie': abrirSessao(eu.login, campos) });
  }

  async function administrar(f, eu, origem) {
    const acao = f.get('acao'), alvo = f.get('login') || '';
    let aviso = null, credencial = null, erro = null;
    const { senha, campos } = await provisoria();
    if (acao === 'criar') {
      const nome = (f.get('nome') || '').trim().slice(0, 80);
      let login;
      erro = await alterar(us => {
        login = gerarLogin(nome, us);
        if (!login) return 'Escreva o nome da pessoa.';
        us[login] = { nome, admin: f.get('admin') === 'sim', ...campos };
      });
      if (!erro) credencial = { nome, login, senha, origem };
    } else if (acao === 'nova-senha' || acao === 'remover') {
      if (alvo === eu.login) erro = 'Você não pode fazer isso no seu próprio acesso.';
      else {
        let nome;
        erro = await alterar(us => {
          if (!Object.hasOwn(us, alvo)) return 'Essa pessoa não está mais na lista.';
          nome = us[alvo].nome;
          if (acao === 'remover') delete us[alvo]; else Object.assign(us[alvo], campos);
        });
        if (!erro && acao === 'remover') aviso = `O acesso de ${nome} foi removido.`;
        if (!erro && acao === 'nova-senha') credencial = { nome, login: alvo, senha, origem };
      }
    } else erro = 'Ação desconhecida.';
    const { usuarios } = (await armazem.ler()).dados;
    return html(paginas.admin({ usuarios, eu, aviso, credencial, erro, dias: PROVISORIA_DIAS, agora: agora() }), erro ? 400 : 200);
  }

  async function rotear({ metodo, caminho, origem, origemPedido, cookies, corpo, ip }) {
    const post = metodo === 'POST';
    if (!post && metodo !== 'GET' && metodo !== 'HEAD') return html('', 405);
    // Formulários só valem quando enviados pelo próprio site.
    if (post && origemPedido !== origem) return html(paginas.mensagem('Pedido recusado', 'Abra o app pelo endereço oficial e tente de novo.'), 403);
    const f = new URLSearchParams(post ? corpo : '');

    if (caminho === '/entrar' && post) return entrar(f, ip);
    if (caminho === '/primeiro-acesso' && post) return primeiroAcesso(f, ip);
    if (caminho === '/sair' && post) return ir('/entrar', { 'set-cookie': cookie('', 0) });

    const { usuarios } = (await armazem.ler()).dados;
    const vazio = !Object.keys(usuarios).length;
    if (caminho === '/primeiro-acesso') return vazio ? html(paginas.primeiroAcesso({})) : ir('/entrar');
    if (vazio) return ir('/primeiro-acesso');
    const eu = lerSessao(cookies, usuarios);
    if (caminho === '/entrar') return eu ? ir('/') : html(paginas.entrar({}));
    if (!eu) return ir('/entrar');
    if (caminho === '/trocar-senha') return post ? trocarSenha(f, eu, ip) : html(paginas.trocarSenha({ eu }));
    if (eu.provisoria) return ir('/trocar-senha');
    if (caminho === '/admin') {
      if (!eu.admin) return html(paginas.mensagem('Área restrita', 'Só administradores podem abrir esta página.'), 403);
      return post ? administrar(f, eu, origem) : html(paginas.admin({ usuarios, eu, dias: PROVISORIA_DIAS, agora: agora() }));
    }
    if (caminho === '/' && !post) return html(paginaApp.replace('<!-- conta -->', () => paginas.conta(eu)));
    return html(paginas.mensagem('Página não encontrada', 'Confira o endereço ou volte ao início.'), 404);
  }

  // Adaptador para o servidor HTTP do Node e para a Vercel.
  return async (req, res) => {
    let r;
    try {
      const h = req.headers, origem = `https://${h.host}`;
      let corpo = '';
      for await (const parte of req) {
        corpo += parte;
        if (corpo.length > 10000) { res.statusCode = 413; return res.end(); }
      }
      r = await rotear({
        metodo: req.method, caminho: new URL(req.url, origem).pathname, origem, origemPedido: h.origin,
        cookies: h.cookie, corpo, ip: h['x-real-ip'] || req.socket?.remoteAddress || '',
      });
    } catch (erro) {
      console.error(erro);
      r = html(paginas.mensagem('Algo deu errado', 'Espere um minuto e tente de novo.'), 500);
    }
    res.statusCode = r.status;
    for (const [nome, valor] of Object.entries({
      'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin',
      'content-security-policy': "frame-ancestors 'none'; form-action 'self'; base-uri 'none'", ...r.headers,
    })) res.setHeader(nome, valor);
    res.end(r.corpo);
  };
}

module.exports = { criarApp };
