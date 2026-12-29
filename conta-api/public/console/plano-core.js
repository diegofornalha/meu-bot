// Regra do painel "Assinar o Pro" no console › Plano. Puro (sem DOM): o console.js importa, o teste também.
// A API (postAssinatura, src/rotas/pagamentos.ts) só recusa quando há assinatura ACTIVE do Pro E o Pro está ativo;
// a tela segue a mesma regra.

/** O símbolo que entra no lugar da data e da contagem para quem tem o Pro sem prazo, e o texto que o explica. */
export const INFINITO = "∞", SEM_PRAZO = "sem prazo (super admin)";
/** O "∞" nos add-ons do super admin: a API já entrega todos os do catálogo (licencaDoSuper), os de hoje e os que entrarem. */
export const TODOS_ADDONS = "todos os add-ons, os de hoje e os que vierem (super admin)";
/** O "∞" nos limites de devices e de máquinas do super admin: a API não aplica limite a ele (limiteDoPapel). */
export const SEM_LIMITE = "sem limite (super admin)";
/** A licença entregue é a de um super admin (`semPrazo: true`, licencaDoSuper na API): Pro que nunca vence. */
export const semPrazo = (licenca) => licenca?.semPrazo === true;

/**
 * `pagoAtivo`: a conta tem a assinatura do Pro em andamento e o Pro valendo (o painel some).
 * `proSemAssinatura`: Pro valendo sem assinatura ativa (liberado pelo admin, ou cancelado com o mês ainda pago):
 * o painel aparece com o aviso de que o prazo atual não é encurtado.
 * `semPrazo` (só vem quando é true): conta de super admin, com o Pro sem prazo; o painel some e não há aviso, porque
 * não há o que assinar (a API recusa com 409).
 */
export function estadoAssinaturaPro(licenca, assinaturas) {
  if (semPrazo(licenca)) return { pagoAtivo: false, proSemAssinatura: false, semPrazo: true };
  const proAtivo = licenca?.plan === "pro" && licenca?.status === "active";
  const assina = (Array.isArray(assinaturas) ? assinaturas : []).some((a) => a?.status === "ACTIVE" && (a.produto === null || a.produto === undefined));
  return { pagoAtivo: proAtivo && assina, proSemAssinatura: proAtivo && !assina };
}

/**
 * A promoção do primeiro mês que a API mandou em `conta.promo` ({precoCentavos, ate, cupom}), conferida campo a campo;
 * null quando não veio, veio fora da forma ou o prazo já passou (a tela fica aberta e o prazo acaba).
 */
export function promoNaTela(promo, agoraMs = Date.now()) {
  if (promo === null || typeof promo !== "object") return null;
  const { precoCentavos, ate, cupom } = promo;
  if (!Number.isInteger(precoCentavos) || precoCentavos <= 0 || typeof cupom !== "string" || cupom === "" || typeof ate !== "string") return null;
  const fim = Date.parse(ate);
  if (Number.isNaN(fim) || fim < agoraMs) return null;
  return { precoCentavos, ate, cupom };
}

/**
 * A promoção mensal (`conta.ofertaMensal`) para um item ("pro" ou o nome do produto) que custa `centavos`: quanto sai o
 * primeiro mês, até quando e o cupom. null quando não veio, fechou, o preço não é o dela ou a conta já assinou o item.
 */
export function ofertaDoItem(oferta, id, centavos, agoraMs = Date.now()) {
  if (oferta === null || typeof oferta !== "object" || oferta.preco !== centavos || !Array.isArray(oferta.jaAssinou) || oferta.jaAssinou.includes(id)) return null;
  return promoNaTela(oferta, agoraMs);
}

