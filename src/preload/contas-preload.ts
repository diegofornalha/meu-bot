/** Preload da janela Contas do meu-bot-admin (main/admin/contas-janela.ts): só os canais dela. */
import { contextBridge, ipcRenderer } from "electron";
import type { ContasJanelaApi } from "../shared/ipc";

const api: ContasJanelaApi = {
  listar: () => ipcRenderer.invoke("contas:listar", {}),
  abrirConsole: (contaId: string) => ipcRenderer.invoke("contas:console", { contaId }),
  abrirStaging: () => ipcRenderer.invoke("contas:staging", {}),
  abrirMaquina: (alias: string) => ipcRenderer.invoke("contas:maquina", { alias }),
  lerDiagnostico: (contaId: string, deviceId: string) => ipcRenderer.invoke("contas:diagnostico", { contaId, deviceId }),
};

contextBridge.exposeInMainWorld("contasAdmin", api);
