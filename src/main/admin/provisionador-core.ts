/**
 * Provisionador da máquina compartilhada (backend-colima/provisionador.js, serviço root): o que o instalador grava ao
 * lado dele. Puro, testado. As receitas são as mesmas da aba Usuários (tetos, linger) e do Claude Code Global, com um
 * nome de modelo no lugar do usuário: o serviço troca o modelo pelo nome da box, sem reescrever regra nenhuma.
 */
import type { Capacidade, UsuarioMaquina } from "../../shared/ipc";
import { cgDesligarSh, cgLigarSh } from "./claude-global-core";
import { RECURSOS_PADRAO, lingerSh, recursosSh } from "./usuarios-core";

/** O nome de modelo das receitas; tem de ser o mesmo de provisionador.js (o teste confere). */
export const SENTINELA_PROVISIONADOR = "box-zzmodelozz";
/** As boxes que o provisionador cria (`box-c<N>`); as outras são as que o admin criou à mão. */
export const BOX_DE_CLIENTE_RE = /^box-c[1-9][0-9]{0,5}$/;
export interface ReceitasProvisionador { recursos: string; linger: string; cgLigar: string; cgDesligar: string }
/** receitas.json: os tetos padrão de RAM e CPU, o "sempre ligado" e o liga e desliga do Claude Code Global. */
export function receitasDoProvisionador(): ReceitasProvisionador {
  const n = SENTINELA_PROVISIONADOR;
  return { recursos: recursosSh(n, RECURSOS_PADRAO.ramMb, RECURSOS_PADRAO.cpuPct), linger: lingerSh(n), cgLigar: cgLigarSh(n), cgDesligar: cgDesligarSh(n) };
}
/**
 * Quantas boxes de cliente o provisionador pode ter: o que cabe na máquina (`capacidadeDe`) menos as boxes que não são
 * de cliente. As de cliente que já existem contam dentro das vagas, não por fora.
 */
export function vagasDoProvisionador(c: Pick<Capacidade, "cabem" | "boxes">, usuarios: readonly Pick<UsuarioMaquina, "nome">[]): number {
  const clientes = usuarios.filter((u) => BOX_DE_CLIENTE_RE.test(u.nome)).length;
  return Math.max(0, c.cabem - Math.max(0, c.boxes - clientes));
}
export interface ConfigProvisionador { api: string; token: string; maquina: string; endereco: string; porta: number; vagas: number }
/** config.json, conferido antes de sair deste Mac; o serviço confere de novo com a régua dele. */
export function configDoProvisionador(x: { api?: unknown; token?: unknown; maquina?: unknown; endereco?: unknown; porta?: unknown; vagas?: unknown }): ConfigProvisionador | { erro: string } {
  if (typeof x.api !== "string" || !/^https:\/\/[a-z0-9.-]+$/.test(x.api)) return { erro: "o endereço da conta tem de ser https://<host>, sem caminho" };
  if (typeof x.token !== "string" || !/^[\x21-\x7e]{24,200}$/.test(x.token)) return { erro: "o token tem de ter de 24 a 200 caracteres, sem espaço" };
  if (typeof x.maquina !== "string" || !/^[a-z0-9-]{1,60}$/.test(x.maquina)) return { erro: "nome da máquina fora do formato" };
  if (typeof x.endereco !== "string" || !/^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(x.endereco)) return { erro: "o endereço público da máquina tem de ser um host ou IP" };
  if (typeof x.porta !== "number" || !Number.isInteger(x.porta) || x.porta < 1 || x.porta > 65535) return { erro: "porta do SSH fora do formato" };
  if (typeof x.vagas !== "number" || !Number.isInteger(x.vagas) || x.vagas < 0 || x.vagas > 500) return { erro: "vagas: um número inteiro de 0 a 500" };
  return { api: x.api, token: x.token, maquina: x.maquina, endereco: x.endereco, porta: x.porta, vagas: x.vagas };
}
