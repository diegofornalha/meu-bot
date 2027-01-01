#!/usr/bin/env node
// Validador do MBP 1 (meu-bot-protocol): confere um repositório de módulo e diz, em frases, o que falta.
// Uso: node validar.mjs [pasta]   (sai com 0 se está no MBP, 1 se não; --json imprime o resultado em JSON)
// Sem dependências. As regras são as do leitor do meu-bot (src/main/modulos/modulos-core.ts › parseManifesto,
// modulos-pagina-core.ts › parsePagina, src/main/recursos/recursos-core.ts › parseManifesto): o que o app recusa é
// erro aqui; o que o app ignora calado (um campo inválido que some da ficha) é aviso.
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const MBP = 1;
const ID_RE = /^[a-z][a-z0-9-]{1,40}$/, VERSAO_RE = /^\d+\.\d+\.\d+$/, PASTA_RE = /^[a-z0-9][a-z0-9._-]{0,60}$/;
const SCRIPT_RE = /^[A-Za-z0-9_.-]{1,60}\.sh$/, CRED_RE = /^[A-Z][A-Z0-9_]{1,63}$/, OPCAO_RE = /^[a-zA-Z][A-Za-z0-9_]{0,40}$/;
const PRODUTO_RE = /^meu-bot-[a-z0-9-]{1,30}$/, COMMIT_RE = /^[0-9a-f]{40}$/, CAMINHO_RE = /^\/[A-Za-z0-9._~/-]{0,200}$/;
const PASSO_RE = /^[a-z][a-z0-9-]{0,40}$/, CONCLUI_RE = /^(credenciais|ligado|testado|manual|opcao:[a-zA-Z][A-Za-z0-9_]{0,40})$/;
const REPO_HTTPS_RE = /^(https|ssh):\/\/[A-Za-z0-9][A-Za-z0-9._~@:/-]{2,300}$/, REPO_SCP_RE = /^git@[A-Za-z0-9][A-Za-z0-9.-]{0,100}:[A-Za-z0-9][A-Za-z0-9._~/-]{2,200}$/;
const RECURSO_RE = /^[a-z][a-z0-9-]{1,30}$/, ICONE_RE = /^[a-z][a-z0-9-]{0,40}$/, GATEWAYS = ["openclaw", "hermes"];
export const MAX_ARQUIVOS = 20000, MAX_BYTES = 500 * 1024 * 1024;
/** As expressões do protocolo, para quem quer conferir outra coisa contra elas (os esquemas de schema/ são testados assim). */
export const PADROES = { ID_RE, VERSAO_RE, PASTA_RE, SCRIPT_RE, CRED_RE, OPCAO_RE, PRODUTO_RE, COMMIT_RE, CAMINHO_RE, PASSO_RE, CONCLUI_RE, RECURSO_RE, ICONE_RE };

const str = (v, max = 400) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lista = (v) => (Array.isArray(v) ? v : []);
const objeto = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const repoValido = (u) => typeof u === "string" && !u.includes("..") && (REPO_HTTPS_RE.test(u) || REPO_SCP_RE.test(u));
const httpsOk = (v) => { try { const u = new URL(str(v, 500)); return u.protocol === "https:" && u.username === "" && u.password === ""; } catch { return false; } };

/**
 * O `modulos.json` já lido (qualquer JSON). `erro`: a primeira recusa, com a frase do leitor do app, ou null.
 * `avisos`: o que o app aceita mas joga fora. `modulos` e `repos`: o que o app enxerga.
 */
