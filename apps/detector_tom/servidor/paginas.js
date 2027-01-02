const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const base = (titulo, corpo) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#ffffff">
<title>${esc(titulo)} | Ouvido Congregacional</title>
<link rel="icon" href="/icone.png">
<link rel="apple-touch-icon" href="/icone.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Red+Hat+Display:wght@500;700;900&display=swap">
<style>
:root{--marinho:#24476a;--ceu:#8fcdea;--vao:#e6eff5;--texto2:#50657b;--erro:#a3262a}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:#fff;color:var(--marinho);font:500 17px/1.45 'Red Hat Display',system-ui,sans-serif}
main{width:100%;max-width:420px;margin:auto;padding:28px 20px 40px}
main.largo{max-width:720px}
.logo{display:block;height:130px;width:auto;margin:0 auto 18px}
.largo .logo{height:84px;margin:0}
h1{margin:0 0 6px;font-weight:900;font-size:32px;line-height:1.1}
h2{margin:36px 0 10px;font-size:21px}
p{margin:0 0 18px;color:var(--texto2);overflow-wrap:anywhere}
label{display:block;margin-bottom:16px;font-weight:700}
input:not([type=checkbox]){display:block;width:100%;height:54px;margin-top:6px;padding:0 16px;border:2px solid #9db4c6;border-radius:14px;background:#fff;color:var(--marinho);font:500 18px 'Red Hat Display',system-ui,sans-serif}
.opcao{display:flex;align-items:center;gap:12px;min-height:44px;font-weight:500}
.opcao input{width:24px;height:24px;accent-color:var(--marinho)}
button{min-height:56px;width:100%;padding:0 22px;border:3px solid var(--marinho);border-radius:28px;background:var(--marinho);color:#fff;font:700 18px 'Red Hat Display',system-ui,sans-serif;cursor:pointer}
button.leve{min-height:44px;width:auto;padding:0 16px;border-width:2px;background:#fff;color:var(--marinho);font-size:15px}
button.perigo{border-color:var(--erro);color:var(--erro)}
input:focus-visible,button:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--ceu);outline-offset:3px}
a{color:var(--marinho)}
.erro{padding:12px 16px;border-radius:14px;background:#fbeaea;color:var(--erro);font-weight:700}
.aviso{padding:12px 16px;border-radius:14px;background:var(--vao);color:var(--marinho);font-weight:700}
.topo{display:flex;align-items:center;gap:18px;margin-bottom:20px}
.topo h1{margin:0}
.credencial{margin:0 0 28px;padding:20px;border-radius:20px;background:var(--marinho);color:#fff}
.credencial p{color:#d5e6f1}
.credencial pre{margin:0 0 16px;font:700 18px/1.6 'Red Hat Display',system-ui,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;user-select:all}
.credencial button{border-color:#fff;background:#fff;color:var(--marinho)}
ul{list-style:none;margin:0;padding:0}
li{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:16px 0;border-top:2px solid var(--vao)}
li>div:first-child{flex:1 1 220px}
li small{display:block;font-size:15px;color:var(--texto2);overflow-wrap:anywhere}
.acoes{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px}
summary{display:flex;align-items:center;min-height:44px;padding:0 10px;font-size:15px;font-weight:700;color:var(--erro);cursor:pointer}
</style>
</head>
<body>${corpo}</body>
</html>`;

const LOGO = '<img class="logo" src="/logo.png" width="640" height="519" alt="Igreja Evangélica Congregacional IECCVR">';
const erroHtml = erro => erro ? `<p class="erro" role="alert">${esc(erro)}</p>` : '';
const novaSenha = `<label>Nova senha<input type="password" name="nova" minlength="8" maxlength="200" autocomplete="new-password" required></label>
<label>Repita a nova senha<input type="password" name="repetida" maxlength="200" autocomplete="new-password" required></label>`;

const entrar = ({ login, erro }) => base('Entrar', `<main>${LOGO}
<h1>Ouvido Congregacional</h1><p>Entre com o login que o administrador passou para você.</p>
${erroHtml(erro)}<form method="post" action="/entrar">
<label>Login<input name="login" value="${esc(login)}" maxlength="80" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
<label>Senha<input type="password" name="senha" maxlength="200" autocomplete="current-password" required></label>
<button>Entrar</button></form>
<p style="margin-top:20px">Esqueceu a senha? Peça uma nova ao administrador.</p></main>`);

const primeiroAcesso = ({ nome, erro }) => base('Criar administrador', `<main>${LOGO}
<h1>Criar administrador</h1><p>Este é o primeiro acesso. Quem preencher aqui vai cadastrar as outras pessoas.</p>
${erroHtml(erro)}<form method="post" action="/primeiro-acesso">
<label>Código de ativação<input name="codigo" maxlength="80" autocomplete="off" autocapitalize="none" spellcheck="false" required></label>
<label>Seu nome<input name="nome" value="${esc(nome)}" maxlength="80" autocomplete="name" required></label>
${novaSenha}<button>Criar administrador</button></form></main>`);

const adminCriado = ({ nome, login }) => base('Administrador criado', `<main>${LOGO}
<h1>Tudo pronto, ${esc(nome.split(' ')[0])}</h1><p>Anote o seu login. Você vai usá-lo com a senha que acabou de criar.</p>
<div class="credencial"><pre>${esc(login)}</pre></div>
<form action="/admin"><button>Cadastrar a equipe</button></form></main>`);

const trocarSenha = ({ eu, erro }) => base('Trocar senha', `<main>${LOGO}
<h1>${eu.provisoria ? 'Crie sua senha' : 'Trocar senha'}</h1>
<p>${eu.provisoria ? `Olá, ${esc(eu.nome)}. A senha que você recebeu é provisória.` : 'Os outros aparelhos em que você entrou serão desconectados.'} Use pelo menos 8 caracteres.</p>
${erroHtml(erro)}<form method="post" action="/trocar-senha">
<input type="hidden" name="usuario" value="${esc(eu.login)}" autocomplete="username" hidden>
${eu.provisoria ? '' : '<label>Senha atual<input type="password" name="atual" maxlength="200" autocomplete="current-password" required></label>'}
${novaSenha}<button>Salvar senha</button></form>
${eu.provisoria ? '' : '<p style="margin-top:20px"><a href="/">Voltar sem trocar</a></p>'}</main>`);

function situacao(u, agora) {
  if (!u.provisoria) return 'Senha própria criada';
  return u.venceEm < agora ? 'Senha provisória vencida' : 'Ainda não criou a própria senha';
}

function admin({ usuarios, eu, aviso, credencial: c, erro, dias, agora }) {
  const lista = Object.entries(usuarios).sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'));
  return base('Administração', `<main class="largo"><div class="topo">${LOGO}<h1>Pessoas com acesso</h1></div>
<p><a href="/">Voltar ao app</a></p>
${erroHtml(erro)}${aviso ? `<p class="aviso" role="status">${esc(aviso)}</p>` : ''}
${c ? `<section class="credencial" role="status"><p>Envie para ${esc(c.nome)}. A senha só aparece agora e vale por ${dias} dias.</p>
<pre id="dados">Ouvido Congregacional
${esc(c.origem)}
Login: ${esc(c.login)}
Senha provisória: ${esc(c.senha)}</pre>
<button type="button" id="copiar">Copiar mensagem</button></section>
<script>copiar.onclick=()=>navigator.clipboard.writeText(dados.textContent).then(()=>{copiar.textContent='Mensagem copiada'},()=>{getSelection().selectAllChildren(dados);copiar.textContent='Texto selecionado: copie manualmente'})</script>` : ''}
<h2>Cadastrar pessoa</h2>
<form method="post" action="/admin"><input type="hidden" name="acao" value="criar" hidden>
<label>Nome e sobrenome<input name="nome" maxlength="80" autocomplete="off" required></label>
<label class="opcao"><input type="checkbox" name="admin" value="sim">Também pode cadastrar e remover pessoas</label>
<button>Gerar login e senha</button></form>
<h2>${lista.length === 1 ? '1 pessoa' : `${lista.length} pessoas`}</h2>
<ul>${lista.map(([login, u]) => `<li><div><strong>${esc(u.nome)}</strong><small>${esc(login)}${u.admin ? ', administrador' : ''}</small><small>${situacao(u, agora)}</small></div>
${login === eu.login ? '<small>Você</small>' : `<div class="acoes"><form method="post" action="/admin"><input type="hidden" name="acao" value="nova-senha" hidden><input type="hidden" name="login" value="${esc(login)}" hidden><button class="leve">Gerar nova senha</button></form>
<details><summary>Remover</summary><form method="post" action="/admin"><input type="hidden" name="acao" value="remover" hidden><input type="hidden" name="login" value="${esc(login)}" hidden><button class="leve perigo">Confirmar remoção</button></form></details></div>`}</li>`).join('')}</ul></main>`);
}

const mensagem = (titulo, texto) => base(titulo, `<main>${LOGO}<h1>${esc(titulo)}</h1><p>${esc(texto)}</p><p><a href="/">Ir para o início</a></p></main>`);

const conta = eu => `<nav>${eu.admin ? '<a href="/admin">Pessoas</a>' : ''}<a href="/trocar-senha">Trocar senha</a><form method="post" action="/sair"><button>Sair</button></form></nav>`;

module.exports = { entrar, primeiroAcesso, adminCriado, trocarSenha, admin, mensagem, conta };
