/**
 * Variante: admin (só o super admin). Auditoria: a cópia central de cada máquina (usuário "auditoria" na caixa),
 * conferida com a cópia da própria máquina quando o suporte dela está ligado. Quem é cada máquina vem das pessoas
 * conhecidas do admin (mesmo id: chave do servidor + usuário + porta).
 */
import fs from "node:fs";
import path from "node:path";
import { app, dialog } from "electron";
import type { AuditoriaLinhaView, AuditoriaVisao } from "../../shared/ipc";
import { centralRegistro, entregar, lerRegistroBruto, registroSh } from "../auditoria/auditoria";
import { arquivadosAte, conferir, lerMarca, parseLinhas, textoDaLinha, type AuditoriaCentral, type AuditoriaMarca } from "../auditoria/auditoria-core";
import { runSsh } from "../whatsapp/whatsapp";
import { isSuperAdmin, pessoasPorMaquina } from "./support-admin";

/** Auditoria na janela de uma pessoa: só o super admin vê a linha e a aba. */
export const auditoriaVisivel = (): boolean => isSuperAdmin();

/** A máquina (id na central) da janela de suporte `alias`; o id vem das pessoas do admin, nunca da tela. */
function maquinaDaJanela(alias: string): string {
  for (const [id, p] of pessoasPorMaquina()) if (p.alias === alias) return id;
  throw new Error("esta janela não é de uma pessoa conhecida do suporte");
}
export const auditoriaDaJanela = (alias: string, comArquivadas = false): Promise<AuditoriaVisao> => auditoriaRegistro(maquinaDaJanela(alias), comArquivadas);
export const auditoriaExportarDaJanela = (alias: string): Promise<{ path: string } | null> => auditoriaExportar(maquinaDaJanela(alias));

const viaTexto = (r: AuditoriaCentral): string => (r.via.papel === "maquina" ? "app da pessoa" : `${r.via.papel === "super" ? "super admin" : "admin"} ${r.via.nome}`);

/**
 * "Limpar" não apaga nada: guarda, neste Mac, até qual registro da central a tela deixa de mostrar (por máquina, em
 * userData/auditoria-arquivada.json). A central e a máquina seguem com tudo, e a exportação da prova também.
 */
const marcasPath = (): string => path.join(app.getPath("userData"), "auditoria-arquivada.json");
function marcas(): Record<string, unknown> {
  try { const v = JSON.parse(fs.readFileSync(marcasPath(), "utf8")) as unknown; return v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {}; } catch { return {}; }
}
const marcaDe = (maquina: string): AuditoriaMarca | null => lerMarca(marcas()[maquina]);

/**
 * Limpa a tela da auditoria da máquina desta janela. A limpeza é um registro como os outros (`auditoria.limpar`,
 * gravado na máquina e entregue à central), e a marca fica nele: a tela volta vazia e só mostra o que vier depois.
 * Sem conseguir registrar, não limpa.
 */
export async function auditoriaLimparDaJanela(alias: string): Promise<AuditoriaVisao> {
  if (!isSuperAdmin()) throw new Error("só o super admin limpa a auditoria");
  const maquina = maquinaDaJanela(alias);
  const p = pessoasPorMaquina().get(maquina);
  if (p?.on !== true) throw new Error("o suporte desta máquina está desligado: a limpeza precisa ficar registrada nela");
  // A central primeiro: fora do ar, nada é gravado na máquina e nada muda na tela.
  const antes = await centralRegistro(maquina);
  const visiveis = antes.length - arquivadosAte(antes.map((x) => x.registro), marcaDe(maquina));
  const r = await runSsh(p.alias, `${registroSh("auditoria.limpar", `${visiveis} ${visiveis === 1 ? "registro" : "registros"}`)}\n`, 30_000);
  const gravada = r.code === 0 ? parseLinhas(r.stdout).at(-1)?.linha.hash : undefined;
  if (gravada === undefined) throw new Error("não consegui registrar a limpeza na máquina; nada foi arquivado");
  // A máquina entrega em lotes: repete até a linha da limpeza chegar à central (ela passa a ser o fim do arquivo).
  let central = antes;
  let fim = -1;
  for (let i = 0; i < 6 && fim < 0; i++) { await entregar(p.alias); central = await centralRegistro(maquina); fim = central.findIndex((x) => x.registro.linha.hash === gravada); }
  // Não chegou (central lenta): arquiva o que a central já tem; a linha da limpeza aparece sozinha quando chegar.
  const ate = central[fim >= 0 ? fim : central.length - 1]?.registro;
  if (ate === undefined) throw new Error("a central não tem registros desta máquina");
  const marca: AuditoriaMarca = { ateN: ate.n, hash: ate.hash, em: new Date().toISOString() };
  try { fs.writeFileSync(marcasPath(), `${JSON.stringify({ ...marcas(), [maquina]: marca }, null, 1)}\n`, { mode: 0o600 }); }
  catch { throw new Error("a limpeza foi registrada, mas não consegui guardar a marca neste Mac: a tela segue como estava"); }
  return auditoriaRegistro(maquina);
}

