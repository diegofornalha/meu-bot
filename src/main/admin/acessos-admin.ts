/**
 * Variante: admin. "Quem entra" na aba Usuários (máquina em que o admin entra como root): lê as chaves de cada conta e,
 * no app do super admin, autoriza e revoga admins por box, reconhece uma chave que já está na máquina como de um admin
 * e tira chaves. A regra e os scripts são do acessos-core.ts; aqui só o IO, a auditoria e a lista de admins.
 *
 * Admins conhecidos = os inscritos pelo `scripts/suporte-setup.mjs` (vêm no suporte.json do super admin) mais os que o
 * super admin reconheceu aqui (userData/admins-reconhecidos.json): a chave que o app de um admin já pôs numa conta
 * vira "admin Fulano" sem refazer o pacote. Para o registro central carimbar as linhas dele pela chave, ele ainda
 * precisa ser inscrito pelo script.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { app } from "electron";
import type { AcessosVisao } from "../../shared/ipc";
import { ACESSOS_SH, acessosLigarSh, autorizarSh, chavesDaConta, contaAutorizavel, impressaoDe, lerAcessos, tirarChaveSh, type AcessosLidos, type ChaveLida, type Conhecidas } from "./acessos-core";
import { motivoSsh } from "./usuarios-core";
import { adminsInscritos, codigoDoUsuario, isSuperAdmin } from "./support-admin";
import { publicKeyBody, type SupportAdmin } from "../suporte/support-code";
import { registrar } from "../auditoria/auditoria";
import { runSsh } from "../whatsapp/whatsapp";
import { log } from "../maquina/backend";

const reconhecidosPath = (): string => path.join(app.getPath("userData"), "admins-reconhecidos.json");
function reconhecidos(): SupportAdmin[] {
  try {
    const v = JSON.parse(fs.readFileSync(reconhecidosPath(), "utf8")) as unknown;
    return (Array.isArray(v) ? v : []).flatMap((a: unknown): SupportAdmin[] => { const o = (a ?? {}) as { nome?: unknown; chave?: unknown }; return typeof o.nome === "string" && typeof o.chave === "string" && publicKeyBody(o.chave) !== null ? [{ nome: o.nome, chave: publicKeyBody(o.chave)! }] : []; });
  } catch { return []; }
}
/** Os admins que o super admin pode autorizar: os inscritos e, depois, os reconhecidos aqui (a mesma chave não repete). */
function admins(): SupportAdmin[] {
  const out: SupportAdmin[] = [];
  for (const a of [...adminsInscritos(), ...reconhecidos()]) if (!out.some((x) => x.chave === a.chave)) out.push(a);
  return out;
}
const publicaDesteMac = (f: string): string | null => { try { return publicKeyBody(fs.readFileSync(path.join(os.homedir(), ".ssh", `${f}.pub`), "utf8")); } catch { return null; /* este Mac não tem essa */ } };
/** As públicas deste Mac (a do suporte e as pessoais): o que a tela chama de "você". */
export function chavesDesteMac(): string[] {
  return ["meu-bot-admin", "id_ed25519", "id_rsa", "id_ecdsa"].map(publicaDesteMac).filter((c): c is string => c !== null);
}
const conhecidas = (): Conhecidas => { const meu = chavesDesteMac(); return { esteMac: meu, esteMacApp: publicaDesteMac("meu-bot-admin"), admins: admins().filter((a) => !meu.includes(a.chave)) }; };
const nomeDeAdmin = (v: unknown): string => {
  const n = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  if (!/^[\p{L}\p{N} ._-]{1,40}$/u.test(n)) throw new Error("nome de admin inválido (letras, números, espaço, ponto, - ou _; até 40)");
  return n;
};
const texto = (v: unknown): string => (typeof v === "string" ? v : "");
const soSuper = (): void => { if (!isSuperAdmin()) throw new Error("só o super admin autoriza, revoga ou tira chaves"); };

