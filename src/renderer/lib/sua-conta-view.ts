/**
 * Configurações › Sua conta: os textos e os tons da página, sem DOM. Puro, testado em
 * scripts/tests/sua-conta-view.test.mjs; o desenho fica em configuracoes/sua-conta.ts. Os campos da licença vêm de
 * `camposDaLicenca` (lib/admin-view.ts), a mesma fonte do texto que o admin lê.
 */
import type { ContaInfo, License, LicenseDevice, LicenseView } from "../../shared/ipc";
import { PLAN_LABEL, STATUS_LABEL, deviceStatusLabel, timeAgo } from "./admin-view.js";

const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`;

/** O selo do canto do cartão "Licença deste bot": o status, e "Expirado" quando a validade já passou. */
export function seloDaLicenca(l: Pick<License, "status" | "expiresAt">, agora: number = Date.now()): { texto: string; tom: "ok" | "erro" | "neutro" } {
  const venceu = l.expiresAt !== null && Date.parse(l.expiresAt) < agora;
  if (l.status === "expired" || venceu) return { texto: STATUS_LABEL.expired, tom: "erro" };
  return { texto: STATUS_LABEL[l.status], tom: l.status === "active" ? "ok" : "neutro" };
}

/** Um aparelho da licença em partes, para a linha que abre: quem é, o que roda nele, como está e quando foi visto. */
export interface AparelhoEmPartes {
  id: string;
  nome: string;
  sistema: string;
  /** Os apps que já se apresentaram deste aparelho, em ordem de nome; vazio em registro antigo. */
  apps: { nome: string; versao: string }[];
  /** "8 apps do meu-bot"; em registro antigo, o que ele traz do app, ou "" sem nada. */
  resumo: string;
  estado: string;
  /** "visto há 2 dias"; pendente = "pedido enviado ao admin"; "" sem data. */
  visto: string;
  tom: "ok" | "aviso";
}
export function aparelhoEmPartes(d: LicenseDevice, agora: number = Date.now()): AparelhoEmPartes {
  const apps = Object.keys(d.apps ?? {}).sort().map((nome) => ({ nome, versao: d.apps[nome]?.version || "?" }));
  const pendente = d.status === "pending";
  return {
    id: d.id,
    nome: d.name !== "" ? d.name : d.id,
    sistema: d.platform,
    apps,
    resumo: apps.length > 0 ? `${plural(apps.length, "app", "apps")} do meu-bot` : d.app,
    estado: deviceStatusLabel(d.status),
    visto: pendente ? "pedido enviado ao admin" : d.lastSeen !== "" ? timeAgo(d.lastSeen, agora) : "",
    tom: pendente ? "aviso" : "ok",
  };
}

/**
 * A frase de resumo embaixo do título "Sua conta", em duas partes: quem entrou (o e-mail, que some no modo gravação; sem
 * conta, "entrar") e o resto (o plano da máquina e quantos aparelhos ela tem; "" na janela deste Mac, que não tem licença).
 */
export function resumoDaPagina(email: string | null, view: LicenseView | null | undefined): { quem: string; resto: string } {
  const quem = email ?? "entrar";
  if (view === undefined) return { quem, resto: "" };
  if (view === null) return { quem, resto: "plano e aparelhos" };
  return { quem, resto: `${PLAN_LABEL[view.license.plan]} · ${plural(view.devices.length, "aparelho", "aparelhos")}` };
}

/** "Plano da conta: Pro · 3 aparelhos · 1 pedido aberto": a licença da CONTA (a da máquina fica no cartão de baixo). */
export function linhaDoPlanoDaConta(c: Pick<ContaInfo, "licenca" | "devices" | "pedidos">): string {
  return `Plano da conta: ${PLAN_LABEL[c.licenca.plan]} · ${plural(c.devices.length, "aparelho", "aparelhos")}${c.pedidos > 0 ? ` · ${plural(c.pedidos, "pedido aberto", "pedidos abertos")}` : ""}`;
}

/** A frase da faixa "Usar o meu Pro neste bot": onde a licença ainda não vale e em quantos bots ela cabe. */
export function fraseDaLicencaLivre(onde: string, vagas: number): string {
  return `A sua conta tem uma licença que ${onde} ainda não usa. Ela vale em ${vagas === 1 ? "um bot por vez" : `${vagas} bots ao mesmo tempo`}.`;
}