async function auditoriaRegistro(maquina: string, comArquivadas = false): Promise<AuditoriaVisao> {
  if (!isSuperAdmin()) throw new Error("só o super admin vê a auditoria");
  const p = pessoasPorMaquina().get(maquina) ?? null;
  // Suporte ligado: o que a máquina gravou e ainda não chegou vai agora, e a cópia dela entra na conferência.
  let maquinaBruto: Record<string, unknown>[] | null = null;
  let maquinaErro: string | null = null;
  if (p?.on === true) {
    await entregar(p.alias);
    try { maquinaBruto = await lerRegistroBruto(p.alias); } catch (e) { maquinaErro = e instanceof Error ? e.message : String(e); }
  }
  const central = await centralRegistro(maquina);
  const c = conferir(maquinaBruto ?? [], central.map((x) => x.bruto));
  const naMaquina = new Set((maquinaBruto ?? []).map((l) => String(l.hash)));
  const marca = marcaDe(maquina);
  const corte = arquivadosAte(central.map((x) => x.registro), marca);
  const linhas: AuditoriaLinhaView[] = central.map(({ registro: r }, i) => ({
    arquivada: i < corte, em: r.linha.em, quemTipo: r.linha.quem.tipo, quemNome: r.linha.quem.nome, app: r.linha.app, acao: r.linha.acao, texto: textoDaLinha(r.linha), detalhe: r.linha.detalhe,
    via: viaTexto(r), recebidoEm: r.recebidoEm, naMaquina: maquinaBruto === null ? null : naMaquina.has(r.linha.hash),
  })).slice(comArquivadas ? 0 : corte).reverse();
  return {
    maquina, nome: p?.nome ?? null, linhas, arquivadas: corte, arquivadoEm: corte > 0 ? (marca?.em ?? null) : null,
    centralQuebraEm: c.centralQuebraEm === null ? null : (central[c.centralQuebraEm]?.registro.n ?? c.centralQuebraEm + 1),
    maquinaLida: maquinaBruto !== null, maquinaQuebraEm: maquinaBruto === null ? null : c.maquinaQuebraEm, faltamNaMaquina: maquinaBruto === null ? 0 : c.faltamNaMaquina.length, maquinaErro,
  };
}

const csv = (v: string): string => `"${v.replace(/"/g, '""')}"`;
/** Prova para guardar ou entregar: o JSON da central (com os hashes, para reconferir) e um CSV legível ao lado. */
async function auditoriaExportar(maquina: string): Promise<{ path: string } | null> {
  if (!isSuperAdmin()) throw new Error("só o super admin exporta a auditoria");
  // A prova leva tudo, arquivado ou não: limpar a tela não tira nada do que se guarda.
  const v = await auditoriaRegistro(maquina, true);
  const central = await centralRegistro(maquina);
  const nome = (v.nome ?? maquina).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
  const r = await dialog.showSaveDialog({ title: "Exportar auditoria", defaultPath: path.join(app.getPath("documents"), `auditoria-${nome}-${new Date().toISOString().slice(0, 10)}.json`), filters: [{ name: "JSON", extensions: ["json"] }] });
  if (r.canceled || r.filePath === undefined || r.filePath === "") return null;
  const prova = { maquina, nome: v.nome, exportadoEm: new Date().toISOString(), conferencia: { centralQuebraEm: v.centralQuebraEm, maquinaLida: v.maquinaLida, maquinaQuebraEm: v.maquinaQuebraEm, faltamNaMaquina: v.faltamNaMaquina }, registros: central.map((x) => x.bruto) };
  fs.writeFileSync(r.filePath, `${JSON.stringify(prova, null, 2)}\n`, { mode: 0o600 });
  const linhas = [["quando", "quem", "tipo", "app", "o que", "detalhe", "entregue por", "recebido em", "na máquina"].map(csv).join(","),
    ...[...v.linhas].reverse().map((l) => [l.em, l.quemNome, l.quemTipo, l.app, l.texto, l.detalhe, l.via, l.recebidoEm, l.naMaquina === null ? "não lida" : l.naMaquina ? "sim" : "APAGADA"].map(csv).join(","))];
  fs.writeFileSync(r.filePath.replace(/\.json$/i, "") + ".csv", `${linhas.join("\n")}\n`, { mode: 0o600 });
  return { path: r.filePath };
}
