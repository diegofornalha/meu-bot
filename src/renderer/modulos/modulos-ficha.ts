/**
 * Ficha de um módulo, a parte pura (testada): a situação que o selo mostra, o "há quanto tempo" e quando um passo dos
 * primeiros passos está feito. Sem DOM.
 */
import type { ModuloPasso, ModuloVista } from "../../shared/ipc";
import { DESLIGAR_MODULO } from "../lib/cartao-adicional.js";

/**
 * O selo do cabeçalho e do cartão: Ligado ou Desligado (decisão do dono em 1 jan 2027). Só o que pede uma ação da
 * pessoa muda o texto do ligado: uma atualização, ou o último teste que falhou. Teste que passou ou que ninguém fez
 * não é outro estado: "Conectado" ao lado de "Ligado" parecia uma terceira coisa.
 */
export function situacao(m: Pick<ModuloVista, "estado" | "desatualizado" | "teste" | "testar" | "versao">): { texto: string; classe: "" | "pill-on" | "pill-off" } {
  if (!m.estado.ligado) return { texto: "Desligado", classe: "" };
  if (m.desatualizado) return { texto: `Atualização disponível (${m.versao})`, classe: "pill-off" };
  if (m.testar !== null && m.teste?.ok === false) return { texto: "Falhou no teste", classe: "pill-off" };
  return { texto: "Ligado", classe: "pill-on" };
}

/**
 * Os botões de um módulo na lista, embaixo do cartão dele: no bloco de um produto (o Claude Code do Compartilhado, os
 * do Vídeos) e em "Meus módulos" (os importados pelo link ou pela pasta). A regra é a dos cartões de "Adicionais"
 * (lib/cartao-adicional.ts): ligado tem Desligar, desligado tem Ligar, e os dois querem dizer o módulo nesta máquina.
 * Antes o cartão dizia "Ligado" e para desligar era preciso abrir a ficha. Atualizar e Remover são só do importado, e
 * vêm depois do interruptor: o módulo de um produto quem traz e atualiza é o produto.
 */
export type AcaoDoItem = "desligar-modulo" | "ligar" | "atualizar" | "remover";
export function acoesDoItem(m: Pick<ModuloVista, "estado">, importado: boolean): { acao: AcaoDoItem; rotulo: string; principal: boolean }[] {
  const interruptor = m.estado.ligado ? DESLIGAR_MODULO : ({ acao: "ligar", rotulo: "Ligar", principal: true } as const);
  return importado ? [interruptor, { acao: "atualizar", rotulo: "Atualizar", principal: false }, { acao: "remover", rotulo: "Remover", principal: false }] : [interruptor];
}

/**
 * O "Ligar" de fora da ficha liga direto? Só quando a ficha deixaria (as mesmas travas do botão dela): senão ele abre
 * a ficha, que diz o que falta (uma credencial, o motor do WhatsApp, a ponte deste computador).
 */
export function ligaDireto(m: Pick<ModuloVista, "estado" | "credenciais" | "indisponivel">, l: { liberado: boolean; erroMaquina: string | null }, gatewayOk: boolean): boolean {
  return l.liberado && l.erroMaquina === null && gatewayOk && m.indisponivel === null && m.credenciais.every((c) => m.estado.preenchidas.includes(c.chave));
}

/** "agora há pouco", "há 5 min", "há 3 h", "há 2 dias". */
export function tempoDesde(iso: string, agora: number): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "em data desconhecida";
  const min = Math.floor(Math.max(0, agora - t) / 60_000);
  if (min < 1) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "há 1 dia" : `há ${d} dias`;
}

/** Um passo está feito? Pelo estado do módulo nesta máquina, pelo último teste, ou pela marcação à mão. */
export function passoFeito(p: Pick<ModuloPasso, "id" | "conclui">, m: Pick<ModuloVista, "estado" | "credenciais" | "teste">, marcados: readonly string[]): boolean {
  if (p.conclui === "credenciais") return m.credenciais.every((c) => m.estado.preenchidas.includes(c.chave));
  if (p.conclui === "ligado") return m.estado.ligado;
  if (p.conclui === "testado") return m.estado.ligado && m.teste?.ok === true;
  if (p.conclui.startsWith("opcao:")) { const v = m.estado.opcoes[p.conclui.slice(6)]; return v !== undefined && v !== "" && v !== false; }
  return marcados.includes(p.id);
}