/** "R$ 1" para valor redondo, "R$ 1,50" para o resto: o preço como o site o escreve. */
export const reaisCurto = (centavos) => `R$ ${centavos % 100 === 0 ? String(centavos / 100) : (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const HORA = 60 * 60 * 1000, DIA = 24 * HORA;
/**
 * Quando o plano acaba, em ms: o `expiresAt` e, sem ele, o `trialEnd` só enquanto o plano está em teste (num plano
 * ativo sem vencimento a data do teste é sobra antiga; a licença vale por `expiresAt`); null sem data válida.
 */
export function fimDoPlano(licenca) { const fim = Date.parse(licenca?.expiresAt ?? (licenca?.status === "trialing" ? licenca?.trialEnd : null) ?? ""); return Number.isNaN(fim) ? null : fim; }
/**
 * Quantos dias faltam para o plano acabar, arredondando para cima (negativo depois de vencido); null sem data.
 * É a conta única de "dias que faltam" do console: a página Plano e a lista do admin (`fase`) usam esta.
 */
export function diasAteOFim(licenca, agoraMs) { const fim = fimDoPlano(licenca); return fim === null ? null : Math.ceil((fim - agoraMs) / DIA); }
/**
 * A contagem regressiva do plano, para o cabeçalho da página Plano: quanto falta para o teste ou o Pro acabar.
 * Conta dias cheios que ainda faltam (arredonda para cima); no último dia conta as horas; vencido, diz há quanto tempo.
 * Sem prazo (free, ou Pro sem data) devolve null. `tom`: "mau" vencido ou nas últimas 24 h, "ok" no resto.
 * Super admin (`semPrazo`): "∞ sem prazo", sejam quais forem as datas.
 */
export function contagemRegressiva(licenca, agoraMs) {
  if (semPrazo(licenca)) return { texto: `${INFINITO} sem prazo`, tom: "ok" };
  const fim = fimDoPlano(licenca);
  if (fim === null) return null;
  const teste = licenca?.status === "trialing";
  if (!teste && !(licenca?.plan === "pro" && licenca?.status === "active")) return null;
  const de = teste ? "de teste" : "do Pro";
  const falta = fim - agoraMs;
  if (falta <= 0) { const d = Math.floor(-falta / DIA); return { texto: d === 0 ? `${teste ? "teste" : "Pro"} venceu hoje` : `${teste ? "teste" : "Pro"} venceu há ${d} dia${d === 1 ? "" : "s"}`, tom: "mau" }; }
  if (falta <= DIA) { const h = Math.ceil(falta / HORA); return { texto: h <= 1 ? `falta menos de 1 hora ${de}` : `faltam ${h} horas ${de}`, tom: "mau" }; }
  return { texto: `faltam ${diasAteOFim(licenca, agoraMs)} dias ${de}`, tom: "ok" };
}

/**
 * A fase da conta, para o admin acompanhar na lista: trial (dias restantes), trial vencido, Pro ativo, expirado, free.
 * Conta de super admin (`semPrazo`): "Pro · ∞".
 */
export function fase(l, agora = Date.now()) {
  if (semPrazo(l)) return { texto: `Pro · ${INFINITO}`, tom: "ok" };
  const dias = diasAteOFim(l, agora); // a mesma conta da contagem regressiva da página Plano
  if (l.status === "trialing") return dias === null ? { texto: "Trial", tom: "ok" } : dias >= 0 ? { texto: `Trial · ${dias === 0 ? "último dia" : `${dias} dia${dias === 1 ? "" : "s"}`}`, tom: "ok" } : { texto: `Trial venceu há ${-dias} dia${dias === -1 ? "" : "s"}`, tom: "mau" };
  if (l.status === "active" && l.plan === "pro") return dias !== null && dias < 0 ? { texto: `Pro venceu há ${-dias} dia${dias === -1 ? "" : "s"}`, tom: "mau" } : { texto: dias === null ? "Pro ativo" : `Pro · ${dias} dia${dias === 1 ? "" : "s"}`, tom: "ok" };
  if (l.status === "expired") return { texto: "Expirado", tom: "mau" };
  return { texto: "Free", tom: "" };
}

/**
 * O que o "Assinar" manda à API além dos ids do GA4. Add-on: só o `produto`. Pro com a promoção na tela: `promo: true`
 * (se o prazo acabou, a API recusa em vez de abrir o preço cheio sem avisar), ou `semPromo: true` quando a pessoa
 * escolheu pagar por Pix, sem o desconto (o cupom só vale no cartão).
 */
export function pedidoAssinar(produto, promoMostrada, semPromo = false, cupom = false, org = null, oferta = null) {
  // Promoção mensal na tela (`ofertaDoItem`): `oferta: true` junto do pedido normal; se ela acabou, a API recusa. Não vale
  // com o "Tenho um cupom" nem quando a pessoa preferiu o Pix, e a promoção do primeiro mês do Pro, menor, vem antes.
  if (oferta !== null && !semPromo && cupom === false && (promoMostrada ?? null) === null) return { ...pedidoAssinar(produto, null, false, false, org), oferta: true };
  // Usuário de organização: o pedido diz para qual organização é a vaga.
  if (produto !== null && produto !== undefined) return typeof org === "string" && org !== "" ? { produto, org } : { produto };
  // "Tenho um cupom" › Cartão (`true`): a pessoa vai direto à página de pagamento e digita o código lá.
  // "Tenho um cupom" › Pix (`{pix: código}`): o nosso servidor confere o código e abre o Pix do primeiro mês.
  // Os dois valem no lugar da promoção da tela.
  if (cupom === true) return { cupom: true };
  if (cupom !== null && typeof cupom === "object" && typeof cupom.pix === "string" && cupom.pix.trim() !== "") return { cupom: true, pix: true, codigo: cupom.pix.trim() };
  if (promoMostrada === null || promoMostrada === undefined) return {};
  return semPromo ? { semPromo: true } : { promo: true };
}

/**
 * As vagas de máquina da conta, para a tela explicar a conta: `limite` é o total em vigor, `extras` quantas delas
 * são máquinas extras pagas e `cortesias` quantas são cortesia do suporte; o resto é o que o plano inclui. Valores
 * fora da forma (API antiga) viram 1 e 0.
 */
export function vagasDeMaquina(limite, extras, cortesias = 0) {
  const total = Number.isInteger(limite) && limite >= 1 ? limite : 1;
  const pagas = Number.isInteger(extras) && extras >= 0 ? Math.min(extras, total - 1) : 0;
  const cortesia = Number.isInteger(cortesias) && cortesias >= 0 ? Math.min(cortesias, total - 1 - pagas) : 0;
  const inclusas = total - pagas - cortesia;
  const partes = [`${inclusas} inclusa${inclusas === 1 ? "" : "s"}`, ...(cortesia > 0 ? [`${cortesia} de cortesia`] : []), ...(pagas > 0 ? [`${pagas} extra${pagas === 1 ? "" : "s"}`] : [])];
  return { total, inclusas, extras: pagas, cortesias: cortesia, detalhe: partes.length === 1 ? "" : partes.join(" + ") };
}

/**
 * As vagas de device da conta, como `vagasDeMaquina`: `limite` é o total em vigor (licenca.deviceLimit, que a API já
 * entrega somado) e `extras` quantas delas são devices extras pagos.
 */
export function vagasDeDevice(limite, extras, cortesias = 0) {
  const v = vagasDeMaquina(limite, extras, cortesias);
  const partes = [`${v.inclusas} incluso${v.inclusas === 1 ? "" : "s"}`, ...(v.cortesias > 0 ? [`${v.cortesias} de cortesia`] : []), ...(v.extras > 0 ? [`${v.extras} extra${v.extras === 1 ? "" : "s"}`] : [])];
  return { ...v, detalhe: partes.length === 1 ? "" : partes.join(" + ") };
}

/**
 * Por que a conta não pode criar uma organização agora, para a tela "Nova organização": o texto e o caminho (`ir`).
 * `orgCriar` é o `conta.orgCriar` da API ({limite, donaDe, motivo}); null quando pode criar (ou a API é antiga).
 */
export function bloqueioDeOrg(orgCriar) {
  if (orgCriar?.motivo === "sem-pro") return { texto: "Criar organização faz parte do Pro assinado. O teste grátis não inclui: assine o Pro e crie a sua.", ir: { rotulo: "Ver o Pro", caminho: "/account/plan" } };
  if (orgCriar?.motivo === "no-limite") return { texto: orgCriar.limite === 1 ? "A sua conta já tem uma organização, e o plano inclui uma. Para criar outra, fale com o suporte." : `A sua conta já tem ${orgCriar.donaDe} organizações, o limite dela. Para criar outra, fale com o suporte.`, ir: { rotulo: "Falar com o suporte", caminho: "/account/support" } };
  return null;
}

/**
 * O aviso da lista de Macs vazia: como um Mac entra na conta e que cada ambiente tem a sua lista. O console de staging
 * só conhece quem entrou pelo app de teste; o de produção, quem entrou pelo app meu-bot.
 */
export function semDevices(canal) {
  return canal === "staging"
    ? "Nenhum Mac ainda neste ambiente de teste. Um Mac aparece aqui quando você entra com esta conta no app meu-bot-staging. Quem entrou só pelo app meu-bot (produção) aparece no console de produção, não aqui."
    : "Nenhum Mac ainda. Um Mac aparece aqui quando você entra com esta conta no app meu-bot desse Mac. Se o app está aberto e nada aparece, saia da conta no app e entre de novo.";
}
/**
 * "Macs: cursor, notebook. Máquinas: meu-box-2." para a Visão geral; null quando a conta não é usada em lugar nenhum.
 * `linhas` são as de `linhasDeMaquinas`; Mac pendente entra com "(pendente)".
 */
export function resumoDeUso(devices, linhas) {
  const macs = (Array.isArray(devices) ? devices : []).map((d) => `${d.name || String(d.id).slice(0, 8)}${d.status === "pending" ? " (pendente)" : ""}`);
  const maqs = (Array.isArray(linhas) ? linhas : []).map((l) => l.nome);
  if (macs.length === 0 && maqs.length === 0) return null;
  return [macs.length > 0 ? `Macs com o app: ${macs.join(", ")}.` : "Nenhum Mac com o app.", maqs.length > 0 ? `Máquinas do agente: ${maqs.join(", ")}.` : "Nenhuma máquina do agente."].join(" ");
}

/**
 * As linhas da lista "Máquinas que você usa" (Devices): primeiro as que usam a licença da conta (`maquinas`), depois as
 * que a pessoa abre pelo app e rodam com a licença do admin (`maquinasVistas`). Só as primeiras ocupam vaga; `ocupadas`
 * é a conta de vagas, igual à do servidor (tirada segura a vaga até a última emissão vencer).
 */
export function linhasDeMaquinas(maquinas, vistas, agoraMs = Date.now()) {
  const ocupa = (m) => !m.desvinculadaEm || (typeof m.proAte === "string" && Date.parse(m.proAte) > agoraMs);
  const nome = (m) => (typeof m.apelido === "string" && m.apelido !== "" ? m.apelido : `máquina ${String(m.id).slice(0, 8)}`);
  const daConta = (Array.isArray(maquinas) ? maquinas : []).map((m) => ({ id: m.id, nome: nome(m), selo: !m.desvinculadaEm ? "Em uso" : ocupa(m) ? "Tirada · vaga presa" : "Tirada", tom: !m.desvinculadaEm ? "ok" : "", valeAte: m.proAte ?? null, acao: !m.desvinculadaEm ? "tirar-licenca" : null, ocupaVaga: ocupa(m) }));
  const ids = new Set(daConta.map((l) => l.id));
  const doAdmin = (Array.isArray(vistas) ? vistas : []).filter((v) => v && !ids.has(v.id)).map((v) => ({ id: v.id, nome: nome(v), selo: "Em uso · licença do admin", tom: "ok", valeAte: null, acao: "tirar-da-lista", ocupaVaga: false }));
  return { linhas: [...daConta, ...doAdmin], ocupadas: daConta.filter((l) => l.ocupaVaga).length, semVaga: doAdmin.length };
}

/** A máquina extra vale junto com o Pro: só quem tem o Pro valendo (pago ou em teste, sem ter vencido) pode adicionar. O super admin não: já não tem limite. */
export function podeAdicionarMaquina(licenca, agoraMs = Date.now()) {
  if (semPrazo(licenca)) return false; // super admin: máquinas sem limite, nada a comprar
  if (licenca?.plan !== "pro" || (licenca.status !== "active" && licenca.status !== "trialing")) return false;
  const fim = fimDoPlano(licenca);
  return fim === null || fim > agoraMs;
}

/**
 * O painel de um add-on que a conta JÁ tem, na página Plano. Pagar um add-on tem dois passos: o pagamento o ativa na
 * conta na hora, mas ele só aparece no app depois de liberado na máquina, e isso é um pedido que o suporte atende
 * ("Liberar na máquina"). `liberacoes` é o `conta.liberacoes` da API ({produto, aberta}, um item por add-on que teve
 * esse pedido). O Pro não passa por aqui: ele não tem o segundo passo.
 * - pedido aberto: o painel aparece sempre (não só na volta do pagamento), dizendo o que falta e com quem está;
 * - pedido atendido: só na volta do pagamento (`voltou`), dizendo que o suporte marcou a liberação como feita (o
 *   "Atender" do admin só fecha o pedido: a tela não afirma o estado da máquina);
 * - sem pedido conhecido (API antiga, add-on concedido pelo admin): só na volta do pagamento, sem afirmar em que pé
 *   está a máquina.
 * Devolve null quando não há o que mostrar. Nenhum texto promete prazo nem aviso (não existe envio automático).
 *
 * `base`: o nome do app base, quando o add-on é um adicional de outro (`adicionalDe` do item do Marketplace). O
 * adicional não tem o segundo passo: vale no app base sozinho, e o painel só aparece na volta do pagamento.
 *
 * `semLiberar`: o add-on vale pela conta (`semLiberar` do item em `cfg.addons`; no servidor, `semLiberarNaMaquina`).
 * A compra não abre pedido de liberação: é o app que o reconhece, ao reler a conta. O painel só aparece na volta do
 * pagamento e diz onde olhar, sem falar em suporte nem em máquina.
 */
export function avisoAddonPago(rotulo, nome, liberacoes, voltou, base = null, semLiberar = false) {
  const l = (Array.isArray(liberacoes) ? liberacoes : []).find((x) => x && x.produto === nome) ?? null;
  const pago = `Pagamento confirmado: o ${rotulo} está ativo nesta conta.`;
  if (typeof base === "string" && base !== "") return voltou === true ? { estado: "adicional", texto: `${pago} Ele passa a valer no ${base} em até 5 minutos, sem nada para instalar.` } : null;
  if (semLiberar === true) return voltou === true ? { estado: "da-conta", texto: `${pago} Ele não depende de liberação do suporte: no app meu-bot, abra a página Módulos e, se o cartão dele ainda mostrar "Assinar", toque em "Já assinei: conferir".` } : null;
  if (l !== null && l.aberta === true) return { estado: "falta-maquina", texto: `${pago} Falta um passo para ele aparecer no app: a liberação na sua máquina. O pedido já está com o suporte. Quando for liberado, ele aparece na página Módulos do app.` };
  if (voltou !== true) return null;
  if (l !== null && l.aberta === false) return { estado: "liberado", texto: `${pago} O suporte já marcou a liberação na sua máquina como feita: ele deve aparecer na página Módulos do app. Se não aparecer, fale com o suporte.` };
  return { estado: "sem-pedido", texto: `${pago} Ele aparece no app depois de liberado na sua máquina; se não aparecer, fale com o suporte.` };
}

/** Com o Pro valendo sem assinatura, a oferta só volta quando faltam estes dias ou menos para ele acabar. */
export const DIAS_PARA_OFERTAR = 7;
/**
 * O painel "Assinar o Pro" aparece? Quem já tem o Pro não vê oferta do que já tem:
 * - super admin (sem prazo) e assinatura em andamento: nunca;
 * - Pro valendo sem assinatura (liberado pelo admin, ou cancelado com o mês pago): só nos últimos DIAS_PARA_OFERTAR
 *   dias, para a pessoa assinar antes de ficar sem; Pro sem data de fim não vê;
 * - teste grátis, teste vencido, expirado e free: sempre.
 */
export function ofertaDoProAparece(licenca, assinaturas, agoraMs) {
  const e = estadoAssinaturaPro(licenca, assinaturas);
  if (e.semPrazo === true || e.pagoAtivo) return false;
  if (!e.proSemAssinatura) return true;
  const dias = diasAteOFim(licenca, agoraMs);
  return dias !== null && dias <= DIAS_PARA_OFERTAR;
}

/**
 * O que a Visão geral oferece no topo a quem já não vê a oferta do Pro: os add-ons do catálogo que a conta ainda não
 * tem (Finanças e os que vierem). Enquanto a oferta do Pro está na tela, nada: uma oferta por vez.
 */
export function addonsNaVisaoGeral(ofertaDoPro, produtos, addons) {
  if (ofertaDoPro) return [];
  const tem = Array.isArray(produtos) ? produtos : [];
  return (Array.isArray(addons) ? addons : []).filter((a) => a && !tem.includes(a.nome));
}

/**
 * A linha "De R$ 97 por R$ 47 por mês" de uma unidade extra: só quando o catálogo traz o preço de tabela (`deCentavos`)
 * e ele é maior que o preço cobrado; senão null (a tela mostra só o preço).
 */
export function deParaDoExtra(extra) {
  const de = extra?.deCentavos, por = extra?.centavos;
  return Number.isInteger(de) && Number.isInteger(por) && de > por && por > 0 ? { de: reaisCurto(de), por: reaisCurto(por) } : null;
}

/** Onde o painel "Assinar o Pro" fica na página aberta: na vaga do Plano ou do Marketplace quando a pessoa está numa delas; no topo da Visão geral em qualquer outra. */
export function vagaDoAssinar(secao) {
  return secao === "plan" ? "pl-assinar-vaga" : secao === "marketplace" ? "mk-assinar-vaga" : "ov-assinar-vaga";
}

/** "Você usa o Pro pela organização Acme, até 20 de dez." para o Plano e a Visão geral; null quando o Pro é da própria conta. `data` formata a data. */
export function proPelaOrgTexto(proPelaOrg, data) {
  if (proPelaOrg === null || typeof proPelaOrg !== "object" || typeof proPelaOrg.nome !== "string") return null;
  return `Você usa o Pro pela organização ${proPelaOrg.nome}${proPelaOrg.ate ? `, até ${data(proPelaOrg.ate)}` : ""}. Ele vale enquanto você fizer parte dela e o Pro de quem é a dona estiver ativo.`;
}
/** As organizações em que a conta é dona ou admin (`conta.orgs`): só nelas ela pode adicionar usuários. */
export function orgsQueGerencia(conta) {
  return (Array.isArray(conta?.orgs) ? conta.orgs : []).filter((o) => o && (o.papel === "dona" || o.papel === "admin"));
}
/**
 * O resumo dos usuários de uma organização (`GET /orgs/:slug`): quantos estão em uso de quantos ela tem, de onde vêm
 * os lugares e quantos convidados ainda não entraram. `livres` é o que sobra para convidar.
 */
export function usuariosDaOrg(o) {
  const total = Number.isInteger(o?.assentos) ? o.assentos : 1, pagos = Number.isInteger(o?.assentosPagos) ? o.assentosPagos : 0, cortesia = Number.isInteger(o?.assentosCortesia) ? o.assentosCortesia : 0, inclusos = Number.isInteger(o?.assentosInclusos) ? o.assentosInclusos : total - pagos - cortesia;
  const ocupados = Number.isInteger(o?.ocupados) ? o.ocupados : 0, convidados = (Array.isArray(o?.membros) ? o.membros : []).filter((m) => m.status !== "ativo").length;
  const partes = [`${inclusos} incluso${inclusos === 1 ? "" : "s"}`, ...(cortesia > 0 ? [`${cortesia} de cortesia`] : []), ...(pagos > 0 ? [`${pagos} pago${pagos === 1 ? "" : "s"}`] : [])];
  const origem = partes.length === 1 ? (inclusos === 1 ? "o seu, incluso" : `${inclusos} inclusos`) : partes.join(" + ");
  return { livres: Math.max(0, total - ocupados), semCobertura: Math.max(0, ocupados - total), texto: `${ocupados} de ${total} usuário${total === 1 ? "" : "s"} em uso (${origem})${convidados > 0 ? ` · ${convidados} ainda sem entrar` : ""}.` };
}
/** Na volta do pagamento de um usuário: a vaga nova já chegou à organização? `antes` = quantos pagos ela tinha ao sair para pagar. */
export function assentoChegou(org, antes) {
  return Number.isInteger(antes) && Number.isInteger(org?.assentosPagos) && org.assentosPagos > antes;
}

/**
 * O texto do painel de contratar uma unidade extra, na página do item: só o que a ficha acima não diz. A ficha já tem
 * o nome, o que é e o preço; aqui fica a situação desta conta (quanto o plano cobre agora, quem está esperando vaga) e
 * como o pagamento funciona. `tipo`: "maquina" ou "device"; `vagas` vem de vagasDeMaquina/vagasDeDevice.
 */
export function situacaoDaUnidade(tipo, vagas, pendentes = 0) {
  const total = vagas?.total ?? 1, detalhe = vagas?.detalhe ? ` (${vagas.detalhe})` : "";
  const cobre = tipo === "device" ? `Hoje o seu plano cobre ${total} Mac${total === 1 ? "" : "s"} com o app${detalhe}.` : `Hoje o seu plano cobre ${total} máquina${total === 1 ? "" : "s"}${detalhe}.`;
  const fila = tipo === "device" && pendentes > 0 ? ` Você tem ${pendentes} Mac${pendentes === 1 ? "" : "s"} esperando vaga: com o pagamento confirmado, o que pediu primeiro entra sozinho.` : "";
  return `${cobre}${fila} O pagamento é feito na página segura da AbacatePay, a vaga abre assim que ele é confirmado, e você cancela quando quiser.`;
}
/**
 * O texto do painel de contratar um app, na página do item: o que a ficha não diz (como paga, quando entra, como cancela).
 * `base`: o nome do app base, quando o item é um adicional dele (não há liberação na máquina da pessoa).
 * `semLiberar`: o item vale pela conta (como em `avisoAddonPago`): o app o reconhece sozinho, sem pedido ao suporte.
 */
export function situacaoDoApp(rotulo, base = null, semLiberar = false) {
  if (typeof base === "string" && base !== "") return `Assinatura mensal, somada à do ${base}. O pagamento é feito na página segura da AbacatePay, e o ${rotulo} passa a valer no ${base} em até 5 minutos depois de confirmado, sem nada para instalar. Você cancela quando quiser e ele continua até o fim do mês pago.`;
  if (semLiberar === true) return `Assinatura à parte do Pro. O pagamento é feito na página segura da AbacatePay, e o ${rotulo} entra nesta conta assim que o pagamento é confirmado. Ele não depende de liberação do suporte: o app meu-bot o reconhece pela sua conta, na página Módulos. Você cancela quando quiser e o acesso continua até o fim do mês pago.`;
  return `Assinatura à parte do Pro. O pagamento é feito na página segura da AbacatePay, e o ${rotulo} entra nesta conta assim que o pagamento é confirmado; para ele aparecer no app, o suporte ainda o libera na sua máquina. Você cancela quando quiser e o acesso continua até o fim do mês pago.`;
}

/**
 * O item do Marketplace como o Analytics o conhece: o mesmo `item_id` que o servidor manda no `purchase` (compraGa4:
 * "pro-mensal", "meu-bot-finance-mensal", "extra-maquina-mensal"), para a vitrine, o clique e a compra se ligarem.
 */
export function itemGa(item) {
  const id = typeof item?.id === "string" ? item.id : "";
  return { item_id: `${id}-mensal`, item_name: typeof item?.nome === "string" ? item.nome : id, item_category: typeof item?.tipo === "string" ? item.tipo : "" };
}

/**
 * O selo de um item do Marketplace para esta conta: `tem` (já tem), `teste` (o Pro em teste grátis), `falta-liberar`
 * (app pago que o suporte ainda não liberou na máquina), `precisa-pro` (unidade extra sem o Pro valendo) ou
 * `disponivel`. `item` é a ficha entregue pelo config.js ({id, tipo}); super admin tem tudo.
 */
export function estadoDoItem(conta, item, data = (iso) => iso.slice(0, 10), agoraMs = Date.now()) {
  const l = conta?.licenca ?? {};
  const tem = (texto = "Você tem") => ({ chave: "tem", texto, tom: "ok" }), disponivel = { chave: "disponivel", texto: "Disponível", tom: "" };
  const cortesia = (fim) => ({ chave: "cortesia", texto: `Cortesia até ${data(fim)}`, tom: "ok" });
  if (semPrazo(l)) return tem();
  const proValendo = l.plan === "pro" && (l.status === "active" || l.status === "trialing");
  if (item?.tipo === "plano") return !proValendo ? disponivel : l.status === "trialing" ? { chave: "teste", texto: "Em teste grátis", tom: "ok" } : conta?.origemDoPro === "cortesia" && l.expiresAt ? cortesia(l.expiresAt) : tem();
  // Usuário de organização: só faz sentido para quem gerencia uma (dona ou admin); a quantidade está na página dela.
  if (item?.id === "extra-assento") return orgsQueGerencia(conta).length > 0 ? disponivel : { chave: "precisa-org", texto: "Precisa de organização", tom: "" };
  if (item?.tipo === "unidade") {
    const n = item.id === "extra-maquina" ? conta?.maquinaExtras : item.id === "extra-device" ? conta?.deviceExtras : 0;
    if (Number.isInteger(n) && n > 0) return tem(`Você tem ${n}`);
    const nc = item.id === "extra-maquina" ? conta?.maquinaCortesias : item.id === "extra-device" ? conta?.deviceCortesias : 0;
    if (Number.isInteger(nc) && nc > 0) return tem(`${nc} de cortesia`);
    return podeAdicionarMaquina(l) ? disponivel : { chave: "precisa-pro", texto: "Precisa do Pro", tom: "" };
  }
  const produtos = Array.isArray(l.produtos) ? l.produtos : [];
  // O adicional de outro app só é oferecido a quem tem o app base (o checkout recusa sem ele).
  if (!produtos.includes(item?.id)) return item?.adicionalDe && !produtos.includes(item.adicionalDe.id) ? { chave: "precisa-base", texto: `Precisa do ${item.adicionalDe.nome}`, tom: "" } : disponivel;
  // O app de cortesia (e não pago): o selo diz até quando; a pessoa pode contratar para continuar depois.
  const pago = pagoValendo(conta, item.id, agoraMs);
  const cort = cortesiasValendo(conta, agoraMs).filter((c) => c.tipo === "addon" && c.produto === item.id).sort((a, b) => Date.parse(b.fim) - Date.parse(a.fim))[0];
  if (!pago && cort !== undefined) return cortesia(cort.fim);
  const lib = (Array.isArray(conta?.liberacoes) ? conta.liberacoes : []).find((x) => x && x.produto === item.id);
  return lib && lib.aberta === true && !item.adicionalDe ? { chave: "falta-liberar", texto: "Falta liberar na máquina", tom: "" } : tem();
}

/**
 * As assinaturas da conta para um item do Marketplace: o Pro é a de `produto` nulo; os outros, a do nome técnico. As
 * ativas primeiro; as canceladas ficam para a pessoa ver até quando o acesso vale.
 */
export function assinaturasDoItem(assinaturas, itemId) {
  const minhas = (Array.isArray(assinaturas) ? assinaturas : []).filter((a) => a && (itemId === "pro" ? a.produto === null || a.produto === undefined : a.produto === itemId));
  return [...minhas.filter((a) => a.status === "ACTIVE"), ...minhas.filter((a) => a.status !== "ACTIVE")];
}

/** Quantas assinaturas ativas de um produto a conta tem (cada unidade extra é uma assinatura). */
export function assinaturasAtivasDe(assinaturas, produto) {
  return (Array.isArray(assinaturas) ? assinaturas : []).filter((a) => a && a.produto === produto && a.status === "ACTIVE").length;
}
/**
 * Na volta do pagamento de um item do Marketplace: o que foi pago já chegou à conta? Add-on: está em
 * `licenca.produtos`. Unidade extra ("extra-…"): há mais assinaturas ativas dela do que havia antes de a pessoa sair
 * para pagar (`antes`, guardado na aba); sem esse número, não dá para saber (false: a tela espera o tempo todo).
 */
export function pagoChegou(conta, produto, antes) {
  if (typeof produto !== "string" || produto === "") return true;
  if (!produto.startsWith("extra-")) return (conta?.licenca?.produtos ?? []).includes(produto);
  return Number.isInteger(antes) && assinaturasAtivasDe(conta?.assinaturas, produto) > antes;
}
/**
 * O que a conta já tem, para o topo do Marketplace: o Pro (quando vale), cada add-on em vigor e as unidades extras
 * pagas. `nomes` traduz o nome técnico para o nome do item (`{"meu-bot-finance": "Finanças"}`).
 */
export function oQueAContaTem(conta, nomes = {}, agora = Date.now()) {
  const l = conta?.licenca ?? {}, out = [];
  const deCortesia = new Set(cortesiasValendo(conta, agora).filter((c) => c.tipo === "addon" && !pagoValendo(conta, c.produto, agora)).map((c) => c.produto));
  if (l.plan === "pro" && (l.status === "active" || l.status === "trialing")) out.push(l.status === "trialing" ? "Pro (teste grátis)" : conta?.origemDoPro === "cortesia" ? "Pro (cortesia)" : "Pro");
  for (const p of Array.isArray(l.produtos) ? l.produtos : []) out.push(`${nomes[p] ?? p}${deCortesia.has(p) ? " (cortesia)" : ""}`);
  const n = (x) => (Number.isInteger(x) && x > 0 ? x : 0);
  const mq = n(conta?.maquinaExtras), dv = n(conta?.deviceExtras), mqc = n(conta?.maquinaCortesias), dvc = n(conta?.deviceCortesias);
  if (mq > 0) out.push(`${mq} máquina${mq === 1 ? "" : "s"} extra${mq === 1 ? "" : "s"}`);
  if (mqc > 0) out.push(`${mqc} máquina${mqc === 1 ? "" : "s"} de cortesia`);
  if (dv > 0) out.push(`${dv} Mac${dv === 1 ? "" : "s"} extra${dv === 1 ? "" : "s"}`);
  if (dvc > 0) out.push(`${dvc} Mac${dvc === 1 ? "" : "s"} de cortesia`);
  return out;
}

/**
 * O que da busca da URL sobrevive a um login no meio do caminho: só a marca de quem volta do pagamento
 * (`?assinatura=paga`, com o `produto` quando é um extra ou um módulo). A sessão do console dura 1 h; quem demora no
 * checkout volta sem sessão, entra de novo e, sem isto, cai na página sem o aviso de pagamento recebido.
 * Devolve "" ou a busca já com o "?"; qualquer outro parâmetro fica de fora.
 */
export function buscaDaVolta(busca) {
  const qs = new URLSearchParams(typeof busca === "string" ? busca : "");
  if (qs.get("assinatura") !== "paga") return "";
  const produto = qs.get("produto");
  return produto !== null && /^[a-z0-9-]{1,40}$/.test(produto) ? `?assinatura=paga&produto=${produto}` : "?assinatura=paga";
}

/**
 * O aviso da página Plano para quem volta do pagamento (`?assinatura=paga`): com a assinatura do Pro em andamento, está
 * confirmado. Pro ativo sem assinatura é o primeiro mês pago por Pix (compra avulsa, sem assinatura) ou um Pro que a
 * conta já tinha antes de assinar: a tela diz até quando vale e continua esperando a assinatura aparecer, se houver.
 * `data` formata o dia como o resto do console.
 */
export function voltaDoPagamento(licenca, assinaturas, data = (iso) => iso) {
  const { pagoAtivo, proSemAssinatura } = estadoAssinaturaPro(licenca, assinaturas);
  if (pagoAtivo) return { texto: "Pagamento confirmado: o Pro está ativo.", esperar: false };
  if (proSemAssinatura) return { texto: `O Pro está ativo${licenca?.expiresAt ? ` até ${data(licenca.expiresAt)}` : ""}. Se você acabou de assinar, a assinatura aparece aqui em alguns segundos.`, esperar: true };
  return { texto: "Recebemos você de volta. Assim que a AbacatePay confirmar o pagamento, o Pro aparece aqui (costuma levar alguns segundos).", esperar: true };
}

/** As cortesias do suporte que valem agora (`conta.cortesias` da API: as válidas e as dos últimos 30 dias). */
export function cortesiasValendo(conta, agoraMs = Date.now()) {
  return (Array.isArray(conta?.cortesias) ? conta.cortesias : []).filter((c) => c && !c.encerradaEm && Date.parse(c.fim) > agoraMs);
}
/** O que uma cortesia dá, para a própria pessoa: "o Pro", o nome do app, "1 máquina a mais", "2 Macs a mais", "3 usuários na organização". */
export function oQueACortesiaDaParaAPessoa(c, nomes = {}) {
  const n = Number.isInteger(c?.quantidade) && c.quantidade > 0 ? c.quantidade : 1;
  if (c?.tipo === "pro") return "o Pro";
  if (c?.tipo === "addon") return nomes[c.produto] ?? c.produto;
  if (c?.tipo === "maquina") return `${n} máquina${n === 1 ? "" : "s"} a mais`;
  if (c?.tipo === "device") return `${n} Mac${n === 1 ? "" : "s"} a mais`;
  if (c?.tipo === "assento") return `${n} usuário${n === 1 ? "" : "s"} a mais na organização`;
  return String(c?.tipo ?? "");
}
/**
 * As linhas de cortesia para o Plano e a Visão geral: o que vale e até quando, com o aviso nos últimos
 * DIAS_PARA_OFERTAR dias, e o que o suporte encerrou antes do prazo (sem o motivo, que é só do admin). `data` formata.
 * Vazio quando não há cortesia.
 */
export function cortesiasNaTela(conta, nomes = {}, data = (iso) => iso.slice(0, 10), agoraMs = Date.now()) {
  const linhas = [];
  for (const c of cortesiasValendo(conta, agoraMs).sort((a, b) => Date.parse(a.fim) - Date.parse(b.fim))) {
    const dias = Math.ceil((Date.parse(c.fim) - agoraMs) / DIA);
    const acaba = dias <= DIAS_PARA_OFERTAR ? ` Acaba em ${dias} dia${dias === 1 ? "" : "s"}: para continuar, contrate antes.` : "";
    linhas.push({ texto: `Cortesia: ${oQueACortesiaDaParaAPessoa(c, nomes)} até ${data(c.fim)}.${acaba}`, acabando: acaba !== "" });
  }
  for (const c of (Array.isArray(conta?.cortesias) ? conta.cortesias : []).filter((x) => x && x.encerradaEm)) {
    linhas.push({ texto: `Cortesia de ${oQueACortesiaDaParaAPessoa(c, nomes)} encerrada pelo suporte em ${data(c.encerradaEm)}.`, acabando: false });
  }
  return linhas;
}

/**
 * O app `produto` está pago e valendo agora: assinatura em andamento, ou cancelada com o período pago ainda valendo
 * (`valeAte`). Pago vale mais que cortesia: a tela só diz "cortesia" do que a pessoa não pagou.
 */
export function pagoValendo(conta, produto, agoraMs = Date.now()) {
  return assinaturasDoItem(conta?.assinaturas, produto).some((a) => a.status === "ACTIVE" || (typeof a.valeAte === "string" && Date.parse(a.valeAte) > agoraMs));
}

/**
 * A situação de um acesso à máquina compartilhada na lista do admin (GET /admin/acessos): o selo, o tom e um detalhe.
 * `direito` é se a conta podia ter o acesso na última conferência do provisionador (staging: super admin; produção: o
 * add-on na licença); null = ainda não conferido.
 */
export function situacaoDoAcesso(a, data = (iso) => iso.slice(0, 10)) {
  if (a.estado === "suspenso") return { texto: "Suspenso", tom: "mau", detalhe: a.direito ? "o direito voltou: reativa sozinho" : a.suspensoEm ? `desde ${data(a.suspensoEm)}` : "" };
  if (a.estado === "pronto") return a.direito ? { texto: "Pronto", tom: "ok", detalhe: a.prontoEm ? `desde ${data(a.prontoEm)}` : "" } : { texto: "Pronto", tom: "aviso", detalhe: "sem direito: será suspenso depois da carência" };
  if (a.direito === null || a.direito === undefined) return { texto: "Conferindo", tom: "aviso", detalhe: "o provisionador confere o direito em instantes" };
  if (!a.direito) return { texto: "Sem direito", tom: "", detalhe: "pediu, e a conta não tem o add-on" };
  if (a.estado === "sem-vaga") return { texto: "Sem vaga", tom: "mau", detalhe: "a máquina está cheia" };
  return { texto: "Criando", tom: "aviso", detalhe: a.motivo ? `última tentativa: ${a.motivo}` : "o usuário é criado em instantes" };
}
/**
 * Os selos do cartão "Plano" (Plano e Visão geral): o plano da conta (Free ou Pro) e, ao lado, um selo para cada app
 * que vale como plano à parte e que a conta tem (`selos`: { "meu-bot-compartilhado": "Compartilhado" }, do config.js).
 * Os dois convivem: quem tem o Pro e o Compartilhado vê "Pro" e "Compartilhado"; quem só tem o Compartilhado vê "Free"
 * e "Compartilhado". `planos` é o nome de cada plano na tela.
 */
export function selosDoPlano(licenca, selos = {}, planos = { free: "Free", pro: "Pro" }) {
  const plano = licenca?.plan, produtos = Array.isArray(licenca?.produtos) ? licenca.produtos : [];
  const extras = Object.keys(selos ?? {}).filter((id) => produtos.includes(id)).map((id) => ({ texto: selos[id], tom: "ok" }));
  return [{ texto: planos[plano] ?? String(plano ?? "-"), tom: plano === "pro" ? "ok" : "" }, ...extras];
}
/** Os add-ons do cartão "Add-ons": os da licença, menos os que já aparecem como selo no cartão "Plano". */
export function addonsSemSelo(produtos, selos = {}) {
  return (Array.isArray(produtos) ? produtos : []).filter((p) => !Object.hasOwn(selos ?? {}, p));
}