async function ler(host: string): Promise<AcessosLidos> {
  const r = await runSsh(host, `${ACESSOS_SH}\n`, 30_000);
  if (r.code !== 0) throw new Error(`não consegui ler quem entra nesta máquina: ${motivoSsh(r, 30_000)}`);
  const l = lerAcessos(r.stdout);
  if (!l.root) throw new Error("o admin não entra como root nesta máquina");
  return l;
}
function visao(l: AcessosLidos): AcessosVisao {
  const c = conhecidas();
  return { superAdmin: isSuperAdmin(), ligado: l.ligado, senha: l.senha, admins: c.admins.map((a) => ({ nome: a.nome, impressao: impressaoDe(a.chave) })), contas: l.contas.map((x) => ({ conta: x.conta, chaves: chavesDaConta(x.chaves, c) })) };
}
async function rodar(host: string, sh: string, ok: RegExp, oQue: string, prazo = 30_000): Promise<string> {
  const r = await runSsh(host, `${sh}\n`, prazo);
  const erro = /^ERRO=(.*)$/m.exec(r.stdout)?.[1];
  if (erro !== undefined) throw new Error(erro);
  if (r.code !== 0 || !ok.test(r.stdout)) throw new Error(`não consegui ${oQue}: ${motivoSsh(r, prazo)}`);
  return r.stdout;
}
const achar = (l: AcessosLidos, conta: string, impressao: string): ChaveLida => {
  const k = l.contas.find((x) => x.conta === conta)?.chaves.find((x) => x.impressao === impressao);
  if (k === undefined) throw new Error(`essa chave não está mais em ${conta}`);
  return k;
};

/** As chaves de cada conta desta máquina (root primeiro), com a classe de cada uma. Qualquer admin com root lê. */
export async function acessosDaMaquina(host: string): Promise<AcessosVisao> {
  return visao(await ler(host));
}

/**
 * Autoriza um admin conhecido numa box. Na primeira vez liga a autorização por box na máquina (o sshd passa a ler o
 * arquivo do root; recarrega sem derrubar sessão). A chave dele sai do authorized_keys da própria conta.
 */
export async function autorizarAdmin(host: string, contaV: unknown, nomeV: unknown): Promise<AcessosVisao> {
  soSuper();
  const conta = texto(contaV); const nome = nomeDeAdmin(nomeV);
  if (!contaAutorizavel(conta)) throw new Error("só uma conta comum recebe um admin");
  const a = admins().find((x) => x.nome === nome);
  if (a === undefined) throw new Error(`não conheço o admin ${nome}`);
  const l = await ler(host);
  if (!l.contas.some((x) => x.conta === conta)) throw new Error(`não existe o usuário ${conta}`);
  if (!l.ligado) {
    const out = await rodar(host, acessosLigarSh(), /^ACESSOS=ok /m, "ligar a autorização por box");
    if (/^ACESSOS=ok novo$/m.test(out)) { log(`[acessos] ${host}: autorização por box ligada`); void registrar(host, "maquina.acessos"); }
  }
  await rodar(host, autorizarSh(conta, a), /^AUTORIZADO=/m, `autorizar ${nome} em ${conta}`);
  log(`[acessos] ${host}: ${nome} autorizado em ${conta}`);
  void registrar(host, "acesso.autorizar", `${nome} em ${conta}`, impressaoDe(a.chave));
  return visao(await ler(host));
}

