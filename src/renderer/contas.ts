/** Janela Contas do meu-bot-admin-gestao: só monta a vista (admin/contas-page.ts) sobre window.contasAdmin. */
import { byId } from "./lib/dom.js";
import { pintarIcones } from "./lib/icones.js";
import { mountContasView } from "./admin/contas-page.js";

pintarIcones(document);
const vista = mountContasView({ container: byId<HTMLElement>("ct-lista"), abasEl: byId<HTMLElement>("ct-abas"), buscaEl: byId<HTMLInputElement>("ct-busca"), statusEl: byId<HTMLElement>("ct-status"), ambienteEl: byId<HTMLElement>("ct-ambiente"), visaoEl: byId<HTMLElement>("ct-visao"), api: window.contasAdmin });
byId<HTMLButtonElement>("ct-atualizar").addEventListener("click", () => { void vista.refresh(); });
void vista.refresh();