export function conferirModulos(raw) {
  const avisos = [], modulos = [], repos = [];
  const fim = (erro) => ({ erro, avisos, produto: objeto(raw) ? str(raw.produto, 40) : "", modulos, repos });
  if (raw === null || typeof raw !== "object") return fim("modulos.json: não é um objeto");
  const produto = str(raw.produto, 40);
  if (!PRODUTO_RE.test(produto)) return fim("modulos.json: `produto` precisa ser meu-bot-<nome> (o add-on na licença)");
  if (raw.mbp !== undefined && raw.mbp !== MBP) return fim(`modulos.json: \`mbp\` diz ${JSON.stringify(raw.mbp)}; este validador conhece o MBP ${MBP}`);
  for (const [i, v] of lista(raw.modulos).entries()) {
    const m = objeto(v) ? v : {};
    const id = str(m.id, 41), onde = `modulos.json: módulo ${i + 1}${id ? ` (${id})` : ""}`;
    if (m.repo !== undefined) {
      if (m.pasta !== undefined) return fim(`${onde}: use pasta ou repo, não os dois`);
      if (!repoValido(m.repo)) return fim(`${onde}: repo precisa ser a URL de um repositório git (https://, ssh:// ou git@host:caminho)`);
      if (m.commit !== undefined && (typeof m.commit !== "string" || !COMMIT_RE.test(m.commit))) return fim(`${onde}: commit precisa ser o hash inteiro (40 caracteres)`);
      const rid = m.id === undefined ? null : id;
      if (rid !== null && !ID_RE.test(rid)) return fim(`${onde}: id inválido (letras minúsculas, números e hífen)`);
      if (repos.some((x) => x.url.toLowerCase() === m.repo.toLowerCase())) return fim(`${onde}: repo repetido`);
      if (rid !== null && (modulos.some((x) => x.id === rid) || repos.some((x) => x.id === rid))) return fim(`${onde}: id repetido`);
      repos.push({ url: m.repo, commit: m.commit ?? null, id: rid });
      continue;
    }
    if (!ID_RE.test(id)) return fim(`${onde}: id inválido (letras minúsculas, números e hífen)`);
    if (modulos.some((x) => x.id === id) || repos.some((x) => x.id === id)) return fim(`${onde}: id repetido`);
    if (!VERSAO_RE.test(str(m.versao, 20))) return fim(`${onde}: versao precisa ser x.y.z`);
    const pasta = str(m.pasta, 61) || id;
    if (!PASTA_RE.test(pasta)) return fim(`${onde}: pasta inválida`);
    const instalar = str(m.instalar, 61) || "instalar.sh", desinstalar = str(m.desinstalar, 61) || "desinstalar.sh", testar = str(m.testar, 61) || null;
    if (!SCRIPT_RE.test(instalar) || !SCRIPT_RE.test(desinstalar)) return fim(`${onde}: instalar/desinstalar precisam ser <nome>.sh dentro da pasta`);
    if (testar !== null && !SCRIPT_RE.test(testar)) return fim(`${onde}: testar precisa ser <nome>.sh dentro da pasta`);
    // pagina
    let pagina = null;
    if (m.pagina !== undefined && m.pagina !== null) {
      if (!objeto(m.pagina)) return fim(`${onde}: pagina precisa ser {rotulo, porta, caminho}`);
      const p = m.pagina, caminho = typeof p.caminho === "string" && p.caminho !== "" ? p.caminho : "/";
      if (str(p.rotulo, 30) === "") return fim(`${onde}: pagina sem rotulo`);
      if (typeof p.porta !== "number" || !Number.isInteger(p.porta) || p.porta < 1024 || p.porta > 65535) return fim(`${onde}: pagina.porta precisa ser um inteiro entre 1024 e 65535`);
      if (!CAMINHO_RE.test(caminho) || caminho.includes("..") || caminho.includes("//")) return fim(`${onde}: pagina.caminho precisa começar com / e ter só letras, números e . _ ~ / -`);
      pagina = { rotulo: str(p.rotulo, 30), porta: p.porta, caminho };
    }
    // requer
    if (m.requer !== undefined) {
      if (!Array.isArray(m.requer) || m.requer.length > 10) return fim(`${onde}: requer precisa ser uma lista de até 10 ids de módulo`);
      for (const r of m.requer) {
        if (typeof r !== "string" || !ID_RE.test(r)) return fim(`${onde}: requer tem um id inválido`);
        if (r === id) return fim(`${onde}: o módulo não pode requerer a si mesmo`);
      }
    }
    // O que o app joga fora sem avisar.
    const opcoes = [];
    for (const c of lista(m.credenciais)) if (!objeto(c) || !CRED_RE.test(str(c.chave, 64))) avisos.push(`${onde}: credencial ignorada pelo app (a chave precisa ser MAIÚSCULAS_E_SUBLINHADO, de 2 a 64 caracteres): ${JSON.stringify(objeto(c) ? c.chave : c)}`);
    for (const o of lista(m.opcoes)) { if (!objeto(o) || !OPCAO_RE.test(str(o.chave, 41))) avisos.push(`${onde}: opção ignorada pelo app (a chave começa por letra e tem só letras, números e _): ${JSON.stringify(objeto(o) ? o.chave : o)}`); else opcoes.push(str(o.chave, 41)); }
    for (const g of lista(m.gateways)) if (!GATEWAYS.includes(g)) avisos.push(`${onde}: gateway ignorado pelo app (vale ${GATEWAYS.join(" ou ")}): ${JSON.stringify(g)}`);
    const vistos = new Set();
    for (const p of lista(m.passos).slice(0, 10)) {
      const o = objeto(p) ? p : {}, pid = str(o.id, 41), conclui = str(o.conclui, 50);
      if (!PASSO_RE.test(pid) || vistos.has(pid) || !CONCLUI_RE.test(conclui) || (conclui.startsWith("opcao:") && !opcoes.includes(conclui.slice(6)))) avisos.push(`${onde}: passo ignorado pelo app (id repetido ou inválido, ou \`conclui\` fora de credenciais, ligado, testado, manual, opcao:<chave que existe>): ${JSON.stringify(o.id)}`);
      else vistos.add(pid);
    }
    if (lista(m.passos).length > 10) avisos.push(`${onde}: o app mostra só os 10 primeiros passos`);
    if (objeto(m.guia) && m.guia.completo !== undefined && !httpsOk(m.guia.completo)) avisos.push(`${onde}: guia.completo ignorado pelo app (só link https, sem usuário e senha)`);
    if (str(m.rotulo, 80) === "") avisos.push(`${onde}: sem rotulo, a ficha mostra o id`);
    if (str(m.descricao, 600) === "") avisos.push(`${onde}: sem descricao, o cartão fica sem texto`);
    for (const [campo, max] of [["rotulo", 80], ["descricao", 600], ["categoria", 40]]) if (typeof m[campo] === "string" && m[campo].trim().length > max) avisos.push(`${onde}: ${campo} passa de ${max} caracteres e é cortado`);
    modulos.push({ id, versao: str(m.versao, 20), pasta, instalar, desinstalar, testar, pagina });
  }
  if (modulos.length === 0 && repos.length === 0) return fim("modulos.json: nenhum módulo");
  return fim(null);
}

