/** Preload da janela Contas do meu-bot-admin (main/admin/contas-janela.ts): só os canais dela. */
import { contextBridge, ipcRenderer } from "electron";
import type { ContasJanelaApi } from "../shared/ipc";

const api: ContasJanelaApi = {
  listar: (ambiente) => ipcRenderer.invoke("contas:listar", { ambiente }),
  abrirConsole: (contaId, ambiente) => ipcRenderer.invoke("contas:console", { contaId, ambiente }),
  abrirMaquina: (alias) => ipcRenderer.invoke("contas:maquina", { alias }),
  lerDiagnostico: (contaId, deviceId, ambiente) => ipcRenderer.invoke("contas:diagnostico", { contaId, deviceId, ambiente }),
  lerUsoCompartilhado: (dias, ambiente) => ipcRenderer.invoke("contas:uso-compartilhado", { dias, ambiente }),
  recados: (conta, ambiente) => ipcRenderer.invoke("contas:recados", { conta, ambiente }),
  recadoPrevia: (segmento, versao, ambiente) => ipcRenderer.invoke("contas:recado-previa", { segmento, versao, ambiente }),
  recadoEnviar: (pedido, ambiente) => ipcRenderer.invoke("contas:recado-enviar", { pedido, ambiente }),
  recadoCancelar: (id, ambiente) => ipcRenderer.invoke("contas:recado-cancelar", { id, ambiente }),
  staging: () => ipcRenderer.invoke("contas:staging", {}),
  entrarNoStaging: () => ipcRenderer.invoke("contas:staging-entrar", {}),
  sairDoStaging: () => ipcRenderer.invoke("contas:staging-sair", {}),
  // O login de staging termina no navegador: o main avisa quando a sessão muda, e a janela relê.
  aoMudarStaging: (cb) => { ipcRenderer.on("contas:staging-mudou", () => { cb(); }); },
};

contextBridge.exposeInMainWorld("contasAdmin", api);
