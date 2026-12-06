"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const moeda = (v) => brl.format(Number(v));
const dataBR = (iso) => iso ? iso.split("-").reverse().join("/") : "";
const hojeISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ROTULOS = {
  pago: "Paga", atrasado: "Atrasada", vence_hoje: "Vence hoje",
  agendado: "Agendada", a_vencer: "A vencer",
};

const estado = {
  mes: hojeISO().slice(0, 7),
  status: "",
  busca: "",
  aba: "contas",
  editando: null,
};

/* ---------------------------------------------------------------- API */
async function api(caminho, opcoes = {}) {
  const resp = await fetch(`/api${caminho}`, {
    headers: { "Content-Type": "application/json" },
    ...opcoes,
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
  });
  if (resp.status === 204) return null;
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(mensagemErro(dados));
  return dados;
}

function mensagemErro(dados) {
  if (typeof dados.detail === "string") return dados.detail;
  if (Array.isArray(dados.detail)) {
    return dados.detail.map((d) => d.msg.replace(/^Value error, /, "")).join(" ");
  }
  return "Não foi possível concluir a operação.";
}

/** Converte "1.234,56" ou "1234.56" para "1234.56". */
function lerValor(texto) {
  let t = String(texto).trim().replace(/[^\d.,]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return t;
}

function avisar(texto) {
  const el = $("#aviso");
  el.textContent = texto;
  el.classList.add("visivel");
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => el.classList.remove("visivel"), 2600);
}