/** O `recurso.json` já lido. O add-on do `adicional` tem de estar na tabela do meu-bot: isso só o empacotamento de lá confere. */
export function conferirRecurso(raw) {
  const texto = (v, max) => (typeof v === "string" && v.trim() !== "" && v.length <= max ? v.trim() : null);
  if (!objeto(raw)) return { erro: "recurso.json tem de ser um objeto", adicional: null };
  if (typeof raw.id !== "string" || !RECURSO_RE.test(raw.id)) return { erro: 'recurso.json: "id" em minúsculas, dígitos e hífen, começando por letra (2 a 31 caracteres)', adicional: null };
  // Qual versão do contrato existe é o meu-bot que diz (ela sobe com o app); aqui só se cobra que seja um número de versão.
  if (!Number.isInteger(raw.api) || raw.api < 1) return { erro: `recurso.json: "api" é a versão do contrato do recurso, um inteiro a partir de 1; veio ${JSON.stringify(raw.api)}`, adicional: null };
  if (texto(raw.rotulo, 60) === null) return { erro: 'recurso.json: falta "rotulo" (até 60 caracteres)', adicional: null };
  if (texto(raw.descricao, 300) === null) return { erro: 'recurso.json: falta "descricao" (até 300 caracteres)', adicional: null };
  if (texto(raw.versao, 40) === null) return { erro: 'recurso.json: falta "versao"', adicional: null };
  if (raw.adicional === undefined) return { erro: null, adicional: null };
  const onde = 'recurso.json, "adicional"', a = raw.adicional;
  if (raw.api < 2) return { erro: `recurso.json: "adicional" pede "api": 2 (o manifesto diz ${raw.api})`, adicional: null };
  if (!objeto(a)) return { erro: `${onde}: tem de ser um objeto com addon, icone, area, genero, falta, ligado, desligado e venda`, adicional: null };
  if (typeof a.addon !== "string" || !PRODUTO_RE.test(a.addon)) return { erro: `${onde}: "addon" é o add-on do adicional, meu-bot-<nome>`, adicional: null };
  if (typeof a.icone !== "string" || !ICONE_RE.test(a.icone)) return { erro: `${onde}: "icone" é o nome de um ícone do app, em minúsculas, dígitos e hífen`, adicional: null };
  if (texto(a.area, 40) === null) return { erro: `${onde}: falta "area" (até 40 caracteres: onde o adicional age, como "Conversa")`, adicional: null };
  if (a.genero !== "o" && a.genero !== "a") return { erro: `${onde}: "genero" é "o" ou "a" (a concordância de "Incluído" e "Assinado" no cartão)`, adicional: null };
  for (const [campo, max, oQue] of [["falta", 200, "a frase do cartão quando o módulo ainda não está na máquina"], ["ligado", 200, "a frase do cartão com o módulo ligado na máquina"], ["desligado", 200, "a frase do cartão com o módulo desligado"], ["venda", 300, "o que muda para quem assina, antes do preço"]])
    if (texto(a[campo], max) === null) return { erro: `${onde}: falta "${campo}" (até ${max} caracteres: ${oQue})`, adicional: null };
  return { erro: null, adicional: { addon: a.addon } };
}