/** Tira a chave de um admin de uma conta, ou de todas (root incluído) com `conta` = "*". Vale na hora para entradas novas. */
export async function revogarAdmin(host: string, contaV: unknown, nomeV: unknown): Promise<AcessosVisao> {
  soSuper();
  const conta = texto(contaV); const nome = nomeDeAdmin(nomeV);
  const a = admins().find((x) => x.nome === nome);
  if (a === undefined) throw new Error(`não conheço o admin ${nome}`);
  if (chavesDesteMac().includes(a.chave)) throw new Error("essa é a chave deste Mac: revogar tiraria o seu próprio acesso");
  const l = await ler(host);
  const com = l.contas.filter((x) => x.chaves.some((k) => k.corpo === a.chave)).map((x) => x.conta);
  const alvo = conta === "*" ? com : com.filter((c) => c === conta);
  if (alvo.length === 0) return visao(l);
  await rodar(host, tirarChaveSh(alvo, a.chave), /^REMOVIDAS=\d+$/m, `revogar ${nome}`);
  log(`[acessos] ${host}: ${nome} revogado de ${alvo.join(", ")}`);
  void registrar(host, "acesso.revogar", conta === "*" ? `${nome} de tudo` : `${nome} em ${conta}`, `${impressaoDe(a.chave)}${conta === "*" ? ` · ${alvo.join(", ")}` : ""}`);
  return visao(await ler(host));
}

/**
 * Tira de uma conta uma chave que não é deste Mac, pela impressão digital (a tela nunca manda a chave). Chave de
 * cliente e de entrega não saem por aqui: quem as põe e tira é o provisionador e o suporte da própria pessoa.
 */
export async function removerChave(host: string, contaV: unknown, impressaoV: unknown): Promise<AcessosVisao> {
  soSuper();
  const conta = texto(contaV);
  const l = await ler(host);
  const k = achar(l, conta, texto(impressaoV));
  const c = chavesDaConta([k], conhecidas())[0]!;
  if (c.classe === "voce") throw new Error("essa é a chave deste Mac: tirar deixaria você sem entrar");
  if (c.classe === "cliente" || c.classe === "entrega") throw new Error("essa chave é do app da pessoa ou da entrega: não sai por aqui");
  await rodar(host, tirarChaveSh([conta], k.corpo), /^REMOVIDAS=\d+$/m, `tirar a chave de ${conta}`);
  log(`[acessos] ${host}: chave ${k.impressao} (${k.comentario || "sem comentário"}) tirada de ${conta}`);
  void registrar(host, "acesso.remover-chave", conta, `${k.impressao}${k.comentario !== "" ? ` · ${k.comentario}` : ""}${c.admin !== null ? ` · admin ${c.admin}` : ""}`);
  return visao(await ler(host));
}

/** Dá nome a uma chave que já está numa conta: ela passa a ser "admin <nome>" neste app e pode ser autorizada por box. */
export async function reconhecerAdmin(host: string, contaV: unknown, impressaoV: unknown, nomeV: unknown): Promise<AcessosVisao> {
  soSuper();
  const nome = nomeDeAdmin(nomeV);
  const l = await ler(host);
  const k = achar(l, texto(contaV), texto(impressaoV));
  if (chavesDesteMac().includes(k.corpo)) throw new Error("essa é a chave deste Mac");
  const todos = admins();
  const dono = todos.find((a) => a.chave === k.corpo);
  if (dono !== undefined) throw new Error(`essa chave já é do admin ${dono.nome}`);
  if (todos.some((a) => a.nome === nome)) throw new Error(`já existe um admin ${nome} com outra chave`);
  fs.writeFileSync(reconhecidosPath(), `${JSON.stringify([...reconhecidos(), { nome, chave: k.corpo }], null, 2)}\n`, { mode: 0o600 });
  log(`[acessos] ${host}: chave ${k.impressao} reconhecida como do admin ${nome}`);
  void registrar(host, "acesso.reconhecer", nome, k.impressao);
  return visao(l);
}

/** O código `MBS1.…` da box, para o super admin mandar ao admin autorizado (ele cola em "Adicionar pessoa"). */
export function codigoDeAcesso(host: string, contaV: unknown): { codigo: string } {
  soSuper();
  const conta = texto(contaV);
  if (!contaAutorizavel(conta)) throw new Error("só uma conta comum tem código de acesso");
  return { codigo: codigoDoUsuario(host, conta) };
}