/* ---------------------------------------------------------- renderização */
function nomeMes(mes) {
  const [a, m] = mes.split("-").map(Number);
  const t = new Date(a, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function mudarMes(delta) {
  const [a, m] = estado.mes.split("-").map(Number);
  const d = new Date(a, m - 1 + delta, 1);
  estado.mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  carregar();
}

async function carregar() {
  $("#mesAtual").textContent = nomeMes(estado.mes);
  const params = new URLSearchParams({ mes: estado.mes });
  if (estado.status) params.set("status", estado.status);
  if (estado.busca) params.set("busca", estado.busca);
  const [resumo, contas, parcelamentos] = await Promise.all([
    api(`/resumo?mes=${estado.mes}`),
    api(`/contas?${params}`),
    api("/parcelamentos"),
  ]);
  desenharResumo(resumo);
  desenharContas(contas);
  desenharParcelamentos(parcelamentos);
  atualizarCategorias(resumo, parcelamentos);
}

function desenharResumo(r) {
  const cartoes = [
    ["Total do mês", moeda(r.total_mes), ""],
    ["Pago", moeda(r.pago_mes), "ok"],
    ["Em aberto", moeda(r.em_aberto_mes), "", r.agendado_mes > 0 ? `${moeda(r.agendado_mes)} agendado` : ""],
    ["Próximos 7 dias", moeda(r.proximos_7_dias_valor), "", `${r.proximos_7_dias_quantidade} conta(s)`],
    ["Atrasadas", moeda(r.atrasados_valor), r.atrasados_quantidade ? "alerta" : "", `${r.atrasados_quantidade} conta(s)`],
  ];
  $("#cartoes").innerHTML = cartoes.map(([t, v, c, s]) =>
    `<div class="cartao ${c}"><span>${t}</span><strong>${v}</strong>${s ? `<small>${s}</small>` : ""}</div>`
  ).join("");
}

function textoPrazo(c) {
  if (c.status === "pago") return `paga em ${dataBR(c.pago_em)}`;
  if (c.status === "agendado") return `agendada p/ ${dataBR(c.agendado_para)}`;
  const d = c.dias_para_vencer;
  if (d < 0) return `${-d} dia(s) de atraso`;
  if (d === 0) return "hoje";
  return `em ${d} dia(s)`;
}

function desenharContas(contas) {
  $("#semContas").hidden = contas.length > 0;
  $("#listaContas").innerHTML = contas.map((c) => {
    const parcela = c.parcela_total ? `<span class="tag-parcela">${c.parcela_numero}/${c.parcela_total}</span>` : "";
    const sub = [c.beneficiario, c.observacao].filter(Boolean).map(esc).join(" · ");
    const acoes = c.status === "pago"
      ? `<button class="link" data-acao="desfazer" title="Desfazer pagamento" data-id="${c.id}">Desfazer</button>`
      : `${c.agendado_para
          ? `<button class="link" data-acao="desagendar" title="Cancelar agendamento" data-id="${c.id}">Desagendar</button>`
          : `<button class="link" data-acao="agendar" data-id="${c.id}">Agendar</button>`}
         <button class="link" data-acao="pagar" data-id="${c.id}">Pagar</button>`;
    return `<tr>
      <td>${dataBR(c.vencimento)}<br><small class="suave">${textoPrazo(c)}</small></td>
      <td class="desc">${esc(c.descricao)}${parcela}${sub ? `<small>${sub}</small>` : ""}</td>
      <td>${esc(c.categoria || "—")}</td>
      <td class="num">${moeda(c.valor)}</td>
      <td><span class="status ${c.status}">${ROTULOS[c.status]}</span></td>
      <td class="acoes">${acoes}
        ${c.linha_digitavel ? `<button class="link" data-acao="copiar" data-id="${c.id}" data-linha="${c.linha_digitavel}" title="Copiar linha digitável">Copiar</button>` : ""}
        <button class="link" data-acao="editar" data-id="${c.id}">Editar</button>
        <button class="link perigo" data-acao="excluir" data-id="${c.id}">Excluir</button>
      </td></tr>`;
  }).join("");
}

function desenharParcelamentos(lista) {
  $("#semParcelamentos").hidden = lista.length > 0;
  lista.sort((a, b) => (a.proximo_vencimento || "9999").localeCompare(b.proximo_vencimento || "9999"));
  $("#listaParcelamentos").innerHTML = lista.map((p) => {
    const pct = Math.round((p.pagas / p.quantidade) * 100);
    const restante = Number(p.valor_total) - Number(p.valor_pago);
    return `<article class="parc">
      <header>
        <h3>${esc(p.descricao)} ${p.beneficiario ? `<span class="info">· ${esc(p.beneficiario)}</span>` : ""}</h3>
        <div class="info">${p.pagas}/${p.quantidade} pagas · ${moeda(p.valor_pago)} de ${moeda(p.valor_total)}</div>
      </header>
      <div class="barra"><div style="width:${pct}%"></div></div>
      <div class="info">${p.proximo_vencimento ? `Próxima parcela: ${dataBR(p.proximo_vencimento)} · falta ${moeda(restante)}` : "Quitado 🎉"}</div>
      <div class="bolinhas" style="margin-top:.6rem">${p.parcelas.map((c) =>
        `<span class="status ${c.status}" title="${dataBR(c.vencimento)} · ${moeda(c.valor)} · ${ROTULOS[c.status]}">${c.parcela_numero}</span>`).join("")}</div>
      <div style="text-align:right;margin-top:.4rem">
        <button class="link perigo" data-acao="excluir-parc" data-id="${p.id}">Excluir parcelamento</button>
      </div>
    </article>`;
  }).join("");
}

function atualizarCategorias(resumo, parcelamentos) {
  const padrao = ["Moradia", "Energia", "Água", "Internet", "Cartão", "Educação", "Saúde", "Impostos", "Compras"];
  const todas = new Set([...padrao, ...Object.keys(resumo.por_categoria).filter((c) => c !== "Sem categoria")]);
  parcelamentos.forEach((p) => p.parcelas[0]?.categoria && todas.add(p.parcelas[0].categoria));
  $("#categorias").innerHTML = [...todas].sort().map((c) => `<option value="${esc(c)}">`).join("");
}

/* ------------------------------------------------------------- boleto */
function abrirBoleto(conta = null) {
  const f = $("#formBoleto");
  f.reset();
  $("#erroBoleto").textContent = "";
  $("#erroLinha").textContent = "";
  estado.editando = conta?.id ?? null;
  $("#tituloBoleto").textContent = conta ? "Editar conta" : "Novo boleto";
  f.agendar.closest("label").hidden = !!conta;
  if (conta) {
    for (const k of ["descricao", "beneficiario", "categoria", "observacao", "vencimento", "linha_digitavel"]) {
      f[k].value = conta[k] ?? "";
    }
    f.valor.value = Number(conta.valor).toFixed(2).replace(".", ",");
  } else {
    f.vencimento.value = hojeISO();
  }
  $("#dlgBoleto").showModal();
}

async function lerLinha() {
  const f = $("#formBoleto");
  $("#erroLinha").textContent = "";
  try {
    const d = await api("/boletos/ler", { method: "POST", body: { linha_digitavel: f.linha_digitavel.value } });
    if (Number(d.valor) > 0) f.valor.value = Number(d.valor).toFixed(2).replace(".", ",");
    if (d.vencimento) f.vencimento.value = d.vencimento;
    avisar("Valor e vencimento preenchidos pelo código.");
  } catch (e) {
    $("#erroLinha").textContent = e.message;
  }
}

async function salvarBoleto(f) {
  const corpo = {
    descricao: f.descricao.value.trim(),
    beneficiario: f.beneficiario.value.trim() || null,
    categoria: f.categoria.value.trim() || null,
    observacao: f.observacao.value.trim() || null,
    valor: lerValor(f.valor.value),
    vencimento: f.vencimento.value,
    linha_digitavel: f.linha_digitavel.value.trim() || null,
  };
  if (estado.editando) {
    await api(`/contas/${estado.editando}`, { method: "PATCH", body: corpo });
    avisar("Conta atualizada.");
  } else {
    if (f.agendar.checked) corpo.agendado_para = f.agendado_para.value || corpo.vencimento;
    await api("/contas", { method: "POST", body: corpo });
    avisar("Boleto cadastrado.");
  }
}

/* -------------------------------------------------------- parcelamento */
function abrirParcelamento() {
  const f = $("#formParcelamento");
  f.reset();
  f.primeiro_vencimento.value = hojeISO();
  $("#erroParcelamento").textContent = "";
  previa();
  $("#dlgParcelamento").showModal();
}

function somarMeses(iso, meses, dia) {
  const [a, m] = iso.split("-").map(Number);
  const alvo = new Date(a, m - 1 + meses, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(dia, ultimo));
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(alvo.getDate()).padStart(2, "0")}`;
}

function previa() {
  const f = $("#formParcelamento");
  const n = parseInt(f.quantidade.value, 10);
  const valor = Number(lerValor(f.valor.value));
  const inicio = f.primeiro_vencimento.value;
  if (!n || n < 1 || n > 120 || !valor || !inicio) { $("#previa").innerHTML = ""; return; }
  const centavos = Math.round(valor * 100);
  const valores = f.modo.value === "total"
    ? (() => { const base = Math.floor(centavos / n); return Array.from({ length: n }, (_, i) => i === 0 ? base + centavos % n : base); })()
    : Array(n).fill(centavos);
  const dia = Number(inicio.slice(8, 10));
  const passo = Number(f.intervalo_meses.value);
  const total = valores.reduce((s, v) => s + v, 0);
  $("#previa").innerHTML = `<strong>${n}× — total ${moeda(total / 100)}</strong><br>` +
    valores.map((v, i) => `${i + 1}ª: ${dataBR(somarMeses(inicio, i * passo, dia))} — ${moeda(v / 100)}`).join("<br>");
}

async function salvarParcelamento(f) {
  const valor = lerValor(f.valor.value);
  const corpo = {
    descricao: f.descricao.value.trim(),
    beneficiario: f.beneficiario.value.trim() || null,
    categoria: f.categoria.value.trim() || null,
    quantidade: parseInt(f.quantidade.value, 10),
    primeiro_vencimento: f.primeiro_vencimento.value,
    intervalo_meses: parseInt(f.intervalo_meses.value, 10),
    agendar_no_vencimento: f.agendar_no_vencimento.checked,
    [f.modo.value === "total" ? "valor_total" : "valor_parcela"]: valor,
  };
  const p = await api("/parcelamentos", { method: "POST", body: corpo });
  avisar(`${p.quantidade} parcelas geradas.`);
}

/* ------------------------------------------------------- agendar/pagar */
let acaoData = null;
function pedirData(titulo, texto, padrao, acao) {
  const f = $("#formData");
  $("#tituloData").textContent = titulo;
  $("#textoData").textContent = texto;
  f.data.value = padrao;
  acaoData = acao;
  $("#erroData").textContent = "";
  $("#dlgData").showModal();
}

async function executarAcao(botao) {
  const { acao, id } = botao.dataset;
  const conta = () => api(`/contas/${id}`);
  switch (acao) {
    case "agendar": {
      const c = await conta();
      const padrao = c.vencimento < hojeISO() ? hojeISO() : c.vencimento;
      pedirData("Agendar pagamento", `${c.descricao} — ${moeda(c.valor)}, vence em ${dataBR(c.vencimento)}`, padrao, async (data) => {
        await api(`/contas/${id}/agendar`, { method: "POST", body: { data } });
        avisar(`Pagamento agendado para ${dataBR(data)}.`);
      });
      return;
    }
    case "pagar": {
      const c = await conta();
      pedirData("Registrar pagamento", `${c.descricao} — ${moeda(c.valor)}`, hojeISO(), async (data) => {
        await api(`/contas/${id}/pagar`, { method: "POST", body: { data } });
        avisar("Pagamento registrado.");
      });
      return;
    }
    case "desagendar":
      await api(`/contas/${id}/agendar`, { method: "DELETE" });
      avisar("Agendamento cancelado.");
      break;
    case "desfazer":
      await api(`/contas/${id}/pagar`, { method: "DELETE" });
      avisar("Pagamento desfeito.");
      break;
    case "copiar":
      await navigator.clipboard.writeText(botao.dataset.linha);
      avisar("Linha digitável copiada.");
      return;
    case "editar":
      abrirBoleto(await conta());
      return;
    case "excluir":
      if (!confirm("Excluir esta conta?")) return;
      await api(`/contas/${id}`, { method: "DELETE" });
      avisar("Conta excluída.");
      break;
    case "excluir-parc":
      if (!confirm("Excluir o parcelamento e TODAS as suas parcelas?")) return;
      await api(`/parcelamentos/${id}`, { method: "DELETE" });
      avisar("Parcelamento excluído.");
      break;
  }
  carregar();
}

/* ----------------------------------------------------------- lembretes */
async function abrirLembretes() {
  $("#erroLembretes").textContent = "";
  const s = await api("/lembretes");
  const c = s.configuracao;
  const nomes = { email: `e-mail (${c.email_para.map(esc).join(", ")})`, telegram: "Telegram" };
  $("#lemConfig").innerHTML = c.canais.length
    ? `<p>Envio ${c.ativo ? `<b>todo dia às ${c.hora}</b>` : "<b>automático desligado</b>"} por ${c.canais.map((k) => nomes[k]).join(" e ")}.</p>
       <p>Avisa contas atrasadas, que vencem ou estão agendadas para hoje e as que vencem em até ${c.dias_antes} dia(s).
       ${c.sempre ? "" : "Nos dias sem nada a lembrar, não envia."}</p>
       <p>${s.enviado_hoje ? "✅ O lembrete de hoje já foi enviado." : "⏳ O lembrete de hoje ainda não foi enviado."}</p>`
    : `<p><b>Nenhum canal configurado.</b> Defina as variáveis de e-mail (<code>SMTP_HOST</code>, <code>SMTP_USUARIO</code>,
       <code>SMTP_SENHA</code>, <code>LEMBRETE_EMAIL_PARA</code>) ou do Telegram (<code>TELEGRAM_TOKEN</code>,
       <code>TELEGRAM_CHAT_ID</code>) e reinicie o app. Veja o README.</p>`;
  $("#btnEnviarAgora").disabled = !c.canais.length;
  $("#lemAssunto").textContent = s.previa.assunto;
  $("#lemTexto").textContent = s.previa.texto;
  $("#lemEnvios").innerHTML = s.ultimos_envios.length
    ? s.ultimos_envios.map((e) => `<li><span class="${e.sucesso ? "ok" : "falha"}">${e.sucesso ? "✓" : "✗"}</span>
        <span>${dataBR(e.data)} · ${e.canal === "-" ? "" : esc(e.canal) + " · "}${esc(e.detalhe || "")}${e.automatico ? "" : " (manual)"}</span></li>`).join("")
    : `<li class="suave">Nenhum envio ainda.</li>`;
  if (!$("#dlgLembretes").open) $("#dlgLembretes").showModal();
}

async function enviarLembreteAgora() {
  const r = await api("/lembretes/enviar", { method: "POST" });
  const falhas = r.filter((e) => !e.sucesso);
  await abrirLembretes();
  if (falhas.length) throw new Error(falhas.map((f) => `${f.canal}: ${f.detalhe}`).join(" · "));
  avisar("Lembrete enviado.");
}

/* ------------------------------------------------------------- eventos */
function ligarFormulario(form, dialogo, erro, salvar) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (e.submitter?.value === "cancel") { dialogo.close(); return; }
    erro.textContent = "";
    try {
      await salvar(form);
      dialogo.close();
      carregar();
    } catch (err) {
      erro.textContent = err.message;
    }
  });
}

ligarFormulario($("#formBoleto"), $("#dlgBoleto"), $("#erroBoleto"), salvarBoleto);
ligarFormulario($("#formParcelamento"), $("#dlgParcelamento"), $("#erroParcelamento"), salvarParcelamento);
ligarFormulario($("#formData"), $("#dlgData"), $("#erroData"), (f) => acaoData(f.data.value));

$("#formLembretes").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (e.submitter?.value === "cancel") { $("#dlgLembretes").close(); return; }
  $("#erroLembretes").textContent = "";
  try { await enviarLembreteAgora(); } catch (err) { $("#erroLembretes").textContent = err.message; }
});
$("#btnLembretes").onclick = () => abrirLembretes().catch((err) => avisar(err.message));
$("#btnNovoBoleto").onclick = () => abrirBoleto();
$("#btnNovoParcelamento").onclick = abrirParcelamento;
$("#btnCalendario").onclick = () => { location.href = "/api/calendario.ics"; };
$("#btnLerLinha").onclick = lerLinha;
$("#mesAnterior").onclick = () => mudarMes(-1);
$("#mesSeguinte").onclick = () => mudarMes(1);
$("#formParcelamento").addEventListener("input", previa);
$("#formBoleto").agendado_para.addEventListener("input", (e) => { $("#formBoleto").agendar.checked = !!e.target.value; });

$("#filtroStatus").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  $$("#filtroStatus button").forEach((x) => x.classList.toggle("ativo", x === b));
  estado.status = b.dataset.status;
  carregar();
});

let tempoBusca;
$("#busca").addEventListener("input", (e) => {
  clearTimeout(tempoBusca);
  tempoBusca = setTimeout(() => { estado.busca = e.target.value.trim(); carregar(); }, 250);
});

$$(".abas button").forEach((b) => b.addEventListener("click", () => {
  $$(".abas button").forEach((x) => x.classList.toggle("ativa", x === b));
  $("#abaContas").hidden = b.dataset.aba !== "contas";
  $("#abaParcelamentos").hidden = b.dataset.aba !== "parcelamentos";
}));

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-acao]");
  if (b) executarAcao(b).catch((err) => avisar(err.message));
});

carregar().catch((err) => avisar(err.message));
