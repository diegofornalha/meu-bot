/**
 * O módulo Inspector está ligado neste app agora? A regra é shared/inspector-modulo.ts (a mesma da janela); aqui só
 * se juntam as capacidades do app, o módulo (importado pelo link e ligado em alguma máquina deste app, settings ›
 * modulosDoAppHosts) e a conta (o adicional Controle externo).
 */
import { inspectorLigado } from "../../shared/inspector-modulo";
import { getInspectorModulo } from "../app/settings";
import { caps } from "../app/variant";
import { controleExternoLiberado } from "../controle-remoto/controle-externo-adicional";

export const inspectorLigadoAgora = (): boolean => inspectorLigado(caps(), { ligado: getInspectorModulo(), liberado: controleExternoLiberado() });