/** Os arquivos da pasta, sem a .git e sem entrar nos atalhos; para em `limite`+1. */
function arquivos(raiz, limite) {
  const out = []; const fila = [raiz];
  while (fila.length > 0 && out.length <= limite) {
    const dir = fila.pop();
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (dir === raiz && (e.name === ".git" || e.name === "node_modules")) continue;
      const p = join(dir, e.name);
      if (e.isSymbolicLink()) out.push({ caminho: relative(raiz, p), bytes: 0, link: true, alvo: readlinkSync(p) });
      else if (e.isDirectory()) fila.push(p);
      else out.push({ caminho: relative(raiz, p), bytes: lstatSync(p).size, link: false });
      if (out.length > limite) break;
    }
  }
  return out;
}

/** Confere a pasta de um repositório. `tipo`: "modulo" (um módulo só: entra pelo link), "produto" (vários, ou agregador) ou null. */
export function validar(pasta) {
  const raiz = resolve(pasta), erros = [], avisos = [];
  const ler = (nome) => { try { return { json: JSON.parse(readFileSync(join(raiz, nome), "utf8")) }; } catch (e) { return { falha: e instanceof Error ? e.message : String(e) }; } };
  const fim = (tipo = null) => ({ ok: erros.length === 0, mbp: MBP, tipo, erros, avisos });
  if (!existsSync(join(raiz, "modulos.json"))) { erros.push("falta o modulos.json na raiz do repositório"); return fim(); }
  const lido = ler("modulos.json");
  if (lido.falha !== undefined) { erros.push(`modulos.json não é um JSON válido: ${lido.falha}`); return fim(); }
  const m = conferirModulos(lido.json);
  avisos.push(...m.avisos);
  if (m.erro !== null) { erros.push(m.erro); return fim(); }
  const tipo = m.repos.length === 0 && m.modulos.length === 1 ? "modulo" : "produto";
  for (const x of m.modulos) {
    for (const [campo, script] of [["instalar", x.instalar], ["desinstalar", x.desinstalar], ["testar", x.testar]]) {
      if (script === null) continue;
      const arq = join(raiz, x.pasta, script);
      if (!existsSync(arq)) erros.push(`módulo ${x.id}: falta ${x.pasta}/${script} (o script de ${campo})`);
      else if (/\r\n/.test(readFileSync(arq, "utf8").slice(0, 4000))) avisos.push(`módulo ${x.id}: ${x.pasta}/${script} tem fim de linha do Windows (CRLF); grave com LF`);
    }
    if (x.testar === null) avisos.push(`módulo ${x.id}: sem \`testar\`, a ficha não tem o botão "Testar conexão"`);
  }
  const portas = m.modulos.filter((x) => x.pagina !== null).map((x) => x.pagina.porta);
  if (new Set(portas).size !== portas.length) erros.push("dois módulos do mesmo repositório usam a mesma porta de página");
  if (lido.json.mbp === undefined) avisos.push(`sem o campo "mbp": ${MBP} no modulos.json (sem ele vale ${MBP}; com ele o módulo diz qual versão do protocolo segue)`);
  // Tamanho e atalhos: as recusas do importar pelo link.
  const lista = arquivos(raiz, MAX_ARQUIVOS);
  if (lista.length > MAX_ARQUIVOS) erros.push(`o repositório tem mais de ${MAX_ARQUIVOS} arquivos (sem contar a .git): o importar recusa`);
  const bytes = lista.reduce((s, a) => s + a.bytes, 0);
  if (bytes > MAX_BYTES) erros.push(`o repositório tem ${Math.ceil(bytes / 1024 / 1024)} MB; o limite de um módulo é ${MAX_BYTES / 1024 / 1024} MB`);
  for (const a of lista.filter((x) => x.link)) {
    const destino = resolve(dirname(join(raiz, a.caminho)), a.alvo), dentro = destino === raiz || destino.startsWith(raiz + sep);
    if (isAbsolute(a.alvo)) erros.push(`atalho absoluto: ${a.caminho} -> ${a.alvo} (o importar só aceita atalho relativo, para dentro do repositório)`);
    else if (!dentro || destino.startsWith(join(raiz, ".git"))) erros.push(`atalho que sai do repositório: ${a.caminho} -> ${a.alvo}`);
    else if (!existsSync(destino)) erros.push(`atalho quebrado: ${a.caminho} -> ${a.alvo}`);
  }
  if (!existsSync(join(raiz, "README.md"))) avisos.push("sem README.md: quem chega pelo link não sabe o que o módulo faz");
  if (!["LICENSE", "LICENSE.md", "LICENCA", "LICENCA.md"].some((f) => existsSync(join(raiz, f)))) avisos.push("sem arquivo de licença (LICENSE)");
  // O recurso (código da janela), quando o repositório leva um.
  if (existsSync(join(raiz, "recurso.json"))) {
    const r = ler("recurso.json");
    if (r.falha !== undefined) erros.push(`recurso.json não é um JSON válido: ${r.falha}`);
    else {
      const c = conferirRecurso(r.json);
      if (c.erro !== null) erros.push(c.erro);
      else {
        if (!existsSync(join(raiz, "codigo"))) erros.push("recurso.json sem a pasta codigo/ (o código da janela)");
        if (c.adicional !== null) {
          if (tipo !== "modulo") erros.push("o repositório de um adicional leva um módulo só, com a pasta dele (é o que o importar pelo link aceita)");
          else if (m.produto !== c.adicional.addon) erros.push(`"produto" do modulos.json tem de ser o add-on do adicional, ${c.adicional.addon}; veio ${JSON.stringify(m.produto)}`);
        }
      }
    }
  }
  return fim(tipo);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), json = args.includes("--json"), pasta = args.find((a) => !a.startsWith("--")) ?? ".";
  const r = validar(pasta);
  if (json) console.log(JSON.stringify(r, null, 2));
  else {
    for (const e of r.erros) console.log(`✗ ${e}`);
    for (const a of r.avisos) console.log(`! ${a}`);
    console.log(r.ok ? `✓ MBP ${MBP}: ${r.tipo === "modulo" ? "repositório de um módulo (entra pelo link, em Módulos › Meus módulos)" : "produto de módulos (entra pelo add-on do produto, não pelo link)"}${r.avisos.length > 0 ? `, com ${r.avisos.length} aviso(s)` : ""}` : `✗ fora do MBP ${MBP}: ${r.erros.length} erro(s)`);
  }
  process.exit(r.ok ? 0 : 1);
}
